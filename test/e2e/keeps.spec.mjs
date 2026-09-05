// What is written stays written: a stray click, an Escape, a Remove and a
// Clear list must all be survivable.

import { test, expect } from "../fixtures.mjs";

const host = (p) => p.locator("#bmq-host");

async function addNote(page, target, title) {
  const rows = host(page).locator(".panel .item");
  const before = await rows.count();
  await page.locator(target).click();
  await host(page).locator(".card #t").fill(title);
  await host(page).locator('.card [data-act="add"]').click();
  await expect(rows).toHaveCount(before + 1);
}

test("a click on the page keeps a written note, and says so", async ({ demo, seed }) => {
  await seed();
  const page = await demo();

  await page.locator('[data-testid="hero-heading"]').click();
  const card = host(page).locator(".card");
  await card.locator("#t").fill("A long note I would hate to lose");
  await card.locator("#d").fill("With a description under it.");

  await page.locator("#pricing-copy").click();
  await expect(card).toHaveCount(1);
  await expect(card.locator("#t")).toHaveValue("A long note I would hate to lose");
  await expect(card.locator("#d")).toHaveValue("With a description under it.");
  await expect(host(page).locator(".toast")).toContainText("Add this note or cancel it first.");

  // An empty one is not work, so it steps aside as it always did.
  await card.locator("#t").fill("");
  await card.locator("#d").fill("");
  await page.locator("#pricing-copy").click();
  await expect(card.locator(".ctx")).toContainText("Paragraph");
});

test("Escape on a written note asks before throwing it away", async ({ demo, seed }) => {
  await seed();
  const page = await demo();
  await page.locator('[data-testid="hero-heading"]').click();
  const card = host(page).locator(".card");
  await card.locator("#t").fill("Worth keeping");

  await card.locator("#t").press("Escape");
  await expect(card.locator(".discard")).toContainText("Discard this note?");
  await expect(card.locator("#t")).toHaveValue("Worth keeping");

  await card.locator('[data-act="stay"]').click();
  await expect(card.locator(".discard")).toHaveCount(0);
  await expect(card).toHaveCount(1);

  // ✕ asks the same question, and Discard means discard.
  await card.locator('.x[data-act="cancel"]').click();
  await expect(card.locator(".discard")).toBeVisible();
  await card.locator('[data-act="drop"]').click();
  await expect(host(page).locator(".card")).toHaveCount(0);
  await expect(host(page).locator(".marker")).toHaveCount(0);
});

test("an empty composer still closes on Escape without a question", async ({ demo, seed }) => {
  await seed();
  const page = await demo();
  await page.locator('[data-testid="hero-heading"]').click();
  await expect(host(page).locator(".card")).toBeVisible();
  await host(page).locator(".card #t").press("Escape");
  await expect(host(page).locator(".card")).toHaveCount(0);
});

test("a label or a priority counts as work too", async ({ demo, seed }) => {
  await seed();
  const page = await demo();
  await page.locator('[data-testid="hero-heading"]').click();
  const card = host(page).locator(".card");
  await card.locator('.chip[data-p="must"]').click();

  await page.locator("#pricing-copy").click();
  await expect(card.locator('.chip[data-p="must"]')).toHaveAttribute("aria-pressed", "true");
});

test("Add to list with no title says what is missing", async ({ demo, seed }) => {
  await seed();
  const page = await demo();
  await page.locator('[data-testid="hero-heading"]').click();
  const card = host(page).locator(".card");

  await card.locator('[data-act="add"]').click();
  await expect(card.locator("#cardErr")).toHaveText("A title is the line the team reads first. Add one.");
  await expect(card).toHaveCount(1);

  await card.locator("#t").fill("Now it has one");
  await card.locator('[data-act="add"]').click();
  await expect(host(page).locator(".panel .item")).toHaveCount(1);
});

test("Remove offers an undo, and the undo puts the note back", async ({ demo, seed, worker }) => {
  await seed();
  const page = await demo();
  await addNote(page, '[data-testid="hero-heading"]', "Headline is too long");
  await addNote(page, "#pricing-copy", "Middle tier is wrong");

  await host(page).locator(".marker").first().click();
  await host(page).locator('.card [data-act="del"]').click();
  await expect(host(page).locator(".panel .item")).toHaveCount(1);
  await expect(host(page).locator(".panel #hint")).toContainText("Note removed.");

  await host(page).locator('.panel #hint [data-act="undo"]').click();
  await expect(host(page).locator(".panel .item")).toHaveCount(2);
  await expect(host(page).locator(".panel .item .t").first()).toHaveText("Headline is too long");

  // And the storage agrees, so a reload does not bring the deletion back.
  const saved = await worker.evaluate(() => chrome.storage.local.get(null).then((all) => all[Object.keys(all).find((k) => k.startsWith("notes:"))]));
  expect(saved).toHaveLength(2);
});

test("Clear list is undoable, and asks nothing", async ({ demo, seed }) => {
  await seed();
  const page = await demo();
  await addNote(page, '[data-testid="hero-heading"]', "One");
  await addNote(page, "#pricing-copy", "Two");

  // No native confirm to accept: if one appeared, this click would hang.
  page.on("dialog", (d) => d.dismiss());
  await host(page).locator('.panel [data-act="clear"]').click();
  await expect(host(page).locator(".panel .item")).toHaveCount(0);
  await expect(host(page).locator(".panel #hint")).toContainText("2 notes removed.");

  await host(page).locator('.panel #hint [data-act="undo"]').click();
  await expect(host(page).locator(".panel .item")).toHaveCount(2);
});
