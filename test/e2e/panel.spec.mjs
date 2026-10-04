// Finding one note in a list of many. A review of a real prototype is thirty
// notes across five screens, and a filter alone does not get to the one being
// looked for.

import { test, expect, sift, siftMenu, storedNotes } from "../fixtures.mjs";

const host = (p) => p.locator("#annot-host");
const rows = (p) => host(p).locator(".panel .note-row");
const titles = (p) => host(p).locator(".panel .note-row .t");

/** Open the sift menu and leave it open. `sift()` opens it and picks one thing. */
const openSift = (p) => host(p).locator('.panel [data-act="sift"]').click();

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
  await expect(host(page).locator(".panel .empty")).toContainText("No annotation says “nothing says this”");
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

  await sift(page, "must");
  await expect(rows(page)).toHaveCount(2);

  await host(page).locator(".panel #q").fill("long");
  await expect(titles(page)).toHaveText(["Headline is too long"]);
  // A note keeps the number it has on the page, whatever the list is showing.
  await expect(host(page).locator(".panel .note-row .num")).toHaveText(["01"]);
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

  await sift(page, "priority");
  // A note with no priority is unsorted, not the lowest of the three, so it
  // goes after them rather than between them.
  await expect(titles(page)).toHaveText(["Must be fixed", "Nice to have", "No priority at all"]);
  // The numbers travel with the notes.
  await expect(host(page).locator(".panel .note-row .num")).toHaveText(["03", "01", "02"]);

  await sift(page, "written");
  await expect(titles(page)).toHaveText(["Nice to have", "No priority at all", "Must be fixed"]);
});

test("the orders on offer are the ones a note can actually be sorted into", async ({ demo, seed }) => {
  await seed();
  const page = await demo();
  await write(page, '[data-testid="hero-heading"]', "One");
  await write(page, "#pricing-copy", "Two");

  // "Open first" is gone with resolving — an order over a state notes no
  // longer have would be an order that never changes anything — and so is
  // "By version", with the build a note was written against.
  expect(await siftMenu(page)).toEqual([
    "Show",
    "All",
    "Not sent 2",
    "Sent 0",
    "Must 0",
    "Should 0",
    "Nice 0",
    "Labels",
    "Bug 0",
    "Design 0",
    "Copy 0",
    "Question 0",
    "Idea 0",
    "Order",
    "As written",
    "By priority",
    "By screen",
  ]);
});

test("the list can be narrowed to a label, and cleared again", async ({ demo, seed }) => {
  await seed();
  const page = await demo();
  await write(page, '[data-testid="hero-heading"]', "A bug", { label: "Bug" });
  await write(page, "#pricing-copy", "A question", { label: "Question" });
  await write(page, "#hero-copy", "Another bug", { label: "Bug" });

  await openSift(page);
  await host(page).locator('.pmenu [data-l="Bug"]').click();
  await expect(titles(page)).toHaveText(["A bug", "Another bug"]);
  // The menu stays up: ticking one label is rarely the whole of what someone
  // came here to do.
  await expect(host(page).locator('.pmenu [data-l="Bug"]')).toHaveAttribute("aria-checked", "true");

  // Two ticked is either of them, not both at once.
  await host(page).locator('.pmenu [data-l="Question"]').click();
  await expect(titles(page)).toHaveText(["A bug", "A question", "Another bug"]);

  // And there is a way back out of it, which is the whole point.
  await host(page).locator('.pmenu [data-act="clear-sift"]').click();
  await expect(host(page).locator(".pmenu")).toHaveCount(0);
  await expect(titles(page)).toHaveText(["A bug", "A question", "Another bug"]);
  await openSift(page);
  await expect(host(page).locator('.pmenu [data-l="Bug"]')).toHaveAttribute("aria-checked", "false");
  await expect(host(page).locator('.pmenu [data-act="clear-sift"]')).toHaveCount(0);
});

