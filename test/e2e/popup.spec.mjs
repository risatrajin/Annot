// The popup after setup: one status line, one button, one way back into
// onboarding. Connecting and choosing a project live on onboarding.html now.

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
  await seed({ sync: { onboarding: { step: 2, done: false } } });
  const page = context.pages()[0] ?? (await context.newPage());
  await page.goto(fake.demoUrl);

  const popup = await openPopup();
  await expect(popup.locator("#setup")).toBeVisible();
  await expect(popup.locator("#setupLead")).toContainText("Connected to Asana");
  await expect(popup.locator("#setupBtn")).toHaveText("Finish setting up");
});

test("after setup the popup is one status line and a review button", async ({ context, fake, seed, openPopup }) => {
  await seed({ local: { activeOrigins: [] } });
  const page = context.pages()[0] ?? (await context.newPage());
  await page.goto(fake.demoUrl);

  const popup = await openPopup();
  await expect(popup.locator("#ready")).toBeVisible();
  await expect(popup.locator("#setup")).toBeHidden();
  await expect(popup.locator("#status")).toHaveText(/^Connected · Prototype feedback · Change$/);

  await expect(popup.locator("#toggle")).toHaveText("Review this page");
  await popup.locator("#toggle").click();

  await expect(page.locator("#bmq-host .fab")).toBeVisible();
});

test("Change reopens onboarding at the project step", async ({ context, fake, seed, openPopup, worker }) => {
  await seed();
  const page = context.pages()[0] ?? (await context.newPage());
  await page.goto(fake.demoUrl);

  const popup = await openPopup();
  const [onboarding] = await Promise.all([
    context.waitForEvent("page"),
    popup.locator("#change").click(),
  ]);
  await onboarding.waitForLoadState();
  await expect(onboarding.locator("#step2")).toBeVisible();

  const { onboarding: saved } = await worker.evaluate(() => chrome.storage.sync.get("onboarding"));
  expect(saved.step).toBe(2);
});

test("disconnect clears the credential and sends you back to setup", async ({ context, fake, seed, openPopup }) => {
  await seed();
  const page = context.pages()[0] ?? (await context.newPage());
  await page.goto(fake.demoUrl);

  const popup = await openPopup();
  await expect(popup.locator("#ready")).toBeVisible();
  await popup.locator("#disconnect").click();
  await expect(popup.locator("#setup")).toBeVisible();

  const sync = await popup.evaluate(() => chrome.storage.sync.get(null));
  expect(sync.destination).toBeUndefined();
  expect(sync.me).toBeUndefined();
});
