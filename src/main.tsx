import React, { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { liveQuery } from "dexie";
import { db, type BackupState } from "./db";
import { BackupScreen } from "./BackupScreen";
import { BackupManager, download } from "./backup";
import {
  asLocalDate,
  dateKey,
  daysInMonth,
  emptyEntry,
  localDate,
  medications,
  months,
  moveDate,
  quantity,
  recordedLabel,
  summary,
  validDate,
  type MedicationEntry,
  type Medication,
} from "./model";
import "./style.css";
function App() {
  const [date, setDate] = useState(localDate()),
    [today, setToday] = useState(localDate());
  const [view, setView] = useState("entry"),
    [year, setYear] = useState(new Date().getFullYear());
  const [rows, setRows] = useState<MedicationEntry[]>([]),
    [ready, setReady] = useState(false),
    [busy, setBusy] = useState(false);
  const [error, setError] = useState(""),
    [notice, setNotice] = useState(""),
    [saved, setSaved] = useState("Loading local records…");
  const [revision, setRevision] = useState(0);
  const [backup, setBackup] = useState<BackupState>(),
    [, render] = useState(0);
  const manager = useRef(
    new BackupManager(db, () => render((n) => n + 1)),
  ).current;
  const [update, setUpdate] = useState<ServiceWorkerRegistration>();
  const entry = rows.find((e) => e.date === date);
  const [draft, setDraft] = useState(emptyEntry(date));
  useEffect(() => {
    setDraft(entry ?? emptyEntry(date));
  }, [date, entry]);
  useEffect(() => {
    const sub = liveQuery(async () => ({
      snapshot: await db.snapshot(),
      backup: await db.backup.get("backup"),
    })).subscribe({
      next: (value) => {
        setRows(value.snapshot.entries);
        setRevision(value.snapshot.revision);
        setBackup(value.backup);
        setReady(true);
        setSaved("✓ Saved on this device");
      },
      error: () =>
        setError(
          "Local storage could not open. Check browser storage permissions and reload.",
        ),
    });
    void manager
      .refresh()
      .then(() => manager.save())
      .catch(() => {});
    const timer = setInterval(() => setToday(localDate()), 30_000);
    if (import.meta.env.PROD && "serviceWorker" in navigator) {
      void navigator.serviceWorker
        .register(`${import.meta.env.BASE_URL}sw.js`, {
          scope: import.meta.env.BASE_URL,
        })
        .then((reg) => {
          if (reg.waiting) setUpdate(reg);
          reg.addEventListener("updatefound", () => {
            reg.installing?.addEventListener("statechange", () => {
              if (reg.waiting && navigator.serviceWorker.controller)
                setUpdate(reg);
            });
          });
        })
        .catch(() =>
          setNotice("Offline caching failed. Reopen online to retry."),
        );
      const hadController = !!navigator.serviceWorker.controller;
      navigator.serviceWorker.addEventListener("controllerchange", () => {
        if (hadController)
          setNotice(
            "Application updated. Your records are preserved. Reopen when convenient.",
          );
      });
    }
    return () => {
      sub.unsubscribe();
      clearInterval(timer);
    };
  }, [manager]);
  useEffect(() => {
    if (!ready) return;
    void db
      .recordElapsedDays(today)
      .then((changed) => {
        if (changed) manager.schedule();
      })
      .catch(() =>
        setError(
          "Could not save elapsed days. Your existing records are preserved.",
        ),
      );
  }, [ready, today, manager]);
  async function run(action: () => Promise<void>) {
    setBusy(true);
    setError("");
    try {
      await action();
    } catch (e) {
      if (!(e instanceof DOMException && e.name === "AbortError"))
        setError(
          e instanceof Error
            ? e.message
            : "Operation failed. Local records are preserved.",
        );
    } finally {
      setBusy(false);
    }
  }
  async function persist(next: MedicationEntry) {
    setDraft(next);
    setSaved("Saving…");
    await run(async () => {
      try {
        await db.save(next);
      } catch (error) {
        setSaved("Not saved — try again");
        throw error;
      }
      setSaved("✓ Saved on this device");
      manager.schedule();
    });
  }
  function select(d: string) {
    setDate(d);
    setView("entry");
  }
  const lookup = new Map(rows.map((e) => [e.date, e]));
  const [cy, cm] = date.split("-").map(Number);
  return (
    <div className="app">
      <header>
        <a className="brand" href="#" onClick={() => setView("entry")}>
          <span className="brand-mark">
            <Icon name="calendar" />
          </span>
          <span>
            daytrack<span className="brand-dot">.</span>
          </span>
        </a>
      </header>
      <nav aria-label="Main navigation">
        {[
          ["entry", "Daily entry", "Daily", "daily"],
          ["calendar", "Calendar", "Calendar", "calendar"],
          ["annual", "Annual view", "Year", "year"],
          ["files", "Backup", "Backup", "folder"],
        ].map(([key, label, title, icon]) => (
          <button
            key={key}
            aria-label={label}
            aria-current={view === key ? "page" : undefined}
            onClick={() => setView(key)}
          >
            <Icon name={icon} />
            <span>{title}</span>
          </button>
        ))}
      </nav>
      <main aria-busy={busy}>
        {error && (
          <div role="alert" className="alert">
            {error}
          </div>
        )}
        {notice && (
          <p role="status" className="notice">
            {notice} <button onClick={() => setNotice("")}>Dismiss</button>
          </p>
        )}
        {update && (
          <p className="notice">
            An update is ready.{" "}
            <button
              disabled={busy}
              onClick={() => {
                update.waiting?.postMessage("ACTIVATE_UPDATE");
                setUpdate(undefined);
              }}
            >
              Apply update
            </button>
          </p>
        )}
        {view === "entry" && (
          <section className="daily">
            <div className="datebar">
              <button
                aria-label="Previous day"
                onClick={() => setDate(moveDate(date, -1))}
              >
                <Icon name="left" />
              </button>
              <div>
                <p className="date-context">
                  {asLocalDate(date).toLocaleDateString("en-GB", {
                    weekday: "long",
                  })}{" "}
                  · {asLocalDate(date).getFullYear()}
                </p>
                <h1>
                  {asLocalDate(date).toLocaleDateString("en-GB", {
                    day: "numeric",
                    month: "long",
                  })}
                </h1>
              </div>
              <button
                aria-label="Next day"
                onClick={() => setDate(moveDate(date, 1))}
              >
                <Icon name="right" />
              </button>
            </div>
            <div className="day-tools">
              <button className="today" onClick={() => setDate(today)}>
                {date === today ? "Today" : "Return to today"}
              </button>
              <label className="date-label">
                <Icon name="calendar" /> Change date
                <input
                  aria-label="Entry date"
                  type="date"
                  min="0001-01-01"
                  max="9999-12-31"
                  value={date}
                  onChange={(e) => {
                    if (validDate(e.target.value)) setDate(e.target.value);
                  }}
                />
              </label>
            </div>
            <div className="card entry-card">
              <div className="counter-heading">
                <span>Medication</span>
                <span>Quantity</span>
              </div>
              {medications.map((m) => (
                <div className="counter" key={`${date}-${m}`}>
                  <label className={`med med-${m}`} htmlFor={`quantity-${m}`}>
                    {m}
                  </label>
                  <div className="stepper">
                    <button
                      aria-label={`Decrease ${m}`}
                      disabled={!ready || busy || draft[m] === 0}
                      onClick={() =>
                        void persist({ ...draft, [m]: draft[m] - 1 })
                      }
                    >
                      −
                    </button>
                    <Quantity
                      id={`quantity-${m}`}
                      medication={m}
                      value={draft[m]}
                      disabled={!ready || busy}
                      onChange={(n) => void persist({ ...draft, [m]: n })}
                    />
                    <button
                      aria-label={`Increase ${m}`}
                      disabled={
                        !ready || busy || draft[m] === Number.MAX_SAFE_INTEGER
                      }
                      onClick={() =>
                        void persist({ ...draft, [m]: draft[m] + 1 })
                      }
                    >
                      +
                    </button>
                  </div>
                </div>
              ))}
              <div className="entry-bottom">
                <p className={`summary ${summary(draft) ? "has-values" : ""}`}>
                  {summary(draft)
                    ? medications
                        .filter((m) => draft[m] > 0)
                        .map((m) => (
                          <span className={`summary-med med-${m}`} key={m}>
                            {m}
                            {draft[m]}
                          </span>
                        ))
                    : entry
                      ? "Recorded zero consumption"
                      : "Not recorded yet"}
                </p>
                <p className="saved" role="status">
                  {saved}
                </p>
              </div>
            </div>
            {entry && (
              <div className="actions entry-actions">
                <button
                  className="quiet-button"
                  disabled={busy}
                  onClick={() => {
                    if (
                      confirm(
                        date < today
                          ? "Reset this date’s quantities to zero?"
                          : "Clear this date’s quantities?",
                      )
                    )
                      void run(async () => {
                        if (date < today) await db.save(emptyEntry(date));
                        else await db.remove(date);
                        manager.schedule();
                      });
                  }}
                >
                  Clear entry
                </button>
              </div>
            )}
          </section>
        )}
        {view === "calendar" && (
          <section className="calendar-section">
            <h1>Calendar</h1>
            <div className="toolbar">
              <button
                aria-label="Previous month"
                onClick={() => {
                  if (cy > 1 || cm > 1)
                    setDate(
                      cm === 1
                        ? dateKey(cy - 1, 11, 1)
                        : dateKey(cy, cm - 2, 1),
                    );
                }}
              >
                ‹
              </button>
              <label>
                Month
                <input
                  type="month"
                  min="0001-01"
                  max="9999-12"
                  value={date.slice(0, 7)}
                  onChange={(e) => {
                    if (validDate(e.target.value + "-01"))
                      setDate(e.target.value + "-01");
                  }}
                />
              </label>
              <button
                aria-label="Next month"
                onClick={() => {
                  if (cy < 9999 || cm < 12)
                    setDate(
                      cm === 12 ? dateKey(cy + 1, 0, 1) : dateKey(cy, cm, 1),
                    );
                }}
              >
                ›
              </button>
            </div>
            <div className="calendar">
              {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => (
                <div className="weekday" key={d}>
                  {d}
                </div>
              ))}
              {Array.from(
                {
                  length:
                    (asLocalDate(`${date.slice(0, 7)}-01`).getDay() + 6) % 7,
                },
                (_, i) => (
                  <div key={`blank${i}`} />
                ),
              )}
              {Array.from({ length: daysInMonth(cy, cm - 1) }, (_, i) => {
                const d = dateKey(cy, cm - 1, i + 1),
                  e = lookup.get(d);
                return (
                  <button
                    key={d}
                    className={`${d === today ? "is-today" : ""} ${d === date ? "selected" : ""}`}
                    aria-label={`${d}: ${recordedLabel(e)}`}
                    onClick={() => select(d)}
                  >
                    <strong>{i + 1}</strong>
                    <span>{summary(e) || (e ? "•" : "")}</span>
                  </button>
                );
              })}
            </div>
            <p className="subtle">• Recorded zero · Blank means not recorded</p>
          </section>
        )}
        {view === "annual" && (
          <section className="annual">
            <div className="toolbar">
              <h1>Annual record · {year}</h1>
              <label className="no-print">
                Year
                <input
                  aria-label="Year"
                  type="number"
                  min="1"
                  max="9999"
                  value={year}
                  onChange={(e) => {
                    const y = Number(e.target.value);
                    if (Number.isInteger(y) && y >= 1 && y <= 9999) setYear(y);
                  }}
                />
              </label>
              <button onClick={() => window.print()}>Print / PDF</button>
              <button
                disabled={busy}
                onClick={() =>
                  void run(async () => {
                    const { annualWorkbook } = await import("./excel");
                    const book = await annualWorkbook(year, rows);
                    const bytes = await book.xlsx.writeBuffer();
                    download(
                      new Blob([bytes as ArrayBuffer], {
                        type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
                      }),
                      `daytrack-${year}.xlsx`,
                    );
                  })
                }
              >
                Export Excel
              </button>
            </div>
            <div className="table-scroll">
              <table>
                <caption>Daytrack — {year}</caption>
                <thead>
                  <tr>
                    <th scope="col">Day</th>
                    {months.map((m) => (
                      <th scope="col" key={m}>
                        {m.slice(0, 3)}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {Array.from({ length: 31 }, (_, i) => (
                    <tr key={i}>
                      <th scope="row">{i + 1}</th>
                      {months.map((_, m) => {
                        const d = dateKey(year, m, i + 1),
                          e = lookup.get(d);
                        return i + 1 > daysInMonth(year, m) ? (
                          <td className="invalid" key={m}>
                            —
                          </td>
                        ) : (
                          <td key={m}>
                            <button
                              aria-label={`${d}: ${recordedLabel(e)}`}
                              onClick={() => select(d)}
                            >
                              {summary(e) || (e ? "0" : "")}
                            </button>
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="subtle">
              Blank: not recorded · 0: recorded zero · —: invalid date
            </p>
          </section>
        )}
        {view === "files" && (
          <BackupScreen
            entries={rows}
            revision={revision}
            backup={backup}
            manager={manager}
            ready={ready}
            busy={busy}
            run={run}
            notify={setNotice}
          />
        )}
      </main>
    </div>
  );
}
function Icon({ name }: { name: string }) {
  const paths: Record<string, React.ReactNode> = {
    calendar: (
      <>
        <rect x="3" y="5" width="18" height="16" rx="4" />
        <path d="M7 3v4m10-4v4M3 11h18" />
        <path d="M8 16h.01M12 16h.01" />
      </>
    ),
    daily: (
      <>
        <circle cx="12" cy="12" r="9" />
        <path d="m8 12 3 3 5-6" />
      </>
    ),
    year: (
      <>
        <rect x="3" y="3" width="18" height="18" rx="3" />
        <path d="M9 3v18m6-18v18M3 9h18M3 15h18" />
      </>
    ),
    folder: (
      <path d="M3 8V6a2 2 0 0 1 2-2h5l2 3h7a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8Z" />
    ),
    left: <path d="m14 6-6 6 6 6" />,
    right: <path d="m10 6 6 6-6 6" />,
  };
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      width="20"
      height="20"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {paths[name]}
    </svg>
  );
}
function Quantity({
  id,
  medication,
  value,
  disabled,
  onChange,
}: {
  id: string;
  medication: Medication;
  value: number;
  disabled: boolean;
  onChange: (n: number) => void;
}) {
  const [text, setText] = useState(String(value));
  useEffect(() => setText(String(value)), [value]);
  return (
    <input
      id={id}
      aria-label={`${medication} quantity`}
      inputMode="numeric"
      value={text}
      disabled={disabled}
      aria-invalid={quantity(text) === undefined}
      onChange={(e) => {
        setText(e.target.value);
        const n = quantity(e.target.value);
        if (n !== undefined) onChange(n);
      }}
      onBlur={() => setText(String(value))}
    />
  );
}
createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
