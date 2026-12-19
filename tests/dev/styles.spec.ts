import { test, expect } from "@playwright/test";
test("Firefox renders development CSS without CSP violations", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.addInitScript(() => {
    const violations: string[] = [];
    Object.assign(window, { styleViolations: violations });
    document.addEventListener("securitypolicyviolation", (event) =>
      violations.push(event.violatedDirective),
    );
  });
  await page.goto("./");
  await expect(page.getByRole("link", { name: "daytrack." })).toBeVisible();
  await expect(page.locator(".stepper").first()).toHaveCSS("display", "flex");
  await expect(page.locator(".calendar")).toHaveCount(0);
  expect(
    await page.evaluate(() => document.styleSheets.length),
  ).toBeGreaterThan(0);
  expect(
    await page.evaluate(() => Reflect.get(window, "styleViolations")),
  ).toEqual([]);
  expect(errors).toEqual([]);
});
