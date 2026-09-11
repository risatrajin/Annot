// Preview all: every annotation on one screen, side by side from #1, in the
// card it already has. The device wall shows one prototype ten ways; this
// shows one review whole.

import { test, expect } from "../fixtures.mjs";

const host = (p) => p.locator("#annot-host");
const cards = (p) => host(p).locator(".preview-all .card.detail");

async function write(page, target, title) {
  const rows = host(page).locator(".panel .note-row");
  const before = await rows.count();
  await page.locator(target).click();
  await host(page).locator(".card #t").fill(title);
  await host(page).locator('.card [data-act="add"]').click();
  await expect(rows).toHaveCount(before + 1);
}

test("every annotation on one screen, numbered from 1 and side by side", async ({ demo, seed }) => {
  await seed();
  const page = await demo();
  await write(page, '[data-testid="hero-heading"]', "One");
  await write(page, "#pricing-copy", "Two");
  await write(page, "#hero-copy", "Three");

  await host(page).locator('.panel [data-act="preview"]').click();
  await expect(cards(page)).toHaveCount(3);

  // The card that opens over the page, in the order the list is in, keeping
  // the number each note has there.
  await expect(host(page).locator(".preview-all .card.detail .d-meta .n")).toHaveText(["#1", "#2", "#3"]);
  await expect(host(page).locator(".preview-all .card.detail h4")).toHaveText(["One", "Two", "Three"]);

  // Side by side: the same line, further along it.
  const first = await cards(page).nth(0).boundingBox();
  const second = await cards(page).nth(1).boundingBox();
  expect(second.y).toBeCloseTo(first.y, 0);
  expect(second.x).toBeGreaterThan(first.x + first.width - 1);

  // And the picture each was written with, once the capture lands.
  await expect(host(page).locator(".preview-all .card.detail .d-shot img")).toHaveCount(3, { timeout: 15_000 });

  // The card's own ✕ is not offered in here: the header's is what closes this.
  await expect(host(page).locator(".preview-all .card.detail .d-x")).toHaveCount(0);
});

test("the preview is of what the panel is showing", async ({ demo, seed }) => {
  await seed();
  const page = await demo();
  await write(page, '[data-testid="hero-heading"]', "Headline is too long");
  await write(page, "#pricing-copy", "Middle tier is wrong");

  await host(page).locator(".panel #q").fill("tier");
  await expect(host(page).locator(".panel .note-row")).toHaveCount(1);
  await host(page).locator('.panel [data-act="preview"]').click();

  await expect(cards(page)).toHaveCount(1);
  // Numbered by the whole list, so the note keeps the number it has there.
  await expect(host(page).locator(".preview-all .card.detail .d-meta .n")).toHaveText(["#2"]);
  await expect(host(page).locator(".preview-all .wall-top .fine")).toContainText("1 of 2");

  // Nothing showing is nothing to preview.
  await host(page).locator('.preview-all [data-act="preview-close"]').click();
  await host(page).locator(".panel #q").fill("nothing matches this");
  await expect(host(page).locator('.panel [data-act="preview"]')).toBeDisabled();
});

test("Escape closes the preview, and the ✕ does too", async ({ demo, seed }) => {
  await seed();
  const page = await demo();
  await write(page, '[data-testid="hero-heading"]', "One");

  await host(page).locator('.panel [data-act="preview"]').click();
  await expect(host(page).locator(".preview-all")).toHaveCount(1);
  await page.keyboard.press("Escape");
  await expect(host(page).locator(".preview-all")).toHaveCount(0);
  // The list is still there behind it: closing the preview is not closing the
  // review.
  await expect(host(page).locator(".panel .note-row")).toHaveCount(1);

  await host(page).locator('.panel [data-act="preview"]').click();
  await host(page).locator('.preview-all [data-act="preview-close"]').click();
  await expect(host(page).locator(".preview-all")).toHaveCount(0);
});

test("removing one in the preview leaves the rest of them up", async ({ demo, seed }) => {
  await seed();
  const page = await demo();
  await write(page, '[data-testid="hero-heading"]', "One");
  await write(page, "#pricing-copy", "Two");

  await host(page).locator('.panel [data-act="preview"]').click();
  await expect(cards(page)).toHaveCount(2);
  await cards(page).nth(0).locator('[data-act="del"]').click();

  await expect(cards(page)).toHaveCount(1);
  await expect(host(page).locator(".preview-all .card.detail h4")).toHaveText(["Two"]);
  await expect(host(page).locator(".panel #hint")).toContainText("Annotation removed.");

  // The last one taken away leaves nothing to look at, so the screen goes.
  await cards(page).nth(0).locator('[data-act="del"]').click();
  await expect(host(page).locator(".preview-all")).toHaveCount(0);
});

test("editing from the preview opens the composer over the page", async ({ demo, seed }) => {
  await seed();
  const page = await demo();
  await write(page, '[data-testid="hero-heading"]', "Headline is too long");

  await host(page).locator('.panel [data-act="preview"]').click();
  await cards(page).nth(0).locator('[data-act="edit"]').click();

  // The composer is no use behind a screen covering the page, so the preview
  // stands aside for it.
  await expect(host(page).locator(".preview-all")).toHaveCount(0);
  await expect(host(page).locator(".card.compose #t")).toHaveValue("Headline is too long");
});

test("a repaint behind the preview leaves what is open over it alone", async ({ demo, seed }) => {
  await seed();
  const page = await demo();
  await write(page, '[data-testid="hero-heading"]', "One");

  await host(page).locator('.panel [data-act="preview"]').click();
  await expect(cards(page)).toHaveCount(1);

  // The panel is in front of the preview, so a note can be opened from it.
  await host(page).locator(".panel .note-row .open").click();
  await expect(host(page).locator(".card.detail:not(.preview-all .card.detail)")).toHaveCount(1);

  // Anything that redraws the list redraws the preview with it. That is a
  // repaint, not an opening: it used to close the card standing over it.
  await host(page).locator('.panel [data-act="marks"]').click();
  await expect(cards(page)).toHaveCount(1);
  await expect(host(page).locator(".card.detail:not(.preview-all .card.detail)")).toHaveCount(1);
});

test("the page's own markers are put away while the preview is up", async ({ demo, seed }) => {
  await seed();
  const page = await demo();
  await write(page, '[data-testid="hero-heading"]', "One");
  await write(page, "#pricing-copy", "Two");
  await expect(host(page).locator(".marker")).toHaveCount(2);

  // They belong to the page, and the page is not what is on screen: drawn
  // over the preview they land on whichever card happens to be at those
  // pixels, reading as that card's number.
  await host(page).locator('.panel [data-act="preview"]').click();
  await expect(host(page).locator(".marker")).toHaveCount(0);

  await page.keyboard.press("Escape");
  await expect(host(page).locator(".marker")).toHaveCount(2);
});
