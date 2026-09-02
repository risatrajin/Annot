import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./test/e2e",
  // The fake Asana records a global call log, so tests run one at a time.
  workers: 1,
  fullyParallel: false,
  timeout: 30_000,
  expect: { timeout: 7_000 },
  reporter: process.env.CI ? "list" : [["list"]],
  use: { actionTimeout: 7_000 },
});