test("a label ticks off, and Show and Order say one of them is always on", async ({ demo, seed }) => {
  await seed();
  const page = await demo();
  await write(page, '[data-testid="hero-heading"]', "A bug", { label: "Bug" });
  await write(page, "#pricing-copy", "A question", { label: "Question" });

  await openSift(page);
  const menu = host(page).locator(".pmenu");

  // A label is genuinely one of several, so its box is a box and pressing it
  // a second time takes it off again.
  await menu.locator('[data-l="Bug"]').click();
  await expect(titles(page)).toHaveText(["A bug"]);
  await menu.locator('[data-l="Bug"]').click();
  await expect(titles(page)).toHaveText(["A bug", "A question"]);
  await expect(menu.locator('[data-l="Bug"]')).toHaveAttribute("role", "checkbox");

  // Show and Order are not. Exactly one of each applies, and there is no off
  // to press a second time — going back is "All" and "As written", which are
  // in the list. A square with a tick in it said otherwise, so they are
  // radios: one group each, and a round mark.
  for (const group of ["show", "order"]) {
    const g = menu.locator(".pgroup").nth(group === "show" ? 0 : 1);
    await expect(g).toHaveAttribute("role", "radiogroup");
    await expect(g.locator('.opt[role="radio"]').first()).toBeVisible();
    await expect(g.locator('[aria-checked="true"]')).toHaveCount(1);
    await expect(g.locator(".opt .box.pick").first()).toBeVisible();
    // Round, and marked the way everything else in the overlay is marked:
    // filled ink with a white dot in it. It used to invert — an ink ring
    // around a transparent middle with an ink dot inside, half the disc
    // filled — which read as heavy beside the checkboxes under it.
    const mark = await g.locator('.opt[aria-checked="true"] .box.pick').evaluate((b) => ({
      round: getComputedStyle(b).borderRadius,
      fill: getComputedStyle(b).backgroundColor,
      dot: getComputedStyle(b, "::after").backgroundColor,
      across: Math.round(parseFloat(getComputedStyle(b, "::after").width)),
    }));
    expect(mark.round).toBe("50%");
    expect(mark.fill).toBe("rgb(41, 37, 36)");
    expect(mark.dot).toBe("rgb(255, 255, 255)");
    expect(mark.across).toBe(6);
  }

  // And the way back is a press on the one that means no narrowing at all.
  await menu.locator('[data-o="screen"]').click();
  await openSift(page);
  await expect(host(page).locator('.pmenu [data-o="written"]')).toHaveAttribute("aria-checked", "false");
  await host(page).locator('.pmenu [data-o="written"]').click();
  await openSift(page);
  await expect(host(page).locator('.pmenu [data-o="written"]')).toHaveAttribute("aria-checked", "true");
});

test("Clear takes the search, the filter and the order with it", async ({ demo, seed }) => {
  await seed();
  const page = await demo();
  await write(page, '[data-testid="hero-heading"]', "One", { priority: "must" });
  await write(page, "#pricing-copy", "Two");

  await host(page).locator(".panel #q").fill("one");
  await sift(page, "must");
  await sift(page, "priority");
  await expect(host(page).locator('.panel [data-act="sift"]')).toHaveClass(/on/);

  await openSift(page);
  await host(page).locator('.pmenu [data-act="clear-sift"]').click();
  await expect(host(page).locator(".panel #q")).toHaveValue("");
  await expect(titles(page)).toHaveText(["One", "Two"]);
  await expect(host(page).locator('.panel [data-act="sift"]')).not.toHaveClass(/on/);
});

test("By screen keeps the screens in the order they were walked through", async ({ demo, seed }) => {
  await seed();
  const page = await demo();
  await write(page, '[data-testid="hero-heading"]', "On the first screen");

  await page.evaluate(() => (location.hash = "#/pricing"));
  await write(page, "#pricing-copy", "On the second screen");

  await page.evaluate(() => (location.hash = ""));
  await write(page, "#hero-copy", "Back on the first screen");

  await sift(page, "screen");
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

  await sift(page, "priority");
  const groups = host(page).locator(".panel .grp");
  await expect(groups).toHaveText(["Must2", "Nice1"]);

  // A search narrows the counts on the headings too — they count what is
  // shown, not what exists.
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

  await host(page).locator(".panel [data-pick]").nth(0).click();
  await host(page).locator(".panel [data-pick]").nth(1).click();
  await expect(host(page).locator(".panel .bulk .n")).toHaveText("2 selected");

  await host(page).locator(".panel #bulkLabel").selectOption("Bug");
  await expect(host(page).locator(".toast").last()).toContainText("2 notes labelled “Bug”");

  const saved = await storedNotes(worker);
  expect(saved.map((n) => n.labels)).toEqual([["Bug"], ["Bug"], []]);
});

