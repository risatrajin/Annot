// Where a note is anchored when the element it was written on cannot be found
// by its selector any more. Within one page Annot still holds the element it was
// clicked on, so this is about the reviewer coming back: a reload, another
// tab, the next build of the prototype.

import { test, expect, storedNotes } from "../fixtures.mjs";

const host = (p) => p.locator("#annot-host");

/** A note as storage holds it, with no live element behind it. */
const note = (fake, over) => ({
  id: "n-1",
  title: "Middle tier is wrong",
  desc: "",
  labels: [],
  priority: null,
  resolved: false,
  resolvedBy: null,
  resolvedAt: null,
  element: "Paragraph",
  selector: "#gone-in-the-rebuild",
  tag: "p",
  anchorText: "Three tiers, one of which is wrong.",
  rel_x: 0.5,
  rel_y: 0.5,
  abs_x: 40,
  abs_y: 40,
  screenshot: null,
  meta: { browser: "Chrome/1", viewport: "800x600" },
  page_url: `${fake.url}/demo/index.html`,
  page_title: "Acme",
  author_name: "Test Reviewer",
  created: Date.now(),
  sent: null,
  ...over,
});

test("when the selector misses, the note is found by what the element said", async ({ demo, seed, fake }) => {
  await seed({ local: { [`notes:${fake.url}`]: [note(fake)] } });
  const page = await demo();

  // The selector finds nothing. One paragraph on the page says what this note
  // was written on, so that is where the marker goes — not at 40,40.
  const marker = host(page).locator(".marker").first();
  await expect(marker).toHaveClass(/approx/);
  await expect(marker).toHaveAttribute("title", /found by its wording/);

  const [at, want] = await Promise.all([marker.boundingBox(), page.locator("#pricing-copy").boundingBox()]);
  expect(at.y).toBeGreaterThan(want.y - 40);
  expect(at.y).toBeLessThan(want.y + want.height + 40);

  await marker.click();
  await expect(host(page).locator(".card .fine").first()).toContainText("Found by its wording");
});

test("two elements saying the same thing is not a way to tell them apart", async ({ demo, seed, fake }) => {
  await seed({ local: { [`notes:${fake.url}`]: [note(fake)] } });
  const page = await demo();
  await expect(host(page).locator(".marker").first()).toHaveAttribute("title", /found by its wording/);

  // A second paragraph now says the same thing. Rather than guess between
  // them, it says the element is gone.
  await page.evaluate(() => {
    const twin = document.createElement("p");
    twin.textContent = "Three tiers, one of which is wrong.";
    document.querySelector("#closing").appendChild(twin);
  });
  await page.evaluate(() => window.dispatchEvent(new Event("resize")));

  const marker = host(page).locator(".marker").first();
  await expect(marker).toHaveClass(/approx/);
  await expect(marker).toHaveAttribute("title", /not on the screen any more/);
});

// Pointing is offered where there is something on this screen that might be the
// right thing: the selector no longer matches, but an element says what this
// one said, so the marker is on a guess worth correcting. Where nothing at all
// was found there is nothing here to point at, and the card says so and offers
// the two things that are left instead.
test("a note found by its wording can be pointed at the right element", async ({ demo, seed, fake, worker }) => {
  await seed({ local: { [`notes:${fake.url}`]: [note(fake)] } });
  const page = await demo();
  const marker = host(page).locator(".marker").first();
  await expect(marker).toHaveClass(/approx/);

  await marker.click();
  await host(page).locator('.card [data-act="repoint"]').click();
  // The card steps out of the way, and the page says what it is waiting for.
  await expect(host(page).locator(".card")).toHaveCount(0);
  await expect(host(page).locator(".toast")).toContainText("Click the thing note #1 is about");

  // The last thing on the page, which is where the sticky toast sits: a toast
  // is to read, not to press, so it must not be in the way of the click it is
  // asking for.
  await page.locator("#closing-copy").click();

  // Back on the note, no longer guessing, and pointing at what was clicked.
  await expect(host(page).locator(".card h4")).toHaveText("Middle tier is wrong");
  await expect(host(page).locator(".card .fine").first()).not.toContainText("Approximate");
  await expect(host(page).locator(".marker").first()).not.toHaveClass(/approx/);

  const saved = await storedNotes(worker);
  expect(saved[0].selector).toBe("#closing-copy");
  expect(saved[0].anchorText).toContain("last thing on the page");
  // What the note says is a record of the moment, and moving its anchor does
  // not touch it.
  expect(saved[0].title).toBe("Middle tier is wrong");
});

test("pointing again can be called off, and the note is left alone", async ({ demo, seed, fake, worker }) => {
  await seed({ local: { [`notes:${fake.url}`]: [note(fake)] } });
  const page = await demo();

  await host(page).locator(".marker").first().click();
  await host(page).locator('.card [data-act="repoint"]').click();
  await expect(host(page).locator(".toast")).toContainText("Escape to stop");

  await page.keyboard.press("Escape");
  await expect(host(page).locator(".toast").last()).toContainText("Left it exactly where it was");

  // And the next click on the page is a new note again, not an answer to a
  // question nobody is asking any more.
  await page.locator("#closing-copy").click();
  await expect(host(page).locator(".card #t")).toBeVisible();
  await host(page).locator('.card [data-act="cancel"]').first().click();

  const saved = await storedNotes(worker);
  expect(saved).toHaveLength(1);
  expect(saved[0].selector).toBe("#gone-in-the-rebuild");
  expect(saved[0].edited).toBeUndefined();
});
