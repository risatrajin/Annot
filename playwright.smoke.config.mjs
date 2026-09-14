// The real-account run. See docs/SMOKE.md. Not part of `npm test`: these tests
// need credentials, they write into the reviewer's own accounts, and they are
// paced by APIs that are entitled to take their time.
import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./test/smoke",
  workers: 1,
  fullyParallel: false,
  // A real API on a bad day, plus a sign-in someone has to type.
  timeout: 300_000,
  expect: { timeout: 30_000 },
  reporter: [["list"]],
  use: { actionTimeout: 30_000 },
});
