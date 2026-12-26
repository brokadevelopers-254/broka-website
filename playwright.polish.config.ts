import { defineConfig } from "@playwright/test";

const isCI = Boolean(process.env.CI);

/**
 * End-to-end regression suite for the web-first navigation, form-first
 * sign-in/sign-up page, and original cosmic background restoration.
 *
 * Usage: npm run build && npm run test:polish
 */
export default defineConfig({
  testDir: "./tests",
  testMatch: "web-first-polish.spec.ts",
  fullyParallel: false,
  workers: 1,
  forbidOnly: isCI,
  retries: 0,
  reporter: isCI ? [["list"], ["html", { outputFolder: "playwright-report-polish", open: "never" }]] : "list",
  outputDir: "test-results/polish",
  timeout: 90_000,
  expect: { timeout: 12_000 },
  use: {
    baseURL: "http://127.0.0.1:3022",
    browserName: "chromium",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    launchOptions: {
      executablePath: process.env.PLAYWRIGHT_CHROMIUM_PATH || "/usr/bin/chromium",
    },
  },
  webServer: [
    {
      command: "MOCK_API_PORT=4022 node tests/mock-broka-listing-api.mjs",
      url: "http://127.0.0.1:4022/health",
      reuseExistingServer: !isCI,
      timeout: 30_000,
    },
    {
      command: "BROKA_API_URL=http://127.0.0.1:4022 npm run start -- --hostname 127.0.0.1 --port 3022",
      url: "http://127.0.0.1:3022/api/auth/legal",
      reuseExistingServer: !isCI,
      timeout: 60_000,
    },
  ],
});
