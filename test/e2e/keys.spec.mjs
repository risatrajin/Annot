// The keyboard.
//
// One key each, no modifier, because a chord over somebody else's prototype
// is a chord that prototype may already have. They are off while anything is
// being typed into and while a card, a dialog or a picture is up: each of
// those is its own context with its own Escape.

import { test, expect, openSettings } from "../fixtures.mjs";
import { readFile } from "node:fs/promises";

const host = (p) => p.locator("#annot-host");

const press = async (page, key) => {
  await page.keyboard.press(key);
  await page.waitForTimeout(120);
};

test("n writes a note on whatever the highlight is around", async ({ demo, seed }) => {
  await seed();
  const page = await demo();
  await page.locator('[data-testid="hero-heading"]').hover();
  await expect(host(page).locator(".hover")).toBeVisible();

  await press(page, "n");
  const card = host(page).locator(".card.compose");
  await expect(card).toBeVisible();
  // On the thing that was highlighted, not on whatever was clicked last.
  await expect(card.locator(".note-el, .tag, #t")).not.toHaveCount(0);
  await card.locator("#t").fill("Written without a click");
  await card.locator('[data-act="add"]').click();
  await expect(host(page).locator(".panel .note-row")).toHaveCount(1);
  await expect(host(page).locator(".panel .note-row .t").first()).toHaveText("Written without a click");
});

test("n with nothing under the pointer says so rather than doing nothing", async ({ demo, seed }) => {
  await seed();
  const page = await demo();
  await host(page).locator(".bar").waitFor();
  // The pointer has not been over the page, so there is no highlight.
  await press(page, "n");
  await expect(host(page).locator(".card")).toHaveCount(0);
  await expect(host(page).locator(".toast")).toContainText("Point at something first");
});

test("l, b, d and r reach the list, the mode, the devices and the review", async ({ demo, seed }) => {
  await seed();
  const page = await demo();
  await page.locator('[data-testid="hero-heading"]').click();
  await host(page).locator(".card #t").fill("One");
  await host(page).locator('.card [data-act="add"]').click();
  await expect(host(page).locator(".panel .note-row")).toHaveCount(1);

  // The list
  await press(page, "l");
  await expect(host(page).locator(".panel")).toHaveCount(0);
  await press(page, "l");
  await expect(host(page).locator(".panel")).toHaveCount(1);

  // Read the review, and again to put it away
  await press(page, "r");
  await expect(host(page).locator(".preview-all")).toHaveCount(1);
  await press(page, "r");
  await expect(host(page).locator(".preview-all")).toHaveCount(0);

  // Every screen at once, and again to close it
  await press(page, "d");
  await expect(host(page).locator(".wall")).toHaveCount(1);
  await press(page, "d");
  await expect(host(page).locator(".wall")).toHaveCount(0);

  // Browse, and back. Browse takes the list with it, as the bar's own switch does.
  await press(page, "b");
  await expect(host(page).locator('.bar [data-act="feedback"]')).not.toHaveClass(/on/);
  await expect(host(page).locator(".panel")).toHaveCount(0);
  await press(page, "b");
  await expect(host(page).locator(".panel")).toHaveCount(1);
});

test("a key pressed into a field is a letter", async ({ demo, seed }) => {
  await seed();
  const page = await demo();
  await page.locator('[data-testid="hero-heading"]').click();
  const field = host(page).locator(".card #t");
  await field.fill("");
  await field.focus();
  await page.keyboard.type("no blind derby");
  await expect(field).toHaveValue("no blind derby");
  // Not one of those opened anything.
  await expect(host(page).locator(".wall")).toHaveCount(0);
  await expect(host(page).locator(".preview-all")).toHaveCount(0);
  await expect(host(page).locator(".card.compose")).toHaveCount(1);

  // The page's own fields are fields too.
  await host(page).locator('.card [data-act="cancel"]').first().click();
  await page.evaluate(() => {
    const i = document.createElement("input");
    i.id = "theirs";
    document.body.prepend(i);
    i.focus();
  });
  await page.keyboard.type("dbrl");
  expect(await page.evaluate(() => document.getElementById("theirs").value)).toBe("dbrl");
  await expect(host(page).locator(".wall")).toHaveCount(0);
});

test("while a dialog is up the keys belong to it", async ({ demo, seed }) => {
  await seed();
  const page = await demo();
  await openSettings(page);
  await press(page, "d");
  await expect(host(page).locator(".wall")).toHaveCount(0);
  await expect(host(page).locator(".modal")).toHaveCount(1);
  await page.keyboard.press("Escape");
  await expect(host(page).locator(".modal")).toHaveCount(0);
});

test("? says what the keys are, and Browse has none of them", async ({ demo, seed }) => {
  await seed();
  const page = await demo();
  await press(page, "?");
  const keys = host(page).locator(".modal");
  await expect(keys.locator("h2")).toHaveText("Keys");
  await expect(keys.locator(".keys kbd")).not.toHaveCount(0);
  await expect(keys.locator(".keys")).toContainText("Read the review");
  // The browser's own is set where the browser sets it.
  await expect(keys.locator(".fine")).toContainText("Keyboard shortcuts");
  await page.keyboard.press("Escape");
  await expect(host(page).locator(".modal")).toHaveCount(0);

  // Browse is the page on its own: nothing of Annot's answers there —
  // except the way back, which is the same thing the bar's own switch is.
  await press(page, "b");
  await press(page, "d");
  await expect(host(page).locator(".wall")).toHaveCount(0);
  await press(page, "?");
  await expect(host(page).locator(".modal")).toHaveCount(0);
  await press(page, "n");
  await expect(host(page).locator(".card")).toHaveCount(0);
  await press(page, "b");
  await expect(host(page).locator('.bar [data-act="feedback"]')).toHaveClass(/on/);
});

test("switching review on and off has a shortcut of the browser's own", async () => {
  const manifest = JSON.parse(await readFile("extension/manifest.json", "utf8"));
  // There is no popup, so the action's own command is what fires
  // chrome.action.onClicked — the same thing the toolbar icon does.
  expect(manifest.commands._execute_action.suggested_key.default).toBe("Alt+Shift+A");
  // Named out of _locales, like everything else the browser shows.
  expect(manifest.commands._execute_action.description).toBe("__MSG_cmdToggle__");
  for (const lang of ["en", "bn"]) {
    const said = JSON.parse(await readFile(`extension/_locales/${lang}/messages.json`, "utf8"));
    expect(said.cmdToggle.message.length).toBeGreaterThan(0);
  }
});
