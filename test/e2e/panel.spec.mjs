// Finding one note in a list of many. A review of a real prototype is thirty
// notes across five screens, and a filter alone does not get to the one being
// looked for.

import { test, expect } from "../fixtures.mjs";

const host = (p) => p.locator("#bmq-host");
const rows = (p) => host(p).locator(".panel .item");
const titles = (p) => host(p).locator(".panel .item .t");

async function write(page, target, title, { priority, label } = {}) {
  const before = await rows(page).count();
  await page.locator(target).click();
  const card = host(page).locator(".card");
  await card.locator("#t").fill(title);
  if (priority) {
    await card.locator('[data-act="priority"]').click();
    await card.locator(`[data-p="${priority}"]`).click();
  }
  if (label !== undefined) {
    await card.locator('[data-act="labels"]').click();
    // Set exactly, rather than pressing: a new note starts on the last one's
    // labels, so what a test wants is the list it names and nothing else.
    for (const row of await card.locator("[data-l]").all()) {
      const want = (await row.getAttribute("data-l")) === label;
      if (((await row.getAttribute("aria-checked")) === "true") !== want) await row.click();
    }
    await card.locator('[data-act="labels"]').click();
  }
  await card.locator('[data-act="add"]').click();
  await expect(rows(page)).toHaveCount(before + 1);
}

test("the list can be searched by anything it shows", async ({ demo, seed }) => {
  await seed();
  const page = await demo();
  await write(page, '[data-testid="hero-heading"]', "Headline is too long", { label: "Copy" });
  await write(page, "#pricing-copy", "Middle tier is wrong", { label: "Bug" });
  await write(page, "#hero-copy", "This paragraph repeats the headline", { label: "Question" });

  const q = host(page).locator(".panel #q");
  await q.fill("headline");
  // What is on the row is what can be typed: the title of one, the
  // description of another.
  await expect(titles(page)).toHaveText(["Headline is too long", "This paragraph repeats the headline"]);

  // A label is on the row too.
  await q.fill("bug");
  await expect(titles(page)).toHaveText(["Middle tier is wrong"]);

  // And what the note was written on: both of these were written on a
  // paragraph, and neither says the word.
  await q.fill("paragraph");
  await expect(titles(page)).toHaveText(["Middle tier is wrong", "This paragraph repeats the headline"]);

  // Two words narrow, they are not looked for as a phrase.
  await q.fill("wrong tier");
  await expect(titles(page)).toHaveText(["Middle tier is wrong"]);

  await q.fill("nothing says this");
  await expect(rows(page)).toHaveCount(0);
  await expect(host(page).locator(".panel .empty")).toContainText("No note says “nothing says this”");
});

test("typing keeps the focus, and Escape gives the whole list back", async ({ demo, seed }) => {
  await seed();
  const page = await demo();
  await write(page, '[data-testid="hero-heading"]', "Headline is too long");
  await write(page, "#pricing-copy", "Middle tier is wrong");

  const q = host(page).locator(".panel #q");
  await q.click();
  // Typed a letter at a time: the panel repaints on each one, and the box has
  // to still be the thing being typed into.
  await page.keyboard.type("middle");
  await expect(q).toHaveValue("middle");
  await expect(q).toBeFocused();
  await expect(rows(page)).toHaveCount(1);

  await page.keyboard.press("Escape");
  await expect(q).toHaveValue("");
  await expect(rows(page)).toHaveCount(2);
  // The panel is still open: Escape answered the search, not the panel.
  await expect(host(page).locator(".panel")).toHaveCount(1);
  await expect(q).toBeFocused();
});

test("a search narrows what a filter already narrowed, and numbers do not move", async ({ demo, seed }) => {
  await seed();
  const page = await demo();
  await write(page, '[data-testid="hero-heading"]', "Headline is too long", { priority: "must" });
  await write(page, "#pricing-copy", "Middle tier is wrong", { priority: "must" });
  await write(page, "#hero-copy", "The intro is too long", { priority: "nice" });

  await host(page).locator('.panel [data-f="must"]').click();
  await expect(rows(page)).toHaveCount(2);

  await host(page).locator(".panel #q").fill("long");
  await expect(titles(page)).toHaveText(["Headline is too long"]);
  // A note keeps the number it has on the page, whatever the list is showing.
  await expect(host(page).locator(".panel .item .num")).toHaveText(["1"]);
  await expect(host(page).locator(".panel .empty")).toHaveCount(0);

  await host(page).locator(".panel #q").fill("intro");
  await expect(host(page).locator(".panel .empty")).toContainText("under that filter");
});

