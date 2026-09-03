// Choosing a destination, connecting to it with a personal access token, and
// picking a project — driven through the real popup. The popup is opened in a
// background tab so chrome.tabs.query still reports the prototype as the active
// tab, like it does for a real popup.

import { test, expect, PAT } from "../fixtures.mjs";

test("choose Asana, connect with a token, pick a project, turn review on", async ({ context, fake, seed, openPopup }) => {
  await seed({ replace: true, sync: {}, local: { activeOrigins: [] } });

  const page = context.pages()[0] ?? (await context.newPage());
  await page.goto(fake.demoUrl);
  await expect(page.locator("#bmq-host")).toHaveCount(0);

  const popup = await openPopup();

  // Destination first. Asana works; the rest are listed but not clickable.
  await expect(popup.locator("#pick")).toBeVisible();
  await expect(popup.locator('.dest[data-kind="asana"]')).toBeEnabled();
  await expect(popup.locator('.dest[data-kind="linear"]')).toBeDisabled();
  await expect(popup.locator('.dest[data-kind="linear"] .soon')).toHaveText("Coming soon");
  await popup.locator('.dest[data-kind="asana"]').click();

  await expect(popup.locator("#connect")).toBeVisible();
  await expect(popup.locator("#destName")).toHaveText("Asana");
  await expect(popup.locator("#ready")).toBeHidden();

  // The token path is tucked behind a link; OAuth is the button people see.
  await expect(popup.locator("#oauthBtn")).toBeVisible();
  await expect(popup.locator("#patBox")).toBeHidden();
  await popup.locator("#showPat").click();
  await popup.locator("#token").fill(PAT);
  await popup.locator("#connectBtn").click();

  await expect(popup.locator("#ready")).toBeVisible();
  await expect(popup.locator("#name")).toHaveText("Test Reviewer");
  await expect(popup.locator("#email")).toHaveText("reviewer@example.com");
  await expect(popup.locator("#av")).toHaveText("TR");
  await expect(popup.locator("#how")).toContainText("personal access token");
  await expect(popup.locator("#containerLabel")).toHaveText("Notes go to this project");

  await expect(popup.locator("#project option")).toHaveCount(3); // placeholder + two projects
  await popup.locator("#project").selectOption("700");
  await expect(popup.locator("#msg")).toContainText("Prototype feedback");

  await expect(popup.locator("#toggle")).toHaveText("Review this page");
  await popup.locator("#toggle").click();

  // The overlay mounts on the prototype and the origin is remembered.
  await expect(page.locator("#bmq-host .fab")).toBeVisible();
  const stored = await popup.evaluate(() => chrome.storage.local.get("activeOrigins")).catch(() => null);
  if (stored) expect(stored.activeOrigins).toContain(fake.url);
});

test("a bad token is reported and never stored", async ({ context, fake, seed, openPopup }) => {
  await seed({ replace: true, sync: {}, local: { activeOrigins: [] } });
  const page = context.pages()[0] ?? (await context.newPage());
  await page.goto(fake.demoUrl);

  const popup = await openPopup();
  await popup.locator('.dest[data-kind="asana"]').click();
  await popup.locator("#showPat").click();
  await popup.locator("#token").fill("1/not-a-real-token");
  await popup.locator("#connectBtn").click();

  await expect(popup.locator("#msg")).toContainText("did not accept");
  await expect(popup.locator("#connect")).toBeVisible();
  const sync = await popup.evaluate(() => chrome.storage.sync.get(null));
  expect(sync.destination).toEqual({ kind: "asana", auth: null, container: null });
  expect(sync.me).toBeUndefined();
});

test("disconnect clears the credential", async ({ context, fake, seed, openPopup }) => {
  await seed();
  const page = context.pages()[0] ?? (await context.newPage());
  await page.goto(fake.demoUrl);

  const popup = await openPopup();
  await expect(popup.locator("#ready")).toBeVisible();
  await popup.locator("#disconnect").click();
  // Back to the destination picker, with nothing left behind.
  await expect(popup.locator("#pick")).toBeVisible();

  const sync = await popup.evaluate(() => chrome.storage.sync.get(null));
  expect(sync.destination).toBeUndefined();
  expect(sync.me).toBeUndefined();
});