test("removing the ticked ones is one action, and one undo", async ({ demo, seed }) => {
  await seed();
  const page = await demo();
  await write(page, '[data-testid="hero-heading"]', "One");
  await write(page, "#pricing-copy", "Two");
  await write(page, "#hero-copy", "Three");

  await host(page).locator(".panel [data-pick]").nth(0).click();
  await host(page).locator(".panel [data-pick]").nth(2).click();
  await host(page).locator('.panel [data-act="bulk-del"]').click();

  await expect(rows(page)).toHaveCount(1);
  await expect(titles(page)).toHaveText(["Two"]);
  await expect(host(page).locator(".panel #hint")).toContainText("2 annotations removed.");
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
  await expect(host(page).locator(".panel .note-row").nth(0).locator(".open")).toBeFocused();
  await page.keyboard.press("ArrowDown");
  await expect(host(page).locator(".panel .note-row").nth(1).locator(".open")).toBeFocused();

  // Space ticks the row it is on, and the focus stays there.
  await page.keyboard.press(" ");
  await expect(host(page).locator(".panel .note-row").nth(1)).toHaveClass(/picked/);
  await expect(host(page).locator(".panel .bulk .n")).toHaveText("1 selected");
  await expect(host(page).locator(".panel .note-row").nth(1).locator(".open")).toBeFocused();

  // Enter still opens, and none of those keys scrolled the page under it.
  expect(await page.evaluate(() => scrollY)).toBe(wasAt);
  await page.keyboard.press("Enter");
  await expect(host(page).locator(".card h4")).toHaveText("Two");
});

test("slash reaches for the search box from the list", async ({ demo, seed }) => {
  await seed();
  const page = await demo();
  await write(page, '[data-testid="hero-heading"]', "One");

  await host(page).locator(".panel .note-row .open").first().focus();
  await page.keyboard.press("/");
  await expect(host(page).locator(".panel #q")).toBeFocused();
  // And in the box it is a character again, not a shortcut.
  await page.keyboard.type("/one");
  await expect(host(page).locator(".panel #q")).toHaveValue("/one");
});

test("the selection bar ticks them all, and Escape lets the selection go", async ({ demo, seed }) => {
  await seed();
  const page = await demo();
  await write(page, '[data-testid="hero-heading"]', "One");
  await write(page, "#pricing-copy", "Two");
  await write(page, "#hero-copy", "Three");

  // The tick that takes them all stands with the count it changes, so there
  // is nothing to press until something has been selected.
  const all = host(page).locator('.panel [data-act="pick-all"]');
  await expect(all).toHaveCount(0);

  // One ticked is some of them, not all: the bar says mixed.
  await host(page).locator(".panel [data-pick]").nth(0).click();
  await expect(all).toHaveAttribute("aria-checked", "mixed");

  await all.click();
  await expect(all).toHaveAttribute("aria-checked", "true");
  await expect(host(page).locator(".panel .bulk .n")).toHaveText("3 selected");

  // Pressing it again when they are all ticked is how they are unticked, and
  // the bar goes with the selection.
  await all.click();
  await expect(host(page).locator(".panel .bulk")).toHaveCount(0);

  // Which is also what Escape does, because a bar standing over the footer is
  // what is in the way when there is nothing else open.
  await host(page).locator(".panel [data-pick]").nth(0).click();
  await expect(host(page).locator(".panel .bulk")).toHaveCount(1);
  await page.keyboard.press("Escape");
  await expect(host(page).locator(".panel .bulk")).toHaveCount(0);
  await expect(host(page).locator(".panel .note-row")).toHaveCount(3);

  // And ticking them all is how a list is emptied now.
  await host(page).locator(".panel [data-pick]").nth(0).click();
  await all.click();
  await host(page).locator('.panel [data-act="bulk-del"]').click();
  await expect(host(page).locator(".panel .note-row")).toHaveCount(0);
  await expect(host(page).locator(".panel #hint")).toContainText("3 annotations removed.");
});

