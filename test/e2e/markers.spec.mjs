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
  await expect(host(page).locator(".toast").last()).toContainText("Markers hidden. The notes are still here.");
  // The list is untouched, and review is still on: the page is still hovered.
  await expect(host(page).locator(".panel .note-row")).toHaveCount(1);
  await page.locator("#pricing-copy").hover();
  await expect(host(page).locator(".hover")).toBeVisible();

  await host(page).locator('.panel [data-act="marks"]').click();
  await expect(host(page).locator(".marker:not(.active)")).toHaveCount(1);
});