test("the list can be put in an order other than the one it was written in", async ({ demo, seed }) => {
  await seed();
  const page = await demo();
  await write(page, '[data-testid="hero-heading"]', "Nice to have", { priority: "nice" });
  await write(page, "#pricing-copy", "No priority at all");
  await write(page, "#hero-copy", "Must be fixed", { priority: "must" });

  await expect(titles(page)).toHaveText(["Nice to have", "No priority at all", "Must be fixed"]);

  await host(page).locator(".panel #order").selectOption("priority");
  // A note with no priority is unsorted, not the lowest of the three, so it
  // goes after them rather than between them.
  await expect(titles(page)).toHaveText(["Must be fixed", "Nice to have", "No priority at all"]);
  // The numbers travel with the notes.
  await expect(host(page).locator(".panel .item .num")).toHaveText(["3", "1", "2"]);

  await host(page).locator(".panel #order").selectOption("written");
  await expect(titles(page)).toHaveText(["Nice to have", "No priority at all", "Must be fixed"]);
});

test("Open first puts what is still open above what is done", async ({ demo, seed }) => {
  await seed();
  const page = await demo();
  await write(page, '[data-testid="hero-heading"]', "Already handled");
  await write(page, "#pricing-copy", "Still open");

  await host(page).locator('.panel .item [data-tick]').first().click();
  await expect(host(page).locator(".panel .item.done")).toHaveCount(1);

  await host(page).locator(".panel #order").selectOption("open");
  await expect(titles(page)).toHaveText(["Still open", "Already handled"]);
});

test("By screen keeps the screens in the order they were walked through", async ({ demo, seed }) => {
  await seed();
  const page = await demo();
  await write(page, '[data-testid="hero-heading"]', "On the first screen");

  await page.evaluate(() => location.hash = "#/pricing");
  await write(page, "#pricing-copy", "On the second screen");

  await page.evaluate(() => location.hash = "");
  await write(page, "#hero-copy", "Back on the first screen");

  await host(page).locator(".panel #order").selectOption("screen");
  await expect(titles(page)).toHaveText(["On the first screen", "Back on the first screen", "On the second screen"]);
});

test("an order says what it grouped by, above each run of rows", async ({ demo, seed }) => {
  await seed();
  const page = await demo();
  await write(page, '[data-testid="hero-heading"]', "Nice to have", { priority: "nice" });
  await write(page, "#pricing-copy", "Must be fixed", { priority: "must" });
  await write(page, "#hero-copy", "Also must be fixed", { priority: "must" });

  // As written is the order the numbers are in, so there is nothing to say.
  await expect(host(page).locator(".panel .grp")).toHaveCount(0);

  await host(page).locator(".panel #order").selectOption("priority");
  const groups = host(page).locator(".panel .grp");
  await expect(groups).toHaveText(["Must2", "Nice1"]);

  await host(page).locator(".panel #order").selectOption("open");
  await expect(host(page).locator(".panel .grp")).toHaveText(["Open3"]);

  // A search narrows the counts on the headings too — they count what is
  // shown, not what exists.
  await host(page).locator(".panel #order").selectOption("priority");
  await host(page).locator(".panel #q").fill("also");
  await expect(host(page).locator(".panel .grp")).toHaveText(["Must1"]);
});

