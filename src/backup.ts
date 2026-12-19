import {
  db,
  type TrackerDB,
  type WritableHandle,
  type BackupState,
} from "./db";
import { toCSV } from "./csv";
export type BackupStatus =
  | "External backup up to date"
  | "External backup pending"
  | "External file permission required"
  | "External backup failed"
  | "Automatic external file saving unsupported on this device";
export interface PickerWindow extends Window {
  showSaveFilePicker?: (options: unknown) => Promise<WritableHandle>;
}
export const pickerOptions = {
  types: [{ description: "CSV backup", accept: { "text/csv": [".csv"] } }],
  excludeAcceptAllOption: true,
};
export const supportsFileSaving = () =>
  typeof (window as PickerWindow).showSaveFilePicker === "function";
export function exportHistory(backup?: BackupState) {
  // Old installations stored manual exports alongside linked-file timestamps.
  return {
    date:
      backup?.lastExport ??
      (backup?.method === "download" || backup?.method === "share"
        ? backup.lastBackup
        : undefined),
    revision: backup?.exportedRevision,
    method:
      backup?.exportMethod ??
      (backup?.method === "download" || backup?.method === "share"
        ? backup.method
        : undefined),
  };
}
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
  private exclusive(operation: () => Promise<void>): Promise<void> {
    const result = this.queue.then(async () => {
      if (typeof navigator !== "undefined" && navigator.locks)
        await navigator.locks.request("headache-external-backup", operation);
      else await operation();
    });
    this.queue = result.then(
      () => {},
      () => {},
    );
    return result;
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
      backup?.handle && backup.revision === snapshot.revision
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
    await this.exclusive(() =>
      this.database.transaction("rw", this.database.backup, async () => {
        const previous = await this.database.backup.get("backup");
        const history = exportHistory(previous);
        await this.database.backup.put({
          ...previous,
          id: "backup",
          handle,
          baseline,
          revision: undefined,
          lastBackup: undefined,
          method: undefined,
          lastExport: history.date,
          exportMethod: history.method,
        });
      }),
    );
    this.report("External backup pending");
  }
  async detach() {
    clearTimeout(this.timer);
    await this.exclusive(() =>
      this.database.transaction("rw", this.database.backup, async () => {
        const previous = await this.database.backup.get("backup");
        const history = exportHistory(previous);
        await this.database.backup.put({
          ...previous,
          id: "backup",
          handle: undefined,
          baseline: undefined,
          revision: undefined,
          lastBackup: undefined,
          method: undefined,
          lastExport: history.date,
          exportMethod: history.method,
        });
      }),
    );
    await this.refresh();
  }
  async save(askPermission = false): Promise<void> {
    try {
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
      await this.exclusive(async () => {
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
        const current = await (await backup.handle.getFile()).text();
        if (backup.baseline !== undefined && current !== backup.baseline)
          throw new Error(
            "The linked CSV changed outside Daytrack. Import it to review the changes, then choose a backup file again. Nothing was overwritten.",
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
        await this.database.transaction(
          "rw",
          this.database.backup,
          async () => {
            const latest = await this.database.backup.get("backup");
            await this.database.backup.put({
              ...latest,
              id: "backup",
              handle: backup.handle,
              baseline: csv,
              revision: snapshot.revision,
              lastBackup: new Date().toISOString(),
              method: "file",
            });
          },
        );
        await this.refresh();
      });
    } catch (error) {
      const denied =
        error instanceof DOMException &&
        ["NotAllowedError", "SecurityError"].includes(error.name);
      this.report(
        denied ? "External file permission required" : "External backup failed",
        error instanceof Error
          ? error.message
          : "Unable to update the linked file. Your device records are safe.",
      );
    }
  }
  async markPortable(revision: number, method: "download" | "share" | "saved") {
    await this.database.transaction("rw", this.database.backup, async () => {
      const previous = await this.database.backup.get("backup");
      await this.database.backup.put({
        ...previous,
        id: "backup",
        exportedRevision: revision,
        lastExport: new Date().toISOString(),
        exportMethod: method,
      });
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
