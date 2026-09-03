// Not part of the suite's assertions: drives the three onboarding steps and
// saves a PNG of each. Skipped unless BMQ_SHOTS names a directory:
//   BMQ_SHOTS=/tmp/shots npx playwright test test/e2e/screenshots.spec.mjs
import { test, expect, PAT } from "../fixtures.mjs";

const DIR = process.env.BMQ_SHOTS;

const identity = { id: "42", name: "Test Reviewer", email: "reviewer@example.com", groups: [{ id: "900", name: "Test Workspace" }] };

test("onboarding screenshots", async ({ seed, openOnboarding, page: _ }) => {
  test.skip(!DIR, "set BMQ_SHOTS");

  // Step 1, at the moment of choosing where notes go.
  await seed({ replace: true, sync: { onboarding: { step: 1, done: false } } });
  let page = await openOnboarding();
  await page.setViewportSize({ width: 1000, height: 900 });
  await page.locator('.dest[data-kind="asana"]').click();
  await expect(page.locator("#oauthBtn")).toBeVisible();
  await page.screenshot({ path: `${DIR}/step-1-connect.png` });

  // Step 2, with a project chosen so the outcome sentence is visible.
  await seed({ replace: true, sync: { destination: { kind: "asana", auth: { method: "pat", token: PAT }, container: null }, me: identity, onboarding: { step: 2, done: false } } });
  await page.close();
  page = await openOnboarding();
  await page.setViewportSize({ width: 1000, height: 900 });
  await page.locator('.opt[data-id="700"]').click();
  await expect(page.locator("#outcome")).toBeVisible();
  await page.screenshot({ path: `${DIR}/step-2-project.png` });

  // Step 3, practice site live with the first coach mark up.
  await seed({ replace: true, sync: { destination: { kind: "asana", auth: { method: "pat", token: PAT }, container: { id: "700", name: "Prototype feedback", group: { id: "900", name: "Test Workspace" } } }, me: identity, onboarding: { step: 3, done: false } } });
  await page.close();
  page = await openOnboarding();
  await page.setViewportSize({ width: 1200, height: 1000 });
  const demo = page.frameLocator("#demo");
  await expect(demo.locator("#bmq-host .coach")).toBeVisible();
  await demo.locator("#hero-heading").hover();
  await expect(demo.locator("#bmq-host .coach")).toContainText("Click to write a note");
  await page.screenshot({ path: `${DIR}/step-3-try-it.png` });
});
