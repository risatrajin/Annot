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

test("a note can be edited after it is written", async ({ demo, seed, worker }) => {
  await seed();
  const page = await demo();
  await addNote(page, '[data-testid="hero-heading"]', "Headline is too long");

  await host(page).locator(".marker").first().click();
  await host(page).locator('.card [data-act="edit"]').click();
  const card = host(page).locator(".card");
  await expect(card.locator("h4")).toHaveText("Edit #1");

  await card.locator("#t").fill("Headline is three words too long");
  await card.locator("#d").fill("Cut it to six.");
  await card.locator('.chip[data-p="must"]').click();
  await card.locator('.chip[data-l="Copy"]').click();
  await card.locator('[data-act="save"]').click();

  // Back to the note, with the changes on it.
  await expect(card.locator("h4")).toHaveText("#1 Headline is three words too long");
  await expect(card.locator(".msg")).toHaveText("Cut it to six.");
  await expect(card.locator(".pill.must")).toHaveText("Must");
  await expect(card.locator(".row").first()).toContainText("edited");
  await expect(host(page).locator(".panel .item .t")).toHaveText("Headline is three words too long");

  const saved = await worker.evaluate(() => chrome.storage.local.get(null).then((all) => all[Object.keys(all).find((k) => k.startsWith("notes:"))]));
  expect(saved[0].title).toBe("Headline is three words too long");
  expect(saved[0].desc).toBe("Cut it to six.");
  expect(saved[0].labels).toEqual(["Copy"]);
  expect(saved[0].priority).toBe("must");
  // What records where it was written is left alone.
  expect(saved[0].element).toContain("Heading");
  expect(saved[0].screenshot.startsWith("data:image/jpeg")).toBe(true);
});

test("an edit in progress is not thrown away by a stray click", async ({ demo, seed }) => {
  await seed();
  const page = await demo();
  await addNote(page, '[data-testid="hero-heading"]', "Headline is too long");

  await host(page).locator(".marker").first().click();
  await host(page).locator('.card [data-act="edit"]').click();
  const card = host(page).locator(".card");
  await card.locator("#t").fill("Half an edit");

  await page.locator("#pricing-copy").click();
  await expect(card.locator("#t")).toHaveValue("Half an edit");

  await card.locator('[data-act="cancel"]').first().click();
  await expect(card.locator(".discard")).toContainText("Throw away these changes?");
  await card.locator('[data-act="drop"]').click();

  // Back to the note as it was.
  await expect(host(page).locator(".card h4")).toHaveText("#1 Headline is too long");
});

test("Clear sent takes only the sent ones, and is undoable too", async ({ demo, seed }) => {
  await seed();
  const page = await demo();
  await addNote(page, '[data-testid="hero-heading"]', "Goes to Asana");

  await host(page).locator('.panel [data-act="send"]').click();
  await expect(host(page).locator(".panel .item.sent")).toHaveCount(1, { timeout: 20_000 });
  await addNote(page, "#pricing-copy", "Written after the send");

  await host(page).locator('.panel [data-act="clear-sent"]').click();
  await expect(host(page).locator(".panel .item")).toHaveCount(1);
  await expect(host(page).locator(".panel .item .t")).toHaveText("Written after the send");
  await expect(host(page).locator(".panel #hint")).toContainText("1 sent note removed.");

  await host(page).locator('.panel #hint [data-act="undo"]').click();
  await expect(host(page).locator(".panel .item")).toHaveCount(2);

  // With nothing sent, there is nothing to offer.
  await host(page).locator('.panel [data-act="clear"]').click();
  await expect(host(page).locator(".panel [data-act='clear-sent']")).toHaveCount(0);
});

test("switching to Browse closes the panel rather than stranding it", async ({ demo, seed }) => {
  await seed();
  const page = await demo();
  await addNote(page, '[data-testid="hero-heading"]', "One");
  await expect(host(page).locator(".panel")).toHaveCount(1);

  // The chip that opens the panel is a Feedback control, so a panel left open
  // in Browse could not be reopened once closed.
  await host(page).locator('.bar [data-act="mode"]').click();
  await expect(host(page).locator(".panel")).toHaveCount(0);

  await host(page).locator('.bar [data-act="mode"]').click();
  await host(page).locator('[data-act="panel"]').click();
  await expect(host(page).locator(".panel .item")).toHaveCount(1);
});

test("everything BMQ stored can be removed from this browser", async ({ demo, seed, worker }) => {
  await seed();
  const page = await demo();
  await addNote(page, '[data-testid="hero-heading"]', "One");

  await host(page).locator('.bar [data-act="settings"]').click();
  await host(page).locator('.modal [data-act="forget"]').click();
  await expect(host(page).locator(".modal .discard")).toContainText("Remove every note, setting and connection");

  // Cancel means cancel.
  await host(page).locator('.modal .discard [data-act="stay"]').click();
  await expect(host(page).locator(".modal .discard")).toHaveCount(0);

  await host(page).locator('.modal [data-act="forget"]').click();
  await host(page).locator('.modal .discard [data-act="drop"]').click();
  await expect(host(page).locator(".modal h2")).toHaveText("All gone");

  const left = await worker.evaluate(async () => ({
    local: await chrome.storage.local.get(null),
    sync: await chrome.storage.sync.get(null),
  }));
  expect(Object.keys(left.local)).toEqual([]);
  expect(Object.keys(left.sync)).toEqual([]);

  // And the overlay goes with it.
  await host(page).locator('.modal [data-act="done"]').click();
  await expect(host(page).locator(".bar")).toHaveCount(0);
});
