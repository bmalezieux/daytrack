import { defineConfig, devices } from "@playwright/test";
export default defineConfig({
  testDir: "tests/dev",
  use: {
    baseURL: "http://127.0.0.1:5182/daytrack/",
    trace: "retain-on-failure",
  },
  projects: [{ name: "firefox-dev", use: { ...devices["Desktop Firefox"] } }],
  webServer: {
    command: "npm run dev -- --port 5182 --strictPort",
    url: "http://127.0.0.1:5182/daytrack/",
    reuseExistingServer: false,
  },
});
