import "fake-indexeddb/auto";
import { afterEach, expect, it } from "vitest";
import { TrackerDB } from "./db";
import { emptyEntry } from "./model";
const db = new TrackerDB("test-storage");
afterEach(async () => {
  await db.delete();
  await db.open();
});
it("saves, overwrites, restores and distinguishes explicit zeros", async () => {
  await db.save(emptyEntry("2026-12-19"));
  await db.save({ ...emptyEntry("2026-12-19"), A: 2 });
  db.close();
  await db.open();
  expect((await db.snapshot()).entries).toEqual([
    { date: "2026-12-19", A: 2, K: 0, L: 0 },
  ]);
  await db.save(emptyEntry("2026-12-18"));
  expect((await db.snapshot()).entries).toHaveLength(2);
});
it("keeps the previous dataset when replacement validation fails", async () => {
  await db.save(emptyEntry("2026-01-01"));
  await expect(
    db.import([{ date: "bad", A: 0, K: 0, L: 0 }], "replace", "incoming"),
  ).rejects.toThrow();
  expect((await db.snapshot()).entries).toHaveLength(1);
});
it("merges transactionally and rejects invalid quantities", async () => {
  await db.save(emptyEntry("2026-01-01"));
  await db.import(
    [{ date: "2026-01-01", A: 3, K: 0, L: 0 }],
    "merge",
    "existing",
  );
  expect((await db.snapshot()).entries[0].A).toBe(0);
  await expect(
    db.save({ date: "2026-01-01", A: -1, K: 0, L: 0 }),
  ).rejects.toThrow();
});

it("fills elapsed local days across a year boundary without overwriting entries", async () => {
  expect(await db.recordElapsedDays("2026-12-30")).toBe(false);
  await db.save({ date: "2026-12-31", A: 2, K: 0, L: 0 });
  await db.save({ date: "2027-01-03", A: 0, K: 1, L: 0 });
  expect(await db.recordElapsedDays("2027-01-02")).toBe(true);
  expect((await db.snapshot()).entries).toEqual([
    emptyEntry("2026-12-30"),
    { date: "2026-12-31", A: 2, K: 0, L: 0 },
    emptyEntry("2027-01-01"),
    { date: "2027-01-03", A: 0, K: 1, L: 0 },
  ]);
  const revision = (await db.snapshot()).revision;
  expect(await db.recordElapsedDays("2027-01-02")).toBe(false);
  expect((await db.snapshot()).revision).toBe(revision);
});
it("fills a missed leap day on reopening and leaves earlier history unknown", async () => {
  await db.save({ date: "2020-01-01", A: 3, K: 0, L: 0 });
  await db.recordElapsedDays("2024-02-28");
  await db.recordElapsedDays("2024-03-01");
  expect((await db.snapshot()).entries).toEqual([
    { date: "2020-01-01", A: 3, K: 0, L: 0 },
    emptyEntry("2024-02-28"),
    emptyEntry("2024-02-29"),
  ]);
});
it("handles a clock moved backwards without backfilling before the tracking start", async () => {
  await db.recordElapsedDays("2026-12-19");
  expect(await db.recordElapsedDays("2026-12-18")).toBe(false);
  expect((await db.snapshot()).entries).toEqual([]);
});
it("retains the tracking start across entry edits and resets it for a new dataset", async () => {
  await db.recordElapsedDays("2024-02-28");
  await db.save(emptyEntry("2024-02-28"));
  expect((await db.state.get("dataset"))?.trackingStart).toBe("2024-02-28");
  await db.import([], "replace", "incoming");
  expect((await db.state.get("dataset"))?.trackingStart).not.toBe("2024-02-28");
  expect((await db.snapshot()).entries).toEqual([]);
});

it("rejects stale import previews atomically, preserving a newer edit", async () => {
  await db.save(emptyEntry("2026-01-01"));
  const preview = await db.snapshot();
  await db.save({ date: "2026-01-01", A: 3, K: 0, L: 0 });
  await expect(
    db.import(
      [emptyEntry("2026-02-01")],
      "replace",
      "incoming",
      preview.revision,
    ),
  ).rejects.toThrow("records changed");
  expect((await db.snapshot()).entries).toEqual([
    { date: "2026-01-01", A: 3, K: 0, L: 0 },
  ]);
});
it("keeps export revision current when importing identical data or saving unchanged quantities", async () => {
  const entry = emptyEntry("2026-01-01");
  await db.save(entry);
  const snapshot = await db.snapshot();
  await db.save(entry);
  await db.import([entry, entry], "merge", "incoming", snapshot.revision);
  expect((await db.snapshot()).revision).toBe(snapshot.revision);
});
