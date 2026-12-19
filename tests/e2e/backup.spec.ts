import { test, expect, type Page } from "@playwright/test";
import { readFile } from "node:fs/promises";

async function manualDownloads(page: Page) {
  await page.addInitScript(() => {
    Object.defineProperty(window, "showSaveFilePicker", {
      configurable: true,
      value: undefined,
    });
    Object.defineProperty(navigator, "canShare", {
      configurable: true,
      value: () => false,
    });
  });
}
async function openBackup(page: Page) {
  await page.getByRole("button", { name: "Backup", exact: true }).click();
}
async function importText(page: Page, text: string) {
  await page
    .getByLabel("Import CSV", { exact: true })
    .setInputFiles({
      name: "synthetic.csv",
      mimeType: "text/csv",
      buffer: Buffer.from(text),
    });
  await expect(
    page.getByRole("region", { name: "Import preview" }),
  ).toBeVisible();
}
async function editDate(page: Page, date: string, medication = "A") {
  await page.getByRole("button", { name: "Daily entry" }).click();
  await page.getByLabel("Entry date").fill(date);
  await page
    .getByRole("button", { name: `Increase ${medication}`, exact: true })
    .click();
}

test("daily saving is complete, with only two main backup actions", async ({
  page,
}) => {
  await page.goto("./");
  await expect(page.getByRole("status")).toContainText("Saved on this device");
  await expect(page.getByRole("button", { name: /Keep a backup/ })).toHaveCount(
    0,
  );
  await openBackup(page);
  await expect(
    page.getByRole("heading", { name: "Backup", exact: true }),
  ).toBeVisible();
  await expect(page.locator(".backup-overview button")).toHaveCount(2);
  await expect(
    page.getByRole("button", { name: "Back up data", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Import backup", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByText("No external file associated.", { exact: true }),
  ).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "Delete all records" }),
  ).toBeHidden();
  await expect(
    page.getByText(/Automatic file updates aren’t available/),
  ).toBeHidden();
});

