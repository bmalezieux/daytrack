import "fake-indexeddb/auto";
import Dexie from "dexie";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { TrackerDB, type BackupState, type WritableHandle } from "./db";
import { BackupManager } from "./backup";
import { emptyEntry } from "./model";
const db = new TrackerDB("backup-tests");
let state: BackupState;
let content = "";
let permission: PermissionState = "granted";
let fail = false;
const handle: WritableHandle = {
  name: "synthetic.csv",
  queryPermission: async () => permission,
  requestPermission: async () => permission,
  getFile: async () => ({ text: async () => content }) as File,
  createWritable: async () => ({
    write: async (text: string) => {
      if (fail) throw new Error("disk full");
      content = text;
    },
    close: async () => {},
  }),
};
beforeEach(() => {
  content = "";
  permission = "granted";
  fail = false;
  state = { id: "backup", handle, baseline: "" };
  vi.stubGlobal("window", { showSaveFilePicker: () => {} });
  vi.spyOn(db.backup, "get").mockImplementation(() =>
    Dexie.Promise.resolve(state),
  );
  vi.spyOn(db.backup, "put").mockImplementation((value) => {
    state = value;
    return Dexie.Promise.resolve("backup");
  });
});
afterEach(async () => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  await db.delete();
  await db.open();
});
it("writes all records and marks success only after close", async () => {
  await db.save(emptyEntry("2026-01-01"));
  const manager = new BackupManager(db);
  await manager.save();
  expect(content).toContain("2026-01-01,0,0,0");
  expect(manager.status).toBe("External backup up to date");
});
it("preserves local data on denied and revoked permissions", async () => {
  await db.save(emptyEntry("2026-01-01"));
  permission = "denied";
  const manager = new BackupManager(db);
  await manager.save(true);
  expect(manager.status).toBe("External file permission required");
  expect(content).toBe("");
  expect((await db.snapshot()).entries).toHaveLength(1);
});
it("preserves local data on write failure", async () => {
  await db.save(emptyEntry("2026-01-01"));
  fail = true;
  const manager = new BackupManager(db);
  await manager.save();
  expect(manager.status).toBe("External backup failed");
  expect(state.lastBackup).toBeUndefined();
  expect((await db.snapshot()).entries).toHaveLength(1);
});
it("refuses to overwrite external changes", async () => {
  content = "changed externally";
  const manager = new BackupManager(db);
  await manager.save();
  expect(manager.status).toBe("External backup failed");
  expect(content).toBe("changed externally");
});
it("detects unsupported APIs", async () => {
  vi.stubGlobal("window", {});
  const manager = new BackupManager(db);
  await manager.refresh();
  expect(manager.status).toContain("unsupported");
});
it("does not claim downloads updated the associated file", async () => {
  const manager = new BackupManager(db);
  await db.save(emptyEntry("2026-01-01"));
  await manager.markPortable(1, "download");
  expect(state.revision).toBeUndefined();
  expect(manager.status).toBe("External backup pending");
});

it("tracks manual export revisions separately from automatic file updates", async () => {
  const manager = new BackupManager(db);
  await db.save(emptyEntry("2026-01-01"));
  await manager.save();
  const linkedRevision = state.revision;
  await db.save(emptyEntry("2026-01-02"));
  await manager.markPortable((await db.snapshot()).revision, "download");
  expect(state.revision).toBe(linkedRevision);
  expect(state.exportedRevision).toBe((await db.snapshot()).revision);
  expect(state.exportMethod).toBe("download");
  expect(state.lastExport).toBeDefined();
  expect(manager.status).toBe("External backup pending");
  await manager.save();
  expect(state.exportMethod).toBe("download");
  expect(state.lastExport).toBeDefined();
  expect(manager.status).toBe("External backup up to date");
});
it("disconnects without losing manual export history or recreating a link", async () => {
  const manager = new BackupManager(db);
  await manager.markPortable(0, "saved");
  await manager.detach();
  await manager.save();
  expect(state.handle).toBeUndefined();
  expect(state.lastExport).toBeDefined();
  expect(state.exportedRevision).toBe(0);
  expect(manager.status).toBe("External backup pending");
});