test("notes can be ticked and handled together", async ({ demo, seed, worker }) => {
  await seed();
  const page = await demo();
  await write(page, '[data-testid="hero-heading"]', "One");
  await write(page, "#pricing-copy", "Two");
  await write(page, "#hero-copy", "Three");

  // Nothing ticked, nothing offered.
  await expect(host(page).locator(".panel .bulk")).toHaveCount(0);

  await host(page).locator('.panel [data-pick]').nth(0).click();
  await host(page).locator('.panel [data-pick]').nth(1).click();
  await expect(host(page).locator(".panel .bulk .n")).toHaveText("2 selected");

  await host(page).locator('.panel #bulkLabel').selectOption("Bug");
  await expect(host(page).locator(".toast").last()).toContainText("2 notes labelled “Bug”");

  await host(page).locator('.panel [data-act="bulk-resolve"]').click();
  await expect(host(page).locator(".panel .item.done")).toHaveCount(2);
  // Every ticked note is resolved now, so the one button says the other thing.
  await expect(host(page).locator('.panel [data-act="bulk-resolve"]')).toHaveText("Reopen");

  const saved = await worker.evaluate(() => chrome.storage.local.get(null).then((all) => all[Object.keys(all).find((k) => k.startsWith("notes:"))]));
  expect(saved.map((n) => n.labels)).toEqual([["Bug"], ["Bug"], []]);
  expect(saved.map((n) => n.resolved)).toEqual([true, true, false]);
  expect(saved[0].resolvedBy).toBe("Test Reviewer");
});

test("removing the ticked ones is one action, and one undo", async ({ demo, seed }) => {
  await seed();
  const page = await demo();
  await write(page, '[data-testid="hero-heading"]', "One");
  await write(page, "#pricing-copy", "Two");
  await write(page, "#hero-copy", "Three");

  await host(page).locator('.panel [data-pick]').nth(0).click();
  await host(page).locator('.panel [data-pick]').nth(2).click();
  await host(page).locator('.panel [data-act="bulk-del"]').click();

  await expect(rows(page)).toHaveCount(1);
  await expect(titles(page)).toHaveText(["Two"]);
  await expect(host(page).locator(".panel #hint")).toContainText("2 notes removed.");
  // The selection went with them: there is nothing ticked to act on.
  await expect(host(page).locator(".panel .bulk")).toHaveCount(0);

  await host(page).locator('.panel #hint [data-act="undo"]').click();
  await expect(titles(page)).toHaveText(["One", "Two", "Three"]);
});

test("a tick survives the repaint it causes, and so does the keyboard's place", async ({ demo, seed }) => {
  await seed();
  const page = await demo();
  await write(page, '[data-testid="hero-heading"]', "One");
  await write(page, "#pricing-copy", "Two");
  await write(page, "#hero-copy", "Three");

  // Writing the notes may have scrolled the page to reach an element, so what
  // matters is that the keys do not move it from wherever it ended up.
  const wasAt = await page.evaluate(() => scrollY);

  // Down from elsewhere in the panel lands on the first row, then walks.
  await host(page).locator('.panel .ph [data-act="close"]').focus();
  await page.keyboard.press("ArrowDown");
  await expect(host(page).locator(".panel .item").nth(0).locator(".open")).toBeFocused();
  await page.keyboard.press("ArrowDown");
  await expect(host(page).locator(".panel .item").nth(1).locator(".open")).toBeFocused();

  // Space ticks the row it is on, and the focus stays there.
  await page.keyboard.press(" ");
  await expect(host(page).locator(".panel .item").nth(1)).toHaveClass(/picked/);
  await expect(host(page).locator(".panel .bulk .n")).toHaveText("1 selected");
  await expect(host(page).locator(".panel .item").nth(1).locator(".open")).toBeFocused();

  // r resolves it, without leaving the list.
  await page.keyboard.press("r");
  await expect(host(page).locator(".panel .item").nth(1)).toHaveClass(/done/);
  await expect(host(page).locator(".panel .item").nth(1).locator(".open")).toBeFocused();

  // Enter still opens, and none of those keys scrolled the page under it.
  expect(await page.evaluate(() => scrollY)).toBe(wasAt);
  await page.keyboard.press("Enter");
  await expect(host(page).locator(".card h4")).toHaveText("Two");
});

test("slash reaches for the search box from the list", async ({ demo, seed }) => {
  await seed();
  const page = await demo();
  await write(page, '[data-testid="hero-heading"]', "One");

  await host(page).locator(".panel .item .open").first().focus();
  await page.keyboard.press("/");
  await expect(host(page).locator(".panel #q")).toBeFocused();
  // And in the box it is a character again, not a shortcut.
  await page.keyboard.type("/one");
  await expect(host(page).locator(".panel #q")).toHaveValue("/one");
});
