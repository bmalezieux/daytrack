import { db, type TrackerDB, type WritableHandle } from "./db";
import { toCSV } from "./csv";
export type BackupStatus =
  | "External backup up to date"
  | "External backup pending"
  | "External file permission required"
  | "External backup failed"
  | "Automatic external file saving unsupported on this device";
export interface PickerWindow extends Window {
  showSaveFilePicker?: (options: unknown) => Promise<WritableHandle>;
  showOpenFilePicker?: (options: unknown) => Promise<WritableHandle[]>;
}
export const pickerOptions = {
  types: [{ description: "Medication CSV", accept: { "text/csv": [".csv"] } }],
  excludeAcceptAllOption: true,
};
export const supportsFileSaving = () =>
  typeof (window as PickerWindow).showSaveFilePicker === "function";
export class BackupManager {
  private queue: Promise<void> = Promise.resolve();
  private timer?: ReturnType<typeof setTimeout>;
  status: BackupStatus = "External backup pending";
  detail = "";
  constructor(
    private database: TrackerDB,
    private changed: () => void = () => {},
  ) {}
  private report(status: BackupStatus, detail = "") {
    this.status = status;
    this.detail = detail;
    this.changed();
  }
  async refresh() {
    const [backup, snapshot] = await Promise.all([
      this.database.backup.get("backup"),
      this.database.snapshot(),
    ]);
    if (!supportsFileSaving())
      return this.report(
        "Automatic external file saving unsupported on this device",
      );
    if (
      backup?.handle &&
      (await backup.handle.queryPermission({ mode: "readwrite" })) !== "granted"
    )
      return this.report("External file permission required");
    this.report(
      backup?.revision === snapshot.revision
        ? "External backup up to date"
        : "External backup pending",
    );
  }
  schedule() {
    clearTimeout(this.timer);
    this.report(
      supportsFileSaving()
        ? "External backup pending"
        : "Automatic external file saving unsupported on this device",
    );
    this.timer = setTimeout(() => {
      void this.save();
    }, 600);
  }
  async associate(handle: WritableHandle, baseline: string) {
    await this.database.backup.put({ id: "backup", handle, baseline });
    this.report("External backup pending");
  }
  async detach() {
    const previous = await this.database.backup.get("backup");
    await this.database.backup.put({
      ...previous,
      id: "backup",
      handle: undefined,
      baseline: undefined,
    });
    await this.refresh();
  }
  async save(askPermission = false): Promise<void> {
    // Permission prompts must begin in the button's user gesture, before entering the write queue.
    if (askPermission) {
      const backup = await this.database.backup.get("backup");
      if (
        backup?.handle &&
        (await backup.handle.requestPermission({ mode: "readwrite" })) !==
          "granted"
      ) {
        this.report("External file permission required");
        return;
      }
    }
    const operation = async () => {
      const backup = await this.database.backup.get("backup");
      if (!backup?.handle) {
        await this.refresh();
        return;
      }
      if (
        (await backup.handle.queryPermission({ mode: "readwrite" })) !==
        "granted"
      ) {
        this.report("External file permission required");
        return;
      }
      const file = await backup.handle.getFile();
      const current = await file.text();
      if (backup.baseline !== undefined && current !== backup.baseline)
        throw new Error(
          "The associated CSV changed outside this app. Open it again to review and merge, or use Save as new file. Nothing was overwritten.",
        );
      const snapshot = await this.database.snapshot(),
        csv = toCSV(snapshot.entries);
      const stream = await backup.handle.createWritable();
      try {
        await stream.write(csv);
        await stream.close();
      } catch (error) {
        await stream.abort?.().catch(() => {});
        throw error;
      }
      // Metadata is committed only after the external write succeeds.
      await this.database.backup.put({
        ...backup,
        baseline: csv,
        revision: snapshot.revision,
        lastBackup: new Date().toISOString(),
        method: "file",
      });
      await this.refresh();
    };
    this.queue = this.queue.then(async () => {
      try {
        if (typeof navigator !== "undefined" && navigator.locks)
          await navigator.locks.request("headache-external-backup", operation);
        else await operation();
      } catch (error) {
        const denied =
          error instanceof DOMException &&
          (error.name === "NotAllowedError" || error.name === "SecurityError");
        this.report(
          denied
            ? "External file permission required"
            : "External backup failed",
          error instanceof Error
            ? error.message
            : "Unable to write the external file. Your local records are safe.",
        );
      }
    });
    return this.queue;
  }
  async markPortable(revision: number, method: "download" | "share") {
    const backup = await this.database.backup.get("backup");
    await this.database.backup.put({
      ...backup,
      id: "backup",
      revision:
        backup?.handle || method === "download" ? backup?.revision : revision,
      lastBackup: new Date().toISOString(),
      method,
    });
    await this.refresh();
  }
}
export const backupManager = new BackupManager(db);
export function download(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob),
    a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}
