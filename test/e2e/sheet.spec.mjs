// Read the review: the whole review as one sheet (Mavcil 100-1822) — the
// prototype's address at the top, then every annotation down the page with the
// picture it was written against. It is what the report will say.

import { test, expect } from "../fixtures.mjs";

const host = (p) => p.locator("#annot-host");
const entries = (p) => host(p).locator(".sheet .entry");

async function write(page, target, title) {
  const rows = host(page).locator(".panel .note-row");
  const before = await rows.count();
  await page.locator(target).click();
  await host(page).locator(".card #t").fill(title);
  await host(page).locator('.card [data-act="add"]').click();
  await expect(rows).toHaveCount(before + 1);
}

const open = (page) => host(page).locator('.panel [data-act="preview"]').click();

test("every annotation down one page, numbered from 1", async ({ demo, seed }) => {
  await seed();
  const page = await demo();
  await write(page, '[data-testid="hero-heading"]', "One");
  await write(page, "#pricing-copy", "Two");
  await write(page, "#hero-copy", "Three");

  await open(page);
  await expect(entries(page)).toHaveCount(3);
  await expect(host(page).locator(".sheet .entry .n")).toHaveText(["1", "2", "3"]);
  await expect(host(page).locator(".sheet .entry h4")).toHaveText(["One", "Two", "Three"]);

  // The page says which prototype it is of, over a rule, the way the design
  // and the report both do.
  await expect(host(page).locator(".sheet header h2")).toHaveText("Annotations");
  await expect(host(page).locator(".sheet header .url")).toContainText("/demo/index.html");

  // One column, in order, never overlapping.
  const boxes = [];
  for (let i = 0; i < 3; i++) boxes.push(await entries(page).nth(i).boundingBox());
  expect(new Set(boxes.map((b) => Math.round(b.x))).size).toBe(1);
  for (let i = 1; i < boxes.length; i++)
    expect(boxes[i].y).toBeGreaterThanOrEqual(boxes[i - 1].y + boxes[i - 1].height);

  // And the picture each was written against, once the capture lands.
  await expect(host(page).locator(".sheet .entry .shot img")).toHaveCount(3, { timeout: 15_000 });

  // The thread runs between the entries and stops at the last one.
  await expect(host(page).locator(".sheet .entry .thread")).toHaveCount(3);
  await expect(host(page).locator(".sheet .entry:last-child .thread")).toBeHidden();
});

test("the sheet is of what the panel is showing", async ({ demo, seed }) => {
  await seed();
  const page = await demo();
  await write(page, '[data-testid="hero-heading"]', "Headline is too long");
  await write(page, "#pricing-copy", "Middle tier is wrong");

  await host(page).locator(".panel #q").fill("tier");
  await expect(host(page).locator(".panel .note-row")).toHaveCount(1);
  await open(page);

  await expect(entries(page)).toHaveCount(1);
  // Numbered by the whole list, so the annotation keeps the number it has there.
  await expect(host(page).locator(".sheet .entry .n")).toHaveText(["2"]);
  await expect(host(page).locator(".sheet header .fine")).toContainText("1 of 2");

  await host(page).locator('[data-act="preview-close"]').click();
  await host(page).locator(".panel #q").fill("nothing matches this");
  await expect(host(page).locator('.panel [data-act="preview"]')).toBeDisabled();
});

test("Escape closes the sheet, and the ✕ does too", async ({ demo, seed }) => {
  await seed();
  const page = await demo();
  await write(page, '[data-testid="hero-heading"]', "One");

  await open(page);
  await expect(host(page).locator(".sheet")).toHaveCount(1);
  await page.keyboard.press("Escape");
  await expect(host(page).locator(".sheet")).toHaveCount(0);
  // The list is still there behind it: closing the sheet is not closing the
  // review.
  await expect(host(page).locator(".panel .note-row")).toHaveCount(1);

  await open(page);
  await host(page).locator('[data-act="preview-close"]').click();
  await expect(host(page).locator(".sheet")).toHaveCount(0);
});

test("an annotation can be removed from the sheet, and the rest stay up", async ({ demo, seed }) => {
  await seed();
  const page = await demo();
  await write(page, '[data-testid="hero-heading"]', "One");
  await write(page, "#pricing-copy", "Two");

  await open(page);
  await expect(entries(page)).toHaveCount(2);
  await entries(page).nth(0).locator('[data-act="entry-menu"]').click();
  await host(page).locator('.pmenu [data-act="del"]').click();

  await expect(entries(page)).toHaveCount(1);
  await expect(host(page).locator(".sheet .entry h4")).toHaveText(["Two"]);
  await expect(host(page).locator(".panel #hint")).toContainText("Annotation removed.");

  // The last one taken away leaves nothing to read, so the sheet goes.
  await entries(page).nth(0).locator('[data-act="entry-menu"]').click();
  await host(page).locator('.pmenu [data-act="del"]').click();
  await expect(host(page).locator(".preview-all")).toHaveCount(0);
});

test("editing from the sheet opens the composer over the page", async ({ demo, seed }) => {
  await seed();
  const page = await demo();
  await write(page, '[data-testid="hero-heading"]', "Headline is too long");

  await open(page);
  await entries(page).nth(0).locator('[data-act="entry-menu"]').click();
  await host(page).locator('.pmenu [data-act="edit"]').click();

  // The composer is no use behind a screen covering the page, so the sheet
  // stands aside for it.
  await expect(host(page).locator(".preview-all")).toHaveCount(0);
  await expect(host(page).locator(".card.compose #t")).toHaveValue("Headline is too long");
});