test("CSV download records an export, survives reload and detects later edits", async ({
  page,
}) => {
  await manualDownloads(page);
  await page.goto("./");
  await editDate(page, "2024-02-29");
  await openBackup(page);
  const downloaded = page.waitForEvent("download");
  await page.getByRole("button", { name: "Back up data", exact: true }).click();
  const file = await downloaded;
  expect(file.suggestedFilename()).toBe("daytrack-data.csv");
  expect(await readFile((await file.path())!, "utf8")).toContain(
    "2024-02-29,1,0,0",
  );
  await expect(
    page.getByText("No changes since your last export.", { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByText(/A download was requested; check that you kept the file/),
  ).toBeVisible();
  await page.reload();
  await openBackup(page);
  await expect(
    page.getByText("No changes since your last export.", { exact: true }),
  ).toBeVisible();
  await editDate(page, "2024-02-29");
  await openBackup(page);
  await expect(
    page.getByText("You have changes since your last export.", { exact: true }),
  ).toBeVisible();
});

test("one backup action offers sharing destinations and cancelled shares leave history untouched", async ({
  page,
}) => {
  await page.addInitScript(() => {
    Object.assign(window, { shareMode: "cancel", sharedCSV: "" });
    Object.defineProperty(navigator, "canShare", {
      configurable: true,
      value: () => true,
    });
    Object.defineProperty(navigator, "share", {
      configurable: true,
      value: async (data: ShareData) => {
        if (Reflect.get(window, "shareMode") === "cancel")
          throw new DOMException("Cancelled", "AbortError");
        Reflect.set(window, "sharedCSV", await data.files![0].text());
      },
    });
  });
  await page.goto("./");
  await editDate(page, "2024-02-29");
  await openBackup(page);
  await page.getByRole("button", { name: "Back up data", exact: true }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Save CSV", exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Share…", exact: true }).click();
  await expect(page.getByRole("dialog")).toBeHidden();
  await expect(page.locator(".backup-facts")).toContainText("Never");
  await page.evaluate(() => Reflect.set(window, "shareMode", "send"));
  await page.getByRole("button", { name: "Back up data", exact: true }).click();
  await page.getByRole("button", { name: "Share…", exact: true }).click();
  await expect(
    page.getByText("No changes since your last export.", { exact: true }),
  ).toBeVisible();
  expect(await page.evaluate(() => Reflect.get(window, "sharedCSV"))).toContain(
    "2024-02-29,1,0,0",
  );
  await expect(
    page.getByText(/Sharing was completed; check the receiving app/),
  ).toBeVisible();
});

test("identical overlaps combine without conflict prompts and merge preserves other dates", async ({
  page,
}) => {
  await page.goto("./");
  await editDate(page, "2024-02-29");
  await editDate(page, "2024-02-28", "K");
  await openBackup(page);
  await importText(
    page,
    "date,A,K,L\n2024-02-29,1,0,0\n2024-02-29,1,0,0\n2024-03-01,0,0,2",
  );
  await expect(
    page.getByRole("region", { name: "Import preview" }),
  ).toContainText("1 new · 1 unchanged");
  await expect(
    page.getByRole("group", { name: "Choose values for differing dates" }),
  ).toHaveCount(0);
  await page
    .getByRole("button", { name: "Confirm import", exact: true })
    .click();
  await page.getByRole("button", { name: "Daily entry" }).click();
  await page.getByLabel("Entry date").fill("2024-02-28");
  await expect(page.getByLabel("K quantity")).toHaveValue("1");
  await page.getByLabel("Entry date").fill("2024-03-01");
  await expect(page.getByLabel("L quantity")).toHaveValue("2");
});

test("conflicting device and CSV values require explicit choices", async ({
  page,
}) => {
  await page.goto("./");
  await editDate(page, "2024-02-29");
  await openBackup(page);
  await importText(
    page,
    "date,A,K,L\n2024-02-29,9,0,0\n2024-03-01,0,0,0\n2024-03-01,2,0,0",
  );
  await expect(
    page.getByRole("button", { name: "Confirm import", exact: true }),
  ).toBeDisabled();
  await page
    .getByLabel("Values for 2024-02-29", { exact: true })
    .selectOption({ label: "In CSV: A9" });
  await expect(
    page.getByRole("button", { name: "Confirm import", exact: true }),
  ).toBeDisabled();
  await page
    .getByLabel("Values for 2024-03-01", { exact: true })
    .selectOption({ label: "In CSV: A2" });
  await page
    .getByRole("button", { name: "Confirm import", exact: true })
    .click();
  await page.getByRole("button", { name: "Daily entry" }).click();
  await page.getByLabel("Entry date").fill("2024-02-29");
  await expect(page.getByLabel("A quantity")).toHaveValue("9");
  await page.getByLabel("Entry date").fill("2024-03-01");
  await expect(page.getByLabel("A quantity")).toHaveValue("2");
});

test("malformed CSV removes a stale preview and preserves saved data", async ({
  page,
}) => {
  await page.goto("./");
  await editDate(page, "2024-02-29");
  await openBackup(page);
  await importText(page, "date,A,K,L\n2024-03-01,2,0,0");
  await page
    .getByLabel("Import CSV", { exact: true })
    .setInputFiles({
      name: "invalid.csv",
      mimeType: "text/csv",
      buffer: Buffer.from("date,A,K,L\n2024-03-01,=1+1,0,0"),
    });
  await expect(page.getByRole("alert")).toBeVisible();
  await expect(
    page.getByRole("region", { name: "Import preview" }),
  ).toHaveCount(0);
  await page.getByRole("button", { name: "Daily entry" }).click();
  await expect(page.getByLabel("A quantity")).toHaveValue("1");
});

test("replacement is advanced, confirmed, cancellable and only then destructive", async ({
  page,
}) => {
  await page.goto("./");
  await editDate(page, "2024-02-29");
  await openBackup(page);
  await importText(page, "date,A,K,L\n2024-03-01,2,0,0");
  await page.getByText("Advanced import options", { exact: true }).click();
  await page.getByLabel("Replace all saved records", { exact: true }).check();
  page.once("dialog", (dialog) => dialog.dismiss());
  await page
    .getByRole("button", { name: "Confirm import", exact: true })
    .click();
  await expect(
    page.getByRole("region", { name: "Import preview" }),
  ).toBeVisible();
  page.once("dialog", (dialog) => dialog.accept());
  await page
    .getByRole("button", { name: "Confirm import", exact: true })
    .click();
  await expect(
    page.getByRole("region", { name: "Import preview" }),
  ).toHaveCount(0);
  await page.getByRole("button", { name: "Daily entry" }).click();
  await page.getByLabel("Entry date").fill("2024-02-29");
  await expect(page.getByLabel("A quantity")).toHaveValue("0");
  await expect(
    page.getByText("Not recorded yet", { exact: true }),
  ).toBeVisible();
  await page.getByLabel("Entry date").fill("2024-03-01");
  await expect(page.getByLabel("A quantity")).toHaveValue("2");
});

test("manual writable-file export handles cancellation and failure without claiming success", async ({
  page,
}) => {
  await page.addInitScript(() => {
    Object.assign(window, { saveMode: "cancel", savedCSV: "" });
    Object.defineProperty(navigator, "canShare", {
      configurable: true,
      value: () => false,
    });
    Object.defineProperty(window, "showSaveFilePicker", {
      configurable: true,
      value: async () => {
        if (Reflect.get(window, "saveMode") === "cancel")
          throw new DOMException("Cancelled", "AbortError");
        return {
          createWritable: async () => ({
            write: async (text: string) => {
              if (Reflect.get(window, "saveMode") === "fail")
                throw new Error("Disk full");
              Reflect.set(window, "savedCSV", text);
            },
            close: async () => {},
          }),
        };
      },
    });
  });
  await page.goto("./");
  await editDate(page, "2024-02-29");
  await openBackup(page);
  await page.getByRole("button", { name: "Back up data", exact: true }).click();
  await expect(page.locator(".backup-facts")).toContainText("Never");
  await page.evaluate(() => Reflect.set(window, "saveMode", "fail"));
  await page.getByRole("button", { name: "Back up data", exact: true }).click();
  await expect(page.getByRole("alert")).toHaveText("Disk full");
  await expect(page.locator(".backup-facts")).toContainText("Never");
  await page.evaluate(() => Reflect.set(window, "saveMode", "success"));
  await page.getByRole("button", { name: "Back up data", exact: true }).click();
  await expect(
    page.getByText("No changes since your last export.", { exact: true }),
  ).toBeVisible();
  expect(await page.evaluate(() => Reflect.get(window, "savedCSV"))).toContain(
    "2024-02-29,1,0,0",
  );
  await expect(
    page.getByText(/The CSV was written successfully/),
  ).toBeVisible();
  await page.getByRole("button", { name: "Daily entry" }).click();
  await expect(page.getByLabel("A quantity")).toHaveValue("1");
});
