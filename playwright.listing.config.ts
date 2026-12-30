import { defineConfig } from "@playwright/test";

const isCI = Boolean(process.env.CI);

/**
 * End-to-end suite for the listing detail screen (ProductScreen port) and its
 * parity screenshot capture, against a deterministic mock BROKA API on 4014.
 *
 * Usage: npm run build && npm run test:listing
 */
export default defineConfig({
  testDir: "./tests",
  testMatch: ["listing-detail.spec.ts", "direct-messaging.spec.ts", "messaging-parity.spec.ts", "user-profile.spec.ts", "launch-offers.spec.ts"],
  fullyParallel: false,
  workers: 1,
  forbidOnly: isCI,
  retries: 0,
  reporter: isCI ? [["list"], ["html", { outputFolder: "playwright-report-listing", open: "never" }]] : "list",
  outputDir: "test-results/listing",
  timeout: 120_000,
  expect: { timeout: 15_000 },
  use: {
    baseURL: "http://127.0.0.1:3014",
    browserName: "chromium",
    viewport: { width: 390, height: 1400 },
    deviceScaleFactor: 2,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    launchOptions: {
      executablePath: process.env.PLAYWRIGHT_CHROMIUM_PATH || "/usr/bin/chromium",
    },
  },
  webServer: [
    {
      command: "node tests/mock-broka-listing-api.mjs",
      url: "http://127.0.0.1:4014/health",
      reuseExistingServer: true,
      timeout: 30_000,
    },
    {
      command: "BROKA_API_URL=http://127.0.0.1:4014 npm run start -- --hostname 127.0.0.1 --port 3014",
      url: "http://127.0.0.1:3014/api/auth/legal",
      reuseExistingServer: !isCI,
      timeout: 60_000,
    },
  ],
});