test("a repaint behind the sheet leaves what is open over it alone", async ({ demo, seed }) => {
  await seed();
  const page = await demo();
  await write(page, '[data-testid="hero-heading"]', "One");

  await open(page);
  await expect(entries(page)).toHaveCount(1);

  // The panel is in front of the sheet, so an annotation can be opened from it.
  await host(page).locator(".panel .note-row .open").click();
  await expect(host(page).locator(".card.detail")).toHaveCount(1);

  // Anything that redraws the list redraws the sheet with it. That is a
  // repaint, not an opening: it used to close the card standing over it.
  // Typing in the search box is the repaint here, because the markers' eye —
  // which this used to press — now takes the card with it on purpose.
  await host(page).locator(".panel #q").fill("One");
  await expect(entries(page)).toHaveCount(1);
  await expect(host(page).locator(".card.detail")).toHaveCount(1);
});

test("the page's own markers are put away while the sheet is up", async ({ demo, seed }) => {
  await seed();
  const page = await demo();
  await write(page, '[data-testid="hero-heading"]', "One");
  await write(page, "#pricing-copy", "Two");
  await expect(host(page).locator(".marker")).toHaveCount(2);

  // They belong to the page, and the page is not what is on screen.
  await open(page);
  await expect(host(page).locator(".marker")).toHaveCount(0);

  await page.keyboard.press("Escape");
  await expect(host(page).locator(".marker")).toHaveCount(2);
});

test("the picture on the sheet opens full size", async ({ demo, seed }) => {
  await seed();
  const page = await demo();
  await write(page, '[data-testid="hero-heading"]', "One");
  await open(page);
  await expect(host(page).locator(".sheet .entry .shot img")).toHaveCount(1, { timeout: 15_000 });

  await host(page).locator(".sheet .entry .shot").click();
  await expect(host(page).locator(".lightbox")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(host(page).locator(".lightbox")).toHaveCount(0);
  await expect(host(page).locator(".sheet")).toHaveCount(1);
});

test("the numbers on the sheet are the panel's, after a removal too", async ({ demo, seed }) => {
  await seed();
  const page = await demo();
  await write(page, '[data-testid="hero-heading"]', "One");
  await write(page, "#pricing-copy", "Two");
  await write(page, "#hero-copy", "Three");

  await open(page);
  await expect(host(page).locator(".sheet .entry .n")).toHaveText(["1", "2", "3"]);

  // Removing the first moves every number after it in the panel. The sheet
  // said 2 and 3 beside the rows the panel was calling 1 and 2.
  await entries(page).nth(0).locator('[data-act="entry-menu"]').click();
  await host(page).locator('.pmenu [data-act="del"]').click();
  await expect(entries(page)).toHaveCount(2);
  await expect(host(page).locator(".sheet .entry .n")).toHaveText(["1", "2"]);
  await expect(host(page).locator(".panel .note-row .num")).toHaveText(["01", "02"]);
});

test("Escape closes the menu over the sheet before the sheet", async ({ demo, seed }) => {
  await seed();
  const page = await demo();
  await write(page, '[data-testid="hero-heading"]', "One");
  await open(page);

  await entries(page).nth(0).locator('[data-act="entry-menu"]').click();
  await expect(host(page).locator(".pmenu")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(host(page).locator(".pmenu")).toHaveCount(0);
  await expect(host(page).locator(".sheet")).toHaveCount(1);

  // And then the sheet, on the next one.
  await page.keyboard.press("Escape");
  await expect(host(page).locator(".sheet")).toHaveCount(0);
});

test("the sheet keeps its place across a repaint", async ({ demo, seed }) => {
  await seed();
  const page = await demo();
  for (const t of ["#site-title", '[data-testid="hero-heading"]', "#hero-copy", "#pricing-copy", "#deep-copy"])
    await write(page, t, `A note on ${t}`);

  await open(page);
  await expect(entries(page)).toHaveCount(5);
  const list = host(page).locator(".preview-list");
  await list.evaluate((n) => (n.scrollTop = 900));
  expect(await list.evaluate((n) => n.scrollTop)).toBeGreaterThan(400);

  // A picture landing, another tab writing, the markers being hidden: all of
  // them redraw the sheet, and none of them is a reason to start reading it
  // again from the top.
  await host(page).locator('.panel [data-act="marks"]').click();
  await page.waitForTimeout(200);
  expect(await list.evaluate((n) => n.scrollTop)).toBeGreaterThan(400);
});

test("the sheet is of the list as it is, not as it was when it opened", async ({ demo, seed }) => {
  await seed();
  const page = await demo();
  await write(page, '[data-testid="hero-heading"]', "Headline is too long");
  await write(page, "#pricing-copy", "Middle tier is wrong");

  await open(page);
  await expect(entries(page)).toHaveCount(2);

  // The panel stands in front of the sheet and is worked while it is read.
  await host(page).locator(".panel #q").fill("tier");
  await expect(host(page).locator(".panel .note-row")).toHaveCount(1);
  await expect(entries(page)).toHaveCount(1);
  await expect(host(page).locator(".sheet .entry h4")).toHaveText(["Middle tier is wrong"]);

  await host(page).locator(".panel #q").fill("");
  await expect(entries(page)).toHaveCount(2);
});
