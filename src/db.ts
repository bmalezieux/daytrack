import Dexie, { type Table } from "dexie";
import {
  mergeEntries,
  sameEntry,
  emptyEntry,
  localDate,
  moveDate,
  validDate,
  validateEntry,
  type MedicationEntry,
  type ConflictPolicy,
} from "./model";
export interface WritableHandle {
  name: string;
  getFile(): Promise<File>;
  queryPermission(options: { mode: "readwrite" }): Promise<PermissionState>;
  requestPermission(options: { mode: "readwrite" }): Promise<PermissionState>;
  createWritable(): Promise<{
    write(data: string): Promise<void>;
    close(): Promise<void>;
    abort?(): Promise<void>;
  }>;
}
export interface DatasetState {
  id: "dataset";
  revision: number;
  trackingStart?: string;
}
export interface BackupState {
  id: "backup";
  handle?: WritableHandle;
  baseline?: string;
  revision?: number;
  lastBackup?: string;
  method?: "file" | "download" | "share";
  exportedRevision?: number;
  lastExport?: string;
  exportMethod?: "saved" | "download" | "share";
}
export class TrackerDB extends Dexie {
  entries!: Table<MedicationEntry, string>;
  state!: Table<DatasetState, string>;
  backup!: Table<BackupState, string>;
  constructor(name = "headache-medication-tracker") {
    super(name);
    this.version(1).stores({ entries: "&date", state: "&id", backup: "&id" });
    this.on("blocked", () => {
      /* UI reports database open errors; never delete user data. */
    });
  }
  async snapshot() {
    return this.transaction("r", this.entries, this.state, async () => ({
      entries: await this.entries.orderBy("date").toArray(),
      revision: (await this.state.get("dataset"))?.revision ?? 0,
    }));
  }
  async change(action: () => Promise<unknown>) {
    return this.transaction("rw", this.entries, this.state, async () => {
      await action();
      const old = await this.state.get("dataset");
      await this.state.put({
        ...old,
        id: "dataset",
        revision: (old?.revision ?? 0) + 1,
      });
    });
  }
  async recordElapsedDays(today = localDate()): Promise<boolean> {
    if (!validDate(today)) throw new Error("Invalid local date.");
    return this.transaction("rw", this.entries, this.state, async () => {
      const state = await this.state.get("dataset");
      // Begin at first local use. An old imported date is not evidence that
      // all the unknown intervening days had zero consumption.
      const start = state?.trackingStart ?? today;
      const existing = new Set(
        start < today
          ? await this.entries
              .where("date")
              .between(start, today, true, false)
              .primaryKeys()
          : [],
      );
      const missing: MedicationEntry[] = [];
      for (let date = start; date < today; date = moveDate(date, 1)) {
        if (!existing.has(date)) missing.push(emptyEntry(date));
      }
      if (missing.length) await this.entries.bulkAdd(missing);
      if (!state?.trackingStart || missing.length)
        await this.state.put({
          ...state,
          id: "dataset",
          trackingStart: start,
          revision: (state?.revision ?? 0) + (missing.length ? 1 : 0),
        });
      return missing.length > 0;
    });
  }
  async save(entry: MedicationEntry) {
    validateEntry(entry);
    await this.transaction("rw", this.entries, this.state, async () => {
      if (!sameEntry(await this.entries.get(entry.date), entry))
        await this.change(() => this.entries.put(entry));
    });
  }
  async remove(date: string) {
    await this.change(() => this.entries.delete(date));
  }
  async import(
    entries: MedicationEntry[],
    mode: "merge" | "replace",
    policy: ConflictPolicy,
    expectedRevision?: number,
  ) {
    entries.forEach(validateEntry);
    await this.transaction("rw", this.entries, this.state, async () => {
      const state = await this.state.get("dataset");
      if (
        expectedRevision !== undefined &&
        expectedRevision !== (state?.revision ?? 0)
      )
        throw new Error(
          "Your records changed while reviewing this file. Review the updated preview and try again.",
        );
      const previous = await this.entries.orderBy("date").toArray();
      const final = mergeEntries(
        mode === "merge" ? previous : [],
        entries,
        policy,
      );
      const changed =
        final.length !== previous.length ||
        final.some((entry, i) => !sameEntry(entry, previous[i]));
      if (changed) {
        if (mode === "replace") await this.entries.clear();
        await this.entries.bulkPut(final);
      }
      if (changed || mode === "replace")
        await this.state.put({
          ...state,
          id: "dataset",
          revision: (state?.revision ?? 0) + (changed ? 1 : 0),
          trackingStart:
            mode === "replace" ? localDate() : state?.trackingStart,
        });
    });
  }
}
export const db = new TrackerDB();
