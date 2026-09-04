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

test("the reviewer has an avatar and can change their name from the popup", async ({ context, fake, seed, openPopup, worker }) => {
  await seed({ replace: true, sync: { me: { name: "Rajin" } }, local: { activeOrigins: [] } });
  const page = context.pages()[0] ?? (await context.newPage());
  await page.goto(fake.demoUrl);

  const popup = await openPopup();
  await expect(popup.locator("#av svg")).toBeVisible();
  const before = await popup.locator("#av svg").innerHTML();
  await expect(popup.locator("#status")).toHaveText("Reviewing as Rajin · Reports only");
  await expect(popup.locator("#editForm")).toBeHidden();

  await popup.locator("#edit").click();
  await expect(popup.locator("#editForm")).toBeVisible();
  // One primary at a time: the review button steps aside while editing.
  await expect(popup.locator("#reviewBox")).toBeHidden();
  await expect(popup.locator("#nameInput")).toHaveValue("Rajin");

  await popup.locator("#nameInput").fill("Ada Lovelace");
  await popup.locator("#saveName").click();

  await expect(popup.locator("#editForm")).toBeHidden();
  await expect(popup.locator("#reviewBox")).toBeVisible();
  await expect(popup.locator("#status")).toHaveText("Reviewing as Ada Lovelace · Reports only");
  expect(await popup.locator("#av svg").innerHTML()).not.toBe(before);

  const { me } = await worker.evaluate(() => chrome.storage.sync.get("me"));
  expect(me.name).toBe("Ada Lovelace");
});

test("cancelling an edit changes nothing", async ({ context, fake, seed, openPopup, worker }) => {
  await seed({ replace: true, sync: { me: { name: "Rajin" } }, local: { activeOrigins: [] } });
  const page = context.pages()[0] ?? (await context.newPage());
  await page.goto(fake.demoUrl);

  const popup = await openPopup();
  await popup.locator("#edit").click();
  await popup.locator("#nameInput").fill("Someone else");
  await popup.locator("#cancelEdit").click();

  await expect(popup.locator("#editForm")).toBeHidden();
  await expect(popup.locator("#status")).toHaveText("Reviewing as Rajin · Reports only");
  const { me } = await worker.evaluate(() => chrome.storage.sync.get("me"));
  expect(me.name).toBe("Rajin");
});
