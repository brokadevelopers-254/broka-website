import { defineConfig } from "@playwright/test";

const isCI = Boolean(process.env.CI);

/**
 * End-to-end suite for sign up, log in, selfie, password reset and session
 * security, run against a deterministic mock of the BROKA API so no test
 * touches production users or sends real SMS messages.
 *
 * Usage: npm run build && npm run test:auth
 */
export default defineConfig({
  testDir: "./tests",
  testMatch: "auth-flows.spec.ts",
  fullyParallel: false,
  workers: 2,
  forbidOnly: isCI,
  retries: 0,
  reporter: isCI ? [["list"], ["html", { outputFolder: "playwright-report", open: "never" }]] : "list",
  outputDir: "test-results/auth",
  timeout: 120_000,
  expect: { timeout: 12_000 },
  use: {
    baseURL: "http://127.0.0.1:3011",
    browserName: "chromium",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    launchOptions: {
      args: [
        "--use-fake-device-for-media-stream",
        "--use-fake-ui-for-media-stream",
      ],
    },
  },
  webServer: [
    {
      command: "node tests/mock-broka-api.mjs",
      url: "http://127.0.0.1:4011/health",
      reuseExistingServer: true,
      timeout: 30_000,
    },
    {
      command: "BROKA_API_URL=http://127.0.0.1:4011 npm run start -- --hostname 127.0.0.1 --port 3011",
      url: "http://127.0.0.1:3011/api/auth/legal",
      reuseExistingServer: !isCI,
      timeout: 60_000,
    },
  ],
});
