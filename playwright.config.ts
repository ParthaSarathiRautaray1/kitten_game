import { defineConfig, devices } from "@playwright/test";

const PORT = Number(process.env["PORT"] ?? 3000);
const baseURL = process.env["PLAYWRIGHT_BASE_URL"] ?? `http://localhost:${PORT}`;

/**
 * Playwright drives the important end-to-end flows (lobby, joining,
 * playing a game). Mobile viewports are first-class citizens here
 * because the game is designed mobile-first.
 */
export default defineConfig({
  testDir: "./e2e",
  fullyParallel: true,
  // The DB-backed specs create games through Server Functions against a dev
  // server that is compiling routes while every worker hammers it at once.
  timeout: 90_000,
  expect: { timeout: 20_000 },
  forbidOnly: !!process.env["CI"],
  retries: process.env["CI"] ? 2 : 0,
  ...(process.env["CI"] ? { workers: 1 } : {}),
  reporter: process.env["CI"] ? "github" : "list",
  use: {
    baseURL,
    trace: "on-first-retry",
  },
  projects: [
    { name: "desktop-chromium", use: { ...devices["Desktop Chrome"] } },
    // Mobile projects run in Chromium so a single browser download covers all viewports.
    { name: "mobile-small", use: { ...devices["iPhone SE"], browserName: "chromium" } },
    { name: "mobile-large", use: { ...devices["Pixel 7"], browserName: "chromium" } },
  ],
  webServer: {
    command: "npm run dev",
    url: baseURL,
    reuseExistingServer: !process.env["CI"],
    timeout: 120_000,
  },
});
