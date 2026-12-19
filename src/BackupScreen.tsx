import { useEffect, useRef, useState } from "react";
import { db, type BackupState } from "./db";
import { type MedicationEntry, summary } from "./model";
import { parseCSV, toCSV, type ParsedCSV } from "./csv";
import { planImport, resolveImport } from "./import";
import {
  BackupManager,
  download,
  exportHistory,
  pickerOptions,
  supportsFileSaving,
  type PickerWindow,
} from "./backup";

interface Props {
  entries: MedicationEntry[];
  revision: number;
  backup?: BackupState;
  manager: BackupManager;
  ready: boolean;
  busy: boolean;
  run: (action: () => Promise<void>) => Promise<void>;
  notify: (message: string) => void;
}
export function BackupScreen({
  entries,
  revision,
  backup,
  manager,
  ready,
  busy,
  run,
  notify,
}: Props) {
  const input = useRef<HTMLInputElement>(null);
  const previewRegion = useRef<HTMLDivElement>(null);
  const destinations = useRef<HTMLDialogElement>(null);
  const [preview, setPreview] = useState<ParsedCSV & { name: string }>();
  const [replace, setReplace] = useState(false);
  const [choices, setChoices] = useState<Record<string, number>>({});
  const plan = planImport(replace ? [] : entries, preview?.entries ?? []);
  const history = exportHistory(backup);
  const canShare =
    typeof navigator.share === "function" &&
    !!navigator.canShare?.({
      files: [new File([""], "daytrack-data.csv", { type: "text/csv" })],
    });
  useEffect(() => setChoices({}), [revision, preview, replace]);
  useEffect(() => {
    if (preview) {
      previewRegion.current?.focus({ preventScroll: true });
      previewRegion.current?.scrollIntoView({ block: "start" });
    }
  }, [preview]);

  function beginExport() {
    if (canShare) destinations.current?.showModal();
    else void exportCopy(false);
  }
  async function exportCopy(share: boolean) {
    destinations.current?.close();
    await run(async () => {
      // File pickers need the button's activation. Request a destination before
      // reading IndexedDB; exporting a copy never changes the linked backup.
      const handle =
        !share && supportsFileSaving()
          ? await (window as PickerWindow).showSaveFilePicker!({
              ...pickerOptions,
              suggestedName: "daytrack-data.csv",
            })
          : undefined;
      const snapshot = await db.snapshot();
      const csv = toCSV(snapshot.entries);
      const file = new File([csv], "daytrack-data.csv", { type: "text/csv" });
      if (share) {
        await navigator.share({ files: [file], title: "Daytrack backup" });
        await manager.markPortable(snapshot.revision, "share");
        notify("CSV handed to the sharing app. Check your chosen destination.");
      } else if (handle) {
        const stream = await handle.createWritable();
        try {
          await stream.write(csv);
          await stream.close();
        } catch (error) {
          await stream.abort?.().catch(() => {});
          throw error;
        }
        await manager.markPortable(snapshot.revision, "saved");
        notify(
          "CSV copy saved. Your entries will continue saving automatically on this device.",
        );
      } else {
        download(file, file.name);
        await manager.markPortable(snapshot.revision, "download");
        notify(
          "CSV download requested. Check Downloads for daytrack-data.csv.",
        );
      }
    });
  }
  async function readImport(file: File) {
    setPreview(undefined);
    setReplace(false);
    setChoices({});
    await run(async () => {
      if (file.size > 10_000_000)
        throw new Error("CSV exceeds the 10 MB import limit.");
      setPreview({ ...parseCSV(await file.text()), name: file.name });
    });
  }
  async function applyImport() {
    if (!preview) return;
    if (
      replace &&
      !confirm(
        "Replace ALL saved records with this CSV? Records missing from the file will be removed. Keep a backup before replacing.",
      )
    )
      return;
    await run(async () => {
      const resolved = resolveImport(plan, choices);
      // Wait for linked writes before detaching, preserving the old external
      // copy during destructive replacement. Normal merges keep the link.
      if (replace) await manager.detach();
      await db.import(
        resolved,
        replace ? "replace" : "merge",
        "incoming",
        revision,
      );
      setPreview(undefined);
      manager.schedule();
      notify("Import complete. Your records are saved on this device.");
    });
  }
  async function connectFile() {
    await run(async () => {
      const handle = await (window as PickerWindow).showSaveFilePicker!({
        ...pickerOptions,
        suggestedName: "daytrack-data.csv",
      });
      const baseline = await (await handle.getFile()).text();
      await manager.associate(handle, baseline);
      await manager.save(true);
    });
  }
  const unresolved = plan.conflicts.some(
    (day) => choices[day.date] === undefined,
  );
  return (
    <section className="files-section">
      <h1>Backup</h1>
      <p className="section-intro">
        Entries save automatically on this device. CSV copies are for recovery
        or transfer.
      </p>
      <div className="card backup-overview">
        <div className="actions backup-actions">
          <button
            className="primary-button"
            disabled={!ready || busy}
            onClick={beginExport}
          >
            Back up data
          </button>
          <button
            disabled={!ready || busy}
            onClick={() => input.current?.click()}
          >
            Import backup
          </button>
        </div>
        <dl className="backup-facts">
          <div>
            <dt>Records</dt>
            <dd>{entries.length} dates · all years</dd>
          </div>
          <div>
            <dt>Last CSV export</dt>
            <dd>
              {history.date ? (
                <time dateTime={history.date}>
                  {new Date(history.date).toLocaleString()}
                </time>
              ) : (
                "Never"
              )}
            </dd>
          </div>
        </dl>
        {history.date && (
          <p className="export-state">
            {history.revision === undefined
              ? "A previous CSV export is recorded."
              : history.revision === revision
                ? "No changes since your last export."
                : "You have changes since your last export."}
          </p>
        )}
        {history.date && (
          <p className="subtle">
            {history.method === "saved"
              ? "The CSV was written successfully."
              : history.method === "share"
                ? "Sharing was completed; check the receiving app."
                : "A download was requested; check that you kept the file."}{" "}
            CSV copies don’t sync devices.
          </p>
        )}
      </div>
      <input
        className="file-input"
        ref={input}
        aria-label="Import CSV"
        type="file"
        accept=".csv,text/csv"
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = "";
          if (file) void readImport(file);
        }}
      />
      {preview && (
        <div
          className="card import-preview"
          role="region"
          aria-label="Import preview"
          ref={previewRegion}
          tabIndex={-1}
        >
          <h2>Review import</h2>
          <p className="import-filename">{preview.name}</p>
          <p>
            {plan.days.length} dates · {preview.entries[0]?.date ?? "empty"} to{" "}
            {preview.entries.at(-1)?.date ?? "empty"}
          </p>
          <p>
            {plan.newDates} new · {plan.unchanged} unchanged
            {plan.conflicts.length > 0
              ? ` · ${plan.conflicts.length} need a choice`
              : ""}
          </p>
          {plan.duplicateRows > 0 && (
            <p className="subtle">
              {plan.duplicateRows} repeated CSV rows combined. Identical values
              need no action.
            </p>
          )}
          {plan.conflicts.length > 0 && (
            <fieldset className="import-conflicts">
              <legend>Choose values for differing dates</legend>
              {plan.conflicts.map((day) => (
                <label key={day.date}>
                  {day.date}
                  <select
                    aria-label={`Values for ${day.date}`}
                    value={choices[day.date] ?? ""}
                    onChange={(event) =>
                      setChoices((previous) => ({
                        ...previous,
                        [day.date]: Number(event.target.value),
                      }))
                    }
                  >
                    <option value="" disabled>
                      Choose values…
                    </option>
                    {day.options.map((option, i) => (
                      <option value={i} key={i}>
                        {option.source === "device"
                          ? "On this device"
                          : "In CSV"}
                        : {summary(option.entry) || "A0 K0 L0"}
                      </option>
                    ))}
                  </select>
                </label>
              ))}
            </fieldset>
          )}
          <details className="import-advanced">
            <summary>Advanced import options</summary>
            <label className="check-label">
              <input
                type="checkbox"
                checked={replace}
                onChange={(event) => setReplace(event.target.checked)}
              />
              Replace all saved records
            </label>
            <p className="subtle">
              Usually leave this off. Replacement removes dates missing from
              this file and disconnects any automatic backup file. You’ll be
              asked to confirm.
            </p>
          </details>
          <div className="actions">
            <button
              className="primary-button"
              disabled={!ready || busy || unresolved}
              onClick={() => void applyImport()}
            >
              Confirm import
            </button>
            <button disabled={busy} onClick={() => setPreview(undefined)}>
              Cancel import
            </button>
          </div>
        </div>
      )}
      <details className="card backup-advanced">
        <summary>
          Advanced
          {backup?.handle &&
          [
            "External file permission required",
            "External backup failed",
          ].includes(manager.status)
            ? " · automatic backup needs attention"
            : ""}
        </summary>
        <div className="advanced-block">
          <h2>Automatic file backup</h2>
          <p>
            Optionally keep one chosen CSV updated after edits. This is separate
            from making a CSV copy above.
          </p>
          {backup?.handle && (
            <>
              <p className="linked-name">{backup.handle.name}</p>
              <p role="status">{manager.status}</p>
              {manager.detail && <p role="alert">{manager.detail}</p>}
              <p className="subtle">
                Last file update:{" "}
                {backup.lastBackup
                  ? new Date(backup.lastBackup).toLocaleString()
                  : "Not yet written"}
              </p>
            </>
          )}
          {supportsFileSaving() ? (
            <div className="actions">
              <button
                disabled={!ready || busy}
                onClick={() => void connectFile()}
              >
                {backup?.handle ? "Change backup file" : "Choose backup file"}
              </button>
              {backup?.handle && (
                <>
                  <button
                    disabled={busy}
                    onClick={() => void run(() => manager.save(true))}
                  >
                    Update file / Allow access
                  </button>
                  <button
                    disabled={busy}
                    onClick={() => void run(() => manager.detach())}
                  >
                    Disconnect file
                  </button>
                </>
              )}
            </div>
          ) : (
            <p className="subtle">
              Automatic file updates aren’t available in this browser. You can
              still back up and import CSV copies.
            </p>
          )}
        </div>
        <div className="advanced-block">
          <h2>Start over</h2>
          <p>Remove all records from this device. Keep a CSV copy first.</p>
          <button
            disabled={!ready || busy}
            onClick={() => {
              if (
                confirm(
                  "Delete ALL saved records and start over? Keep a CSV copy first. This cannot be undone.",
                )
              )
                void run(async () => {
                  await manager.detach();
                  await db.import([], "replace", "incoming", revision);
                  setPreview(undefined);
                  notify("Started over. Your device journal is empty.");
                });
            }}
          >
            Delete all records
          </button>
        </div>
      </details>
      <div className="card help-card">
        <h2>Help</h2>
        <details>
          <summary>Storage & backups</summary>
          <p>
            Closing the app doesn’t erase your entries. Clearing browser data or
            losing your device can remove them, so keep an occasional CSV copy
            somewhere safe.
          </p>
          <button
            disabled={busy}
            onClick={() =>
              void run(async () => {
                const result = await navigator.storage?.persist?.();
                notify(
                  result
                    ? "Persistent storage granted. CSV copies remain useful for recovery."
                    : "Persistent storage not granted. Your entries still save on this device.",
                );
              })
            }
          >
            Request persistent storage
          </button>
          <p>
            Elapsed days since first use default to zero when the app is open or
            next reopened. Earlier history is left untouched. Starting over or
            replacing all records resets that starting date.
          </p>
        </details>
        <details>
          <summary>Install Daytrack</summary>
          <p>
            In Android Chrome’s menu, choose “Install and create shortcut”, then
            “Install” (some versions say “Add to Home screen” or “Install app”).
            Open once online to make the app available offline. Installation
            doesn’t automatically synchronize records with other devices.
          </p>
        </details>
        <details>
          <summary>Privacy & your data</summary>
          <p>
            No accounts, analytics or medication uploads. Records stay in this
            browser’s local database. Data and exported files aren’t encrypted
            by Daytrack; protect your device and chosen backup location. A, K
            and L are personal labels; Daytrack provides no dosage or treatment
            advice.
          </p>
        </details>
      </div>
      <dialog
        className="backup-destinations"
        ref={destinations}
        aria-labelledby="backup-destination-title"
      >
        <h2 id="backup-destination-title">Back up data</h2>
        <p>Choose where to keep your CSV copy.</p>
        <div className="destination-actions">
          <button
            className="primary-button"
            disabled={busy}
            onClick={() => void exportCopy(false)}
          >
            Save CSV
          </button>
          {canShare && (
            <button disabled={busy} onClick={() => void exportCopy(true)}>
              Share…
            </button>
          )}
        </div>
        <button
          className="quiet-button"
          onClick={() => destinations.current?.close()}
        >
          Cancel
        </button>
      </dialog>
    </section>
  );
}
