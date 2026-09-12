// Nothing fails in silence: every refusal gets a line the reviewer can act on.

import { test, expect, openSettings } from "../fixtures.mjs";

const host = (p) => p.locator("#annot-host");

test("a refused screenshot is said out loud, and the note says it too", async ({ demo, seed, worker }) => {
  await seed();
  const page = await demo();

  // Make the capture fail the way Chrome does when it will not photograph a tab.
  await worker.evaluate(() => {
    globalThis.__realCapture = chrome.tabs.captureVisibleTab;
    chrome.tabs.captureVisibleTab = () => Promise.reject(new Error("Cannot capture this tab"));
  });

  await page.locator('[data-testid="hero-heading"]').click();
  await host(page).locator(".card #t").fill("Written without a picture");
  await host(page).locator('.card [data-act="add"]').click();
  await expect(host(page).locator(".panel .note-row")).toHaveCount(1);

  await expect(host(page).locator(".panel #hint")).toContainText("Chrome would not give a picture of this tab");

  // The note is kept — it just says what is missing, and offers the retake.
  await host(page).locator(".panel .note-row").first().click();
  await expect(host(page).locator(".card .d-head")).toContainText("No screenshot");
  await expect(host(page).locator('.card [data-act="retake"]')).toBeVisible();

  await worker.evaluate(() => {
    chrome.tabs.captureVisibleTab = globalThis.__realCapture;
  });
});

test("a note that cannot be saved says so instead of looking saved", async ({ demo, seed }) => {
  await seed();
  // The build's fault shim makes every write of notes: refuse, the way a full
  // profile does.
  const page = await demo("?fail=notes");

  await page.locator('[data-testid="hero-heading"]').click();
  await host(page).locator(".card #t").fill("One that will not stick");
  await host(page).locator('.card [data-act="add"]').click();

  await expect(host(page).locator(".toast, .panel #hint.err").first()).toContainText("would not save the annotation");
  await expect(host(page).locator(".toast, .panel #hint.err").first()).toContainText("QUOTA_BYTES");
});

test("a setting that will not save says so", async ({ demo, seed, worker }) => {
  await seed();
  const page = await demo();

  // sync refuses every write, as it does past its write-per-minute ceiling.
  await worker.evaluate(() => {
    chrome.storage.sync.set = () => Promise.reject(new Error("MAX_WRITE_OPERATIONS_PER_MINUTE quota exceeded"));
  });

  await openSettings(page, "annotations");
  await host(page).locator("#field-screenshot").click();
  // Settings is reached through the panel, so the panel's status line is where
  // a refusal belongs — a toast over an open panel is the quieter of the two.
  await expect(host(page).locator(".panel #hint")).toContainText("MAX_WRITE_OPERATIONS_PER_MINUTE");
});

test("a name that will not save says so", async ({ demo, seed, worker }) => {
  await seed();
  const page = await demo();
  await worker.evaluate(() => {
    chrome.storage.sync.set = () => Promise.reject(new Error("sync is unavailable"));
  });

  await openSettings(page);
  await host(page).locator("#setName").fill("Ada Lovelace");
  await host(page).locator("#setName").blur();
  await expect(host(page).locator("#profileErr")).toContainText("sync is unavailable");

  // And it is said again on the next try rather than only the first: a field
  // that has silently stopped saving is worse than one that keeps refusing.
  await host(page).locator("#setName").fill("Grace Hopper");
  await host(page).locator("#setName").blur();
  await expect(host(page).locator("#profileErr")).toContainText("sync is unavailable");
});

test("the toolbar icon says when a page cannot be reviewed", async ({ context, worker, extensionId }) => {
  const page = await context.newPage();
  await page.goto(`chrome-extension://${extensionId}/report.html`);
  const tabId = await worker.evaluate(
    async () => (await chrome.tabs.query({ active: true, currentWindow: true }))[0].id,
  );

  await worker.evaluate(async (id) => {
    const tab = await chrome.tabs.get(id);
    await self.Annot.toggleReview(tab);
  }, tabId);

  const badge = await worker.evaluate((id) => chrome.action.getBadgeText({ tabId: id }), tabId);
  const title = await worker.evaluate((id) => chrome.action.getTitle({ tabId: id }), tabId);
  expect(badge).toBe("—");
  expect(title).toContain("cannot be reviewed");
});

test("the panel's status line is announced", async ({ demo, seed }) => {
  await seed();
  const page = await demo();
  await page.locator('[data-testid="hero-heading"]').click();
  await host(page).locator(".card #t").fill("One");
  await host(page).locator('.card [data-act="add"]').click();
  await expect(host(page).locator(".panel .note-row")).toHaveCount(1);

  const hint = host(page).locator(".panel #hint");
  await expect(hint).toHaveAttribute("role", "status");
  await expect(hint).toHaveAttribute("aria-live", "polite");
});
