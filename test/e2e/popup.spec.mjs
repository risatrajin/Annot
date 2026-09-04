// The popup is two lines and a button. There is no setup page: before a name
// exists it can only point the reviewer at a prototype.

import { test, expect } from "../fixtures.mjs";

const named = { me: { name: "Test Reviewer" } };

test("before a name exists it says where to start", async ({ context, fake, seed, openPopup }) => {
  await seed({ replace: true, sync: {}, local: { activeOrigins: [] } });
  const page = context.pages()[0] ?? (await context.newPage());
  await page.goto(fake.demoUrl);

  const popup = await openPopup();
  await expect(popup.locator("#setup")).toBeVisible();
  await expect(popup.locator("#ready")).toBeHidden();
  await expect(popup.locator("#setupLead")).toHaveText("Open a prototype and press Review this page.");
  await expect(popup.locator("#setupToggle")).toHaveText("Review this page");
});

test("reports only, once a name exists and no tool is connected", async ({ context, fake, seed, openPopup }) => {
  await seed({ replace: true, sync: named, local: { activeOrigins: [] } });
  const page = context.pages()[0] ?? (await context.newPage());
  await page.goto(fake.demoUrl);

  const popup = await openPopup();
  await expect(popup.locator("#ready")).toBeVisible();
  await expect(popup.locator("#setup")).toBeHidden();
  await expect(popup.locator("#status")).toHaveText("Reviewing as Test Reviewer · Reports only");
  await expect(popup.locator("#disconnect")).toBeHidden();
});

test("where notes go, once a tool is connected", async ({ context, fake, seed, openPopup }) => {
  await seed();
  const page = context.pages()[0] ?? (await context.newPage());
  await page.goto(fake.demoUrl);

  const popup = await openPopup();
  await expect(popup.locator("#status")).toHaveText("Reviewing as Test Reviewer · Notes go to Prototype feedback");
  await expect(popup.locator("#disconnect")).toBeVisible();
});

test("the review toggle turns the overlay on for this site", async ({ context, fake, seed, openPopup }) => {
  await seed({ replace: true, sync: named, local: { activeOrigins: [] } });
  const page = context.pages()[0] ?? (await context.newPage());
  await page.goto(fake.demoUrl);

  const popup = await openPopup();
  await expect(popup.locator("#toggle")).toHaveText("Review this page");
  await popup.locator("#toggle").click();
  await expect(page.locator("#bmq-host .fab")).toBeVisible();
});

test("disconnect clears the credential but keeps the reviewer", async ({ context, fake, seed, openPopup }) => {
  await seed();
  const page = context.pages()[0] ?? (await context.newPage());
  await page.goto(fake.demoUrl);

  const popup = await openPopup();
  await popup.locator("#disconnect").click();
  await expect(popup.locator("#status")).toHaveText("Reviewing as Test Reviewer · Reports only");

  const sync = await popup.evaluate(() => chrome.storage.sync.get(null));
  expect(sync.destination).toBeUndefined();
  expect(sync.me).toEqual({ name: "Test Reviewer" });
});
