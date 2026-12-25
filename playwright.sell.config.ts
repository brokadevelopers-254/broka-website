import { defineConfig } from "@playwright/test";

const isCI = Boolean(process.env.CI);

/**
 * End-to-end suite for the listing posting wizard and Zeno seller tools,
 * run against a deterministic mock of the BROKA API so no test touches
 * production listings, stores or M-Pesa.
 *
 * Usage: npm run build && npm run test:sell
 */
export default defineConfig({
  testDir: "./tests",
  testMatch: "sell-wizard.spec.ts",
  fullyParallel: false,
  workers: 1,
  forbidOnly: isCI,
  retries: 0,
  reporter: isCI ? [["list"], ["html", { outputFolder: "playwright-report-sell", open: "never" }]] : "list",
  outputDir: "test-results/sell",
  timeout: 120_000,
  expect: { timeout: 15_000 },
  use: {
    baseURL: "http://127.0.0.1:3012",
    browserName: "chromium",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    launchOptions: {
      executablePath: process.env.PLAYWRIGHT_CHROMIUM_PATH || "/usr/bin/chromium",
      args: [
        "--use-fake-device-for-media-stream",
        "--use-fake-ui-for-media-stream",
      ],
    },
  },
  webServer: [
    {
      command: "node tests/mock-broka-sell-api.mjs",
      url: "http://127.0.0.1:4012/health",
      reuseExistingServer: true,
      timeout: 30_000,
    },
    {
      command: "BROKA_API_URL=http://127.0.0.1:4012 npm run start -- --hostname 127.0.0.1 --port 3012",
      url: "http://127.0.0.1:3012/api/auth/legal",
      reuseExistingServer: !isCI,
      timeout: 60_000,
    },
  ],
});
