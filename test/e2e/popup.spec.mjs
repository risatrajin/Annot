// The popup after setup: one status line, one button, and a way into the
// optional connect flow. Setup means a name and a finished practice run;
// a connected tool is extra.

import { test, expect } from "../fixtures.mjs";

test("an unset-up install is pointed at onboarding", async ({ context, fake, seed, openPopup }) => {
  await seed({ replace: true, sync: {}, local: { activeOrigins: [] } });
  const page = context.pages()[0] ?? (await context.newPage());
  await page.goto(fake.demoUrl);

  const popup = await openPopup();
  await expect(popup.locator("#setup")).toBeVisible();
  await expect(popup.locator("#ready")).toBeHidden();
  await expect(popup.locator("#setupBtn")).toHaveText("Set up BMQ");

  const [onboarding] = await Promise.all([
    context.waitForEvent("page"),
    popup.locator("#setupBtn").click(),
  ]);
  await onboarding.waitForLoadState();
  await expect(onboarding).toHaveURL(/onboarding\.html$/);
});

test("a half-finished setup says so and offers to finish it", async ({ context, fake, seed, openPopup }) => {
  await seed({ replace: true, sync: { me: { name: "Test Reviewer" }, onboarding: { flow: "start", step: 2, done: false } }, local: { activeOrigins: [] } });
  const page = context.pages()[0] ?? (await context.newPage());
  await page.goto(fake.demoUrl);

  const popup = await openPopup();
  await expect(popup.locator("#setup")).toBeVisible();
  await expect(popup.locator("#setupLead")).toContainText("Almost there, Test Reviewer");
  await expect(popup.locator("#setupBtn")).toHaveText("Finish setting up");
});

test("set up without a tool: reports only, and a way to connect one", async ({ context, fake, seed, openPopup, worker }) => {
  await seed({ replace: true, sync: { me: { name: "Test Reviewer" }, onboarding: { flow: "start", step: 2, done: true } }, local: { activeOrigins: [] } });
  const page = context.pages()[0] ?? (await context.newPage());
  await page.goto(fake.demoUrl);

  const popup = await openPopup();
  await expect(popup.locator("#ready")).toBeVisible();
  await expect(popup.locator("#status")).toHaveText(/^Reviewing as Test Reviewer · Reports only · Connect a tool$/);
  await expect(popup.locator("#disconnect")).toBeHidden();

  const [onboarding] = await Promise.all([context.waitForEvent("page"), popup.locator("#connect").click()]);
  await onboarding.waitForLoadState();
  await expect(onboarding.locator("#stepConnect")).toBeVisible();
  const { onboarding: saved } = await worker.evaluate(() => chrome.storage.sync.get("onboarding"));
  expect(saved).toEqual({ flow: "connect", step: 1, done: true });
});

test("after connecting a tool the popup is one status line and a review button", async ({ context, fake, seed, openPopup }) => {
  await seed({ local: { activeOrigins: [] } });
  const page = context.pages()[0] ?? (await context.newPage());
  await page.goto(fake.demoUrl);

  const popup = await openPopup();
  await expect(popup.locator("#ready")).toBeVisible();
  await expect(popup.locator("#setup")).toBeHidden();
  await expect(popup.locator("#status")).toHaveText(/^Reviewing as Test Reviewer · Notes go to Prototype feedback · Change$/);
  await expect(popup.locator("#disconnect")).toBeVisible();

  await expect(popup.locator("#toggle")).toHaveText("Review this page");
  await popup.locator("#toggle").click();

  await expect(page.locator("#bmq-host .fab")).toBeVisible();
});

test("Change reopens the connect flow at the project step", async ({ context, fake, seed, openPopup, worker }) => {
  await seed();
  const page = context.pages()[0] ?? (await context.newPage());
  await page.goto(fake.demoUrl);

  const popup = await openPopup();
  const [onboarding] = await Promise.all([
    context.waitForEvent("page"),
    popup.locator("#change").click(),
  ]);
  await onboarding.waitForLoadState();
  await expect(onboarding.locator("#stepProject")).toBeVisible();

  const { onboarding: saved } = await worker.evaluate(() => chrome.storage.sync.get("onboarding"));
  expect(saved).toEqual({ flow: "connect", step: 2, done: true });
});

test("disconnecting the tool keeps the reviewer and goes back to reports only", async ({ context, fake, seed, openPopup }) => {
  await seed();
  const page = context.pages()[0] ?? (await context.newPage());
  await page.goto(fake.demoUrl);

  const popup = await openPopup();
  await expect(popup.locator("#ready")).toBeVisible();
  await popup.locator("#disconnect").click();
  await expect(popup.locator("#status")).toHaveText(/^Reviewing as Test Reviewer · Reports only · Connect a tool$/);

  const sync = await popup.evaluate(() => chrome.storage.sync.get(null));
  expect(sync.destination).toBeUndefined();
  expect(sync.me).toEqual({ name: "Test Reviewer" });
});
