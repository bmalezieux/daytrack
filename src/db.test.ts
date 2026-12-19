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
