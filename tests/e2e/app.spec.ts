import { test, expect } from "@playwright/test";
test("daily entry, history, zeros, calendar and reload", async ({ page }) => {
  await page.goto("./");
  await expect(
    page.getByRole("status").filter({ hasText: "Saved locally" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Increase A", exact: true }).click();
  await expect(page.getByLabel("A quantity")).toHaveValue("1");
  await page.reload();
  await expect(page.getByLabel("A quantity")).toHaveValue("1");
  await page.getByLabel("Entry date").fill("2024-02-29");
  await page.getByRole("button", { name: "Increase A", exact: true }).click();
  await page.getByRole("button", { name: "Decrease A", exact: true }).click();
  await expect(
    page.getByText("Recorded zero consumption", { exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Calendar", exact: true }).click();
  await page.getByRole("button", { name: "2024-02-29: Recorded zero" }).click();
  await expect(page.getByLabel("Entry date")).toHaveValue("2024-02-29");
});
test("offline shell and entry survive restart", async ({ page, context }) => {
  await page.goto("./");
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await page.reload();
  await context.setOffline(true);
  await page.reload();
  await page.getByRole("button", { name: "Increase L", exact: true }).click();
  await expect(page.getByLabel("L quantity")).toHaveValue("1");
  const next = await context.newPage();
  await page.close();
  await next.goto("./");
  await expect(next.getByLabel("L quantity")).toHaveValue("1");
});
test("CSV import preview and explicit replacement confirmation", async ({
  page,
}) => {
  await page.goto("./");
  await page.getByRole("button", { name: "Increase K", exact: true }).click();
  await page
    .getByRole("button", { name: "Files & backup", exact: true })
    .click();
  await page.getByLabel("Import CSV", { exact: true }).setInputFiles({
    name: "synthetic.csv",
    mimeType: "text/csv",
    buffer: Buffer.from("date,A,K,L\n2024-02-29,2,1,0"),
  });
  await expect(
    page.getByRole("region", { name: "Import preview" }),
  ).toContainText("1 rows");
  await page.getByRole("button", { name: "Cancel import" }).click();
  await page.getByRole("button", { name: "Daily entry" }).click();
  await expect(page.getByLabel("K quantity")).toHaveValue("1");
});
test("annual table mapping and print", async ({ page }) => {
  await page.goto("./");
  await page.getByRole("button", { name: "Annual view" }).click();
  await page.getByLabel("Year", { exact: true }).fill("2024");
  await expect(
    page.getByRole("button", { name: "2024-02-29: Not recorded" }),
  ).toBeVisible();
  await page.emulateMedia({ media: "print" });
  await expect(page.getByRole("navigation")).toBeHidden();
  await expect(page.locator("caption")).toContainText("2024");
});

test("offline CSV import and Excel report generation", async ({
  page,
  context,
}) => {
  await page.goto("./");
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await page.reload();
  await context.setOffline(true);
  await page
    .getByRole("button", { name: "Files & backup", exact: true })
    .click();
  await page
    .getByLabel("Import CSV", { exact: true })
    .setInputFiles({
      name: "synthetic.csv",
      mimeType: "text/csv",
      buffer: Buffer.from("date,A,K,L\n2024-02-29,2,1,0"),
    });
  await page
    .getByRole("button", { name: "Confirm import", exact: true })
    .click();
  await page.getByRole("button", { name: "Annual view", exact: true }).click();
  await page.getByLabel("Year", { exact: true }).fill("2024");
  await expect(
    page.getByRole("button", { name: "2024-02-29: A2 K1" }),
  ).toBeVisible();
  const downloaded = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export Excel", exact: true }).click();
  expect((await downloaded).suggestedFilename()).toBe("daytrack-2024.xlsx");
});

test("service worker replacement preserves local records", async ({ page }) => {
  await page.goto("./");
  await page.getByRole("button", { name: "Increase A", exact: true }).click();
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await page.reload();
  await page.evaluate(async () => {
    const reg = await navigator.serviceWorker.register(
      "./sw.js?replacement-test=1",
    );
    if (!reg.waiting)
      await new Promise<void>((resolve) => {
        const worker = reg.installing;
        if (!worker) {
          resolve();
          return;
        }
        worker.addEventListener("statechange", () => {
          if (worker.state === "installed") resolve();
        });
      });
    reg.waiting?.postMessage("ACTIVATE_UPDATE");
  });
  await page.reload();
  await expect(page.getByLabel("A quantity")).toHaveValue("1");
});

test("elapsed days become zero automatically after midnight and after reopening", async ({
  page,
}) => {
  await page.clock.install({ time: new Date("2026-12-19T12:00:00Z") });
  await page.goto("./");
  await expect(
    page.getByRole("status").filter({ hasText: "Saved locally" }),
  ).toBeVisible();
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          new Promise<string | undefined>((resolve, reject) => {
            const request = indexedDB.open("headache-medication-tracker");
            request.onsuccess = () => {
              const database = request.result;
              const read = database
                .transaction("state")
                .objectStore("state")
                .get("dataset");
              read.onsuccess = () => {
                resolve(read.result?.trackingStart);
                database.close();
              };
              read.onerror = () => reject(read.error);
            };
          }),
      ),
    )
    .toBe("2026-12-19");
  await expect(
    page.getByRole("button", { name: "Record zero day" }),
  ).toHaveCount(0);
  await page.clock.setSystemTime(new Date("2026-12-20T12:00:00Z"));
  await page.clock.runFor(31_000);
  await page.getByLabel("Entry date").fill("2026-12-19");
  await expect(
    page.getByText("Recorded zero consumption", { exact: true }),
  ).toBeVisible();
  await page.clock.setSystemTime(new Date("2026-12-23T12:00:00Z"));
  await page.reload();
  await page.getByLabel("Entry date").fill("2026-12-22");
  await expect(
    page.getByText("Recorded zero consumption", { exact: true }),
  ).toBeVisible();
  await page.getByLabel("Entry date").fill("2026-12-18");
  await expect(
    page.getByText("Not recorded yet", { exact: true }),
  ).toBeVisible();
});

test("production styling, private identity and daily touch targets", async ({
  page,
}) => {
  await page.goto("./");
  await expect(page).toHaveTitle("Daytrack");
  await expect(page.locator(".stepper").first()).toHaveCSS("display", "flex");
  const policy = await page
    .locator('meta[http-equiv="Content-Security-Policy"]')
    .getAttribute("content");
  expect(policy).toContain("style-src 'self';");
  expect(policy).not.toContain("unsafe-inline");
  expect(policy).not.toContain("nonce-");
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
  for (const button of await page
    .locator(".stepper button, .datebar button, nav button")
    .all()) {
    const bounds = await button.boundingBox();
    expect(Math.round(bounds?.width ?? 0)).toBeGreaterThanOrEqual(48);
    expect(Math.round(bounds?.height ?? 0)).toBeGreaterThanOrEqual(48);
  }
});
