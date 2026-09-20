// Markers on the page: what happens when several land on the same thing, and
// how to read the page underneath them without leaving Feedback.

import { test, expect } from "../fixtures.mjs";

const host = (p) => p.locator("#annot-host");

async function writeAt(page, target, position, title) {
  const rows = host(page).locator(".panel .note-row");
  const before = await rows.count();
  await page.locator(target).click({ position });
  await host(page).locator(".card #t").fill(title);
  await host(page).locator('.card [data-act="add"]').click();
  await expect(rows).toHaveCount(before + 1);
}

const write = (page, target, title) => writeAt(page, target, undefined, title);

test("notes on the same thing are gathered into one marker", async ({ demo, seed }) => {
  await seed();
  const page = await demo();
  await writeAt(page, '[data-testid="hero-cta"]', { x: 20, y: 10 }, "Too quiet");
  // The first marker is sitting on the button now, so the second note is
  // written with the markers out of the way — a few pixels from the first.
  await host(page).locator('.panel [data-act="marks"]').click();
  await writeAt(page, '[data-testid="hero-cta"]', { x: 31, y: 17 }, "And the label is wrong");
  await host(page).locator('.panel [data-act="marks"]').click();
  await write(page, "#pricing-copy", "Somewhere else entirely");

  // Two of the three are on the same button, so there are two markers.
  await expect(host(page).locator(".marker:not(.active)")).toHaveCount(2);
  const many = host(page).locator(".marker.many");
  await expect(many).toHaveCount(1);
  // It counts them rather than borrowing one of their numbers.
  await expect(many).toHaveText("2");
  await expect(many).toHaveAttribute("title", /2 annotations here: #1 Too quiet · #2 And the label is wrong/);

  await many.click();
  const pile = host(page).locator(".card.pile");
  await expect(pile.locator("h4")).toHaveText("2 notes here");
  await expect(pile.locator(".pile-row .t")).toHaveText(["Too quiet", "And the label is wrong"]);

  await pile.locator(".pile-row").nth(1).click();
  await expect(host(page).locator(".card h4")).toHaveText("And the label is wrong");
});

test("the markers can be put away without leaving Feedback", async ({ demo, seed }) => {
  await seed();
  const page = await demo();
  await write(page, '[data-testid="hero-heading"]', "Headline is too long");
  await expect(host(page).locator(".marker:not(.active)")).toHaveCount(1);

  await host(page).locator('.panel [data-act="marks"]').click();
  await expect(host(page).locator(".marker:not(.active)")).toHaveCount(0);
  await expect(host(page).locator(".toast").last()).toContainText("Markers out of the way. The notes are still here.");
  // The list is untouched, and review is still on: the page is still hovered.
  await expect(host(page).locator(".panel .note-row")).toHaveCount(1);
  await page.locator("#pricing-copy").hover();
  await expect(host(page).locator(".hover")).toBeVisible();

  await host(page).locator('.panel [data-act="marks"]').click();
  await expect(host(page).locator(".marker:not(.active)")).toHaveCount(1);
});

test("putting the markers away takes the card standing over the page with them", async ({ demo, seed }) => {
  await seed();
  const page = await demo();
  await write(page, '[data-testid="hero-heading"]', "Headline is too long");

  // A note's own card is the largest thing Annot leaves over the page, and
  // its marker is the one that was pressed to open it.
  await host(page).locator(".marker").first().click();
  await expect(host(page).locator(".card.detail")).toHaveCount(1);
  await host(page).locator('.panel [data-act="marks"]').click();
  await expect(host(page).locator(".card")).toHaveCount(0);
  await expect(host(page).locator(".marker")).toHaveCount(0);
  await host(page).locator('.panel [data-act="marks"]').click();

  // An empty composer goes the same way, and so does the anchor under it —
  // that anchor is not one of the notes, which is why it used to be left
  // standing on a page with nothing else of Annot's on it.
  await page.locator("#pricing-copy").click();
  await expect(host(page).locator(".card.compose")).toHaveCount(1);
  await expect(host(page).locator(".marker.active")).toHaveCount(1);
  await host(page).locator('.panel [data-act="marks"]').click();
  await expect(host(page).locator(".card")).toHaveCount(0);
  await expect(host(page).locator(".marker")).toHaveCount(0);
  await host(page).locator('.panel [data-act="marks"]').click();

  // A written one is not thrown away to clear the page: it asks, the way
  // Escape does, and nothing is hidden until that has been answered.
  await page.locator("#hero-copy").click();
  await host(page).locator(".card.compose #t").fill("Half a thought");
  await host(page).locator('.panel [data-act="marks"]').click();
  await expect(host(page).locator(".card.compose")).toHaveCount(1);
  await expect(host(page).locator(".card .discard")).toHaveCount(1);
  await expect(host(page).locator(".marker:not(.active)")).toHaveCount(1);
});