test("the tick reads what is showing, not what is filtered away", async ({ demo, seed }) => {
  await seed();
  const page = await demo();
  await write(page, '[data-testid="hero-heading"]', "Headline is too long");
  await write(page, "#pricing-copy", "Middle tier is wrong");

  await host(page).locator(".panel #q").fill("tier");
  await expect(rows(page)).toHaveCount(1);
  await host(page).locator(".panel [data-pick]").nth(0).click();
  await expect(host(page).locator(".panel .bulk .n")).toHaveText("1 selected");
  // One of one showing is all of them.
  await expect(host(page).locator('.panel [data-act="pick-all"]')).toHaveAttribute("aria-checked", "true");

  await host(page).locator(".panel #q").fill("");
  await expect(rows(page)).toHaveCount(2);
  await expect(host(page).locator(".panel .bulk .n")).toHaveText("1 selected");
  await expect(host(page).locator('.panel [data-act="pick-all"]')).toHaveAttribute("aria-checked", "mixed");

  // And it takes the ones that are showing now.
  await host(page).locator('.panel [data-act="pick-all"]').click();
  await expect(host(page).locator(".panel .bulk .n")).toHaveText("2 selected");
});

test("a new mount is a clean list, not the last one's search", async ({ demo, seed, worker }) => {
  await seed();
  const page = await demo();
  await write(page, '[data-testid="hero-heading"]', "One");
  await host(page).locator(".panel #q").fill("nothing matches this");
  await expect(rows(page)).toHaveCount(0);
  await sift(page, "must");
  await expect(host(page).locator('.panel [data-act="sift"]')).toHaveClass(/on/);

  // Review off for the site and on again. A filter, a search, an order and a
  // set of labels are what the reviewer was doing in the mount that ended:
  // this used to come back to an empty list and a search box nobody had typed
  // in this time.
  await host(page).locator('.bar [data-act="off"]').click();
  await expect(host(page).locator(".bar")).toHaveCount(0);
  await worker.evaluate(() =>
    chrome.tabs.query({ active: true, currentWindow: true }).then(([t]) => chrome.action.onClicked.dispatch(t)),
  );
  await host(page).locator(".bar").waitFor({ timeout: 10_000 });

  await expect(rows(page)).toHaveCount(1);
  await expect(host(page).locator(".panel #q")).toHaveValue("");
  await expect(host(page).locator('.panel [data-act="sift"]')).not.toHaveClass(/on/);
});

// A toast is centred in the page, and shifted clear of the panel when the
// panel pushed the page aside. Below `PUSH_MIN` the panel stands *over* the
// page instead — there is no sliver beside it to centre anything in — and
// shifting into one that is not there put the toast half off the window.
test("a toast stays inside the window at any width", async ({ demo, seed }) => {
  await seed();
  const page = await demo();
  await page.locator('[data-testid="hero-heading"]').click();
  await host(page).locator(".card #t").fill("A note to toast about");
  await host(page).locator('.card [data-act="add"]').click();
  await expect(host(page).locator(".panel .note-row")).toHaveCount(1);
  await page.waitForTimeout(3000); // the one that came with it

  const box = () =>
    page.evaluate(() => {
      const t = document.getElementById("annot-host").shadowRoot.querySelector(".toast");
      if (!t) return null;
      const r = t.getBoundingClientRect();
      return { x: r.x, right: r.right, shifted: t.classList.contains("shifted"), vw: innerWidth };
    });

  for (const width of [1280, 900, 620, 420]) {
    await page.setViewportSize({ width, height: 800 });
    await page.waitForTimeout(400);
    // The markers' eye says what it did, which is a toast at this width.
    await host(page).locator('.panel [data-act="marks"]').click();
    await page.waitForTimeout(300);
    const t = await box();
    expect(t, `a toast at ${width}`).toBeTruthy();
    expect(t.x, `left edge at ${width}`).toBeGreaterThanOrEqual(0);
    expect(t.right, `right edge at ${width}`).toBeLessThanOrEqual(t.vw);
    // And it only steps aside for a panel the page was actually pushed by.
    if (width <= 620) expect(t.shifted, `shifted at ${width}`).toBe(false);
    await host(page).locator('.panel [data-act="marks"]').click();
    await page.waitForTimeout(2800);
  }
});
