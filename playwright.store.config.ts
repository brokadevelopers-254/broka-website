import { defineConfig } from "@playwright/test";

const isCI = Boolean(process.env.CI);

/**
 * End-to-end suite for online store setup, business gate, store launch,
 * billing and My Store settings, run against a deterministic mock of the
 * BROKA API so no test touches production stores or M-Pesa.
 *
 * Usage: npm run build && npm run test:store
 */
export default defineConfig({
  testDir: "./tests",
  testMatch: "store-setup.spec.ts",
  fullyParallel: false,
  workers: 1,
  forbidOnly: isCI,
  retries: 0,
  reporter: isCI ? [["list"], ["html", { outputFolder: "playwright-report-store", open: "never" }]] : "list",
  outputDir: "test-results/store",
  timeout: 120_000,
  expect: { timeout: 15_000 },
  use: {
    baseURL: "http://127.0.0.1:3013",
    browserName: "chromium",
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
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
      command: "node tests/mock-broka-store-api.mjs",
      url: "http://127.0.0.1:4013/health",
      reuseExistingServer: true,
      timeout: 30_000,
    },
    {
      command: "BROKA_API_URL=http://127.0.0.1:4013 npm run start -- --hostname 127.0.0.1 --port 3013",
      url: "http://127.0.0.1:3013/api/auth/legal",
      reuseExistingServer: !isCI,
      timeout: 60_000,
    },
  ],
});
