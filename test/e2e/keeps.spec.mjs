// What is written stays written: a stray click, an Escape, a Remove and an
// emptied list must all be survivable.

import { test, expect, openSettings, storedNotes } from "../fixtures.mjs";

const host = (p) => p.locator("#annot-host");

/** The list, emptied the only way there is now: tick them all, then Remove. */
async function emptyList(page) {
  const picks = host(page).locator(".panel [data-pick]");
  const n = await picks.count();
  for (let i = 0; i < n; i++) await picks.nth(i).click();
  await host(page).locator('.panel [data-act="bulk-del"]').click();
  await expect(host(page).locator(".panel .note-row")).toHaveCount(0);
}

async function addNote(page, target, title) {
  const rows = host(page).locator(".panel .note-row");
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
  await card.locator("#t").fill("A long note I would hate to lose\nWith a description under it.");

  await page.locator("#pricing-copy").click();
  await expect(card).toHaveCount(1);
  await expect(card.locator("#t")).toHaveValue("A long note I would hate to lose\nWith a description under it.");
  await expect(host(page).locator(".toast")).toContainText("Finish this note first, or cancel it.");

  // An empty one is not work, so it steps aside as it always did.
  await card.locator("#t").fill("");
  await page.locator("#pricing-copy").click();
  // An empty composer steps aside, and the new one is on what was clicked.
  await expect(card.locator(".note-grip")).toHaveAttribute("title", /Paragraph/);
});

test("Escape on a written note asks before throwing it away", async ({ demo, seed }) => {
  await seed();
  const page = await demo();
  await page.locator('[data-testid="hero-heading"]').click();
  const card = host(page).locator(".card");
  await card.locator("#t").fill("Worth keeping");

  await card.locator("#t").press("Escape");
  await expect(card.locator(".discard")).toContainText("Throw this one away?");
  await expect(card.locator("#t")).toHaveValue("Worth keeping");

  await card.locator('[data-act="stay"]').click();
  await expect(card.locator(".discard")).toHaveCount(0);
  await expect(card).toHaveCount(1);

  // ✕ asks the same question, and Discard means discard.
  await card.locator(".note-x").click();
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
  await card.locator('[data-act="priority"]').click();
  await card.locator('.note-menu [data-p="must"]').click();

  await page.locator("#pricing-copy").click();
  await expect(card.locator("#noteTags")).toHaveText("Must");
});

test("Add to list with no title says what is missing", async ({ demo, seed }) => {
  await seed();
  const page = await demo();
  await page.locator('[data-testid="hero-heading"]').click();
  const card = host(page).locator(".card");

  await card.locator('[data-act="add"]').click();
  await expect(card.locator("#cardErr")).toHaveText("Say what should change, and this is an annotation.");
  await expect(card).toHaveCount(1);

  await card.locator("#t").fill("Now it has one");
  await card.locator('[data-act="add"]').click();
  await expect(host(page).locator(".panel .note-row")).toHaveCount(1);
});

test("Remove offers an undo, and the undo puts the note back", async ({ demo, seed, worker }) => {
  await seed();
  const page = await demo();
  await addNote(page, '[data-testid="hero-heading"]', "Headline is too long");
  await addNote(page, "#pricing-copy", "Middle tier is wrong");

  await host(page).locator(".marker").first().click();
  await host(page).locator('.card [data-act="del"]').click();
  await expect(host(page).locator(".panel .note-row")).toHaveCount(1);
  await expect(host(page).locator(".panel #hint")).toContainText("Gone.");
  await host(page).locator('.panel #hint [data-act="undo"]').click();
  await expect(host(page).locator(".panel .note-row")).toHaveCount(2);
  await expect(host(page).locator(".panel .note-row .t").first()).toHaveText("Headline is too long");

  // And the storage agrees, so a reload does not bring the deletion back.
  const saved = await storedNotes(worker);
  expect(saved).toHaveLength(2);
});

test("emptying the list is undoable, and asks nothing", async ({ demo, seed }) => {
  await seed();
  const page = await demo();
  await addNote(page, '[data-testid="hero-heading"]', "One");
  await addNote(page, "#pricing-copy", "Two");

  // No native confirm to accept: if one appeared, this click would hang.
  page.on("dialog", (d) => d.dismiss());
  await emptyList(page);
  await expect(host(page).locator(".panel #hint")).toContainText("2 annotations removed.");

  await host(page).locator('.panel #hint [data-act="undo"]').click();
  await expect(host(page).locator(".panel .note-row")).toHaveCount(2);
});

test("the pictures are stored beside the list, not in it", async ({ demo, seed, worker }) => {
  await seed();
  const page = await demo();
  await addNote(page, '[data-testid="hero-heading"]', "One");
  await addNote(page, "#pricing-copy", "Two");

  // `notes:<origin>` is re-read and rewritten whole for every change there
  // is — a label ticked, a priority picked, a note marked sent. With the
  // screenshots in it that is tens of megabytes to change one word, and a
  // hundred times over during a send.
  const split = await worker.evaluate(async () => {
    const all = await chrome.storage.local.get(null);
    const key = Object.keys(all).find((k) => k.startsWith("notes:"));
    const list = all[key];
    return {
      inTheList: JSON.stringify(list).length,
      hasPictures: list.some((n) => n.screenshot || n.after || n.ref),
      shots: list.map((n) => (all[`shot:${n.id}`]?.screenshot || "").slice(0, 15)),
    };
  });
  expect(split.hasPictures).toBe(false);
  expect(split.shots).toEqual(["data:image/jpeg", "data:image/jpeg"]);
  // Two annotations of text, not two screenshots.
  expect(split.inTheList).toBeLessThan(4000);

  // And the overlay still holds whole notes: what it shows and what it sends
  // are unchanged.
  const saved = await storedNotes(worker);
  expect(saved[0].screenshot.startsWith("data:image/jpeg")).toBe(true);
  await expect(host(page).locator(".panel .note-row")).toHaveCount(2);

  // A note that goes takes its picture with it rather than leaving it behind.
  await host(page).locator(".panel .note-row .open").first().click();
  await host(page)
    .locator(String.raw`.card [data-act="del"]`)
    .click();
  await expect(host(page).locator(".panel .note-row")).toHaveCount(1);
  const left = await worker.evaluate(async () => {
    const all = await chrome.storage.local.get(null);
    return Object.keys(all).filter((k) => k.startsWith("shot:")).length;
  });
  expect(left).toBe(1);
});

test("a note written by an older build keeps its picture", async ({ demo, seed, worker, fake }) => {
  // Everything anyone has already written carries its pictures inside the
  // list. They are taken out once, on the first read, and nothing is lost.
  const shot = `data:image/jpeg;base64,${"A".repeat(64)}`;
  await seed({
    local: {
      [`notes:${fake.url}`]: [
        {
          id: "old-1",
          title: "From before the split",
          desc: "",
          labels: [],
          priority: null,
          element: "Heading",
          selector: "h1",
          rel_x: 0.5,
          rel_y: 0.5,
          abs_x: 10,
          abs_y: 10,
          screenshot: shot,
          meta: { browser: "Chrome/1", viewport: "800x600" },
          page_url: `${fake.url}/demo/index.html`,
          page_title: "Acme",
          author_name: "Rajin",
          created: Date.now(),
          sent: null,
        },
      ],
    },
  });
  const page = await demo();
  await expect(host(page).locator(".panel .note-row .t")).toHaveText("From before the split");

  const moved = await worker.evaluate(async () => {
    const all = await chrome.storage.local.get(null);
    const key = Object.keys(all).find((k) => k.startsWith("notes:"));
    return { inList: !!all[key][0].screenshot, beside: all["shot:old-1"]?.screenshot || null };
  });
  expect(moved.inList).toBe(false);
  expect(moved.beside).toBe(shot);
  // And the overlay is still holding the whole note.
  expect((await storedNotes(worker))[0].screenshot).toBe(shot);
});

test("a note can be edited after it is written", async ({ demo, seed, worker }) => {
  await seed();
  const page = await demo();
  await addNote(page, '[data-testid="hero-heading"]', "Headline is too long");

  await host(page).locator(".marker").first().click();
  await host(page).locator('.card [data-act="edit"]').click();
  const card = host(page).locator(".card");
  // Editing is writing again: the same card, in the same one field, with what
  // was written already in it.
  await expect(card).toHaveClass(/compose/);
  await expect(card.locator("#t")).toHaveValue("Headline is too long");

  await card.locator("#t").fill("Headline is three words too long\nCut it to six.");
  await card.locator('[data-act="priority"]').click();
  await card.locator('.note-menu [data-p="must"]').click();
  await card.locator('[data-act="labels"]').click();
  await card.locator('.note-menu [data-l="Copy"]').click();
  await card.locator('[data-act="save"]').click();

  // Back to the note, with the changes on it.
  await expect(card.locator("h4")).toHaveText("Headline is three words too long");
  await expect(card.locator(".d-meta .n")).toHaveText("#1");
  await expect(card.locator(".d-desc")).toHaveText("Cut it to six.");
  await expect(card.locator(".d-meta .tag.must")).toHaveText("# Must");
  await expect(card.locator(".d-who")).toContainText("edited");
  await expect(host(page).locator(".panel .note-row .t")).toHaveText("Headline is three words too long");

  const saved = await storedNotes(worker);
  expect(saved[0].title).toBe("Headline is three words too long");
  expect(saved[0].desc).toBe("Cut it to six.");
  expect(saved[0].labels).toEqual(["Copy"]);
  expect(saved[0].priority).toBe("must");
  // What records where it was written is left alone.
  expect(saved[0].element).toContain("Heading");
  expect(saved[0].screenshot.startsWith("data:image/jpeg")).toBe(true);
});

test("an editor that has been changed by no one closes without a question", async ({ demo, seed }) => {
  await seed();
  const page = await demo();
  await addNote(page, '[data-testid="hero-heading"]', "Headline is too long");

  await host(page).locator(".marker").first().click();
  await host(page).locator('.card [data-act="edit"]').click();
  const card = host(page).locator(".card");
  await expect(card.locator("#t")).toHaveValue("Headline is too long");

  // Nothing was touched, so there is nothing to throw away.
  await card.locator('[data-act="cancel"]').first().click();
  await expect(card.locator(".discard")).toHaveCount(0);
  await expect(card.locator("h4")).toHaveText("Headline is too long");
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
  await expect(card.locator(".discard")).toContainText("Drop these changes?");
  await card.locator('[data-act="drop"]').click();

  // Back to the note as it was.
  await expect(host(page).locator(".card h4")).toHaveText("Headline is too long");
});

test("Browse hands the page back whole, and Annotate brings the list again", async ({ demo, seed }) => {
  await seed();
  const page = await demo();
  await addNote(page, '[data-testid="hero-heading"]', "One");
  await expect(host(page).locator(".panel")).toHaveCount(1);

  // The mode carries the list. Browse is the page on its own: nothing of
  // Annot's over it, and nothing of Annot's beside it either.
  await host(page).locator('.bar [data-act="mode"]').click();
  await expect(host(page).locator('.bar [data-act="mode"]')).toHaveAttribute("aria-checked", "false");
  await expect(host(page).locator(".panel")).toHaveCount(0);
  await expect
    .poll(() => page.evaluate(() => document.documentElement.style.marginRight || ""), { timeout: 3000 })
    .toBe("");

  // Nothing written is lost by switching: the list comes back with the mode.
  await host(page).locator('.bar [data-act="mode"]').click();
  await expect(host(page).locator(".panel .note-row")).toHaveCount(1);

  // Closed by hand while annotating, Feedback is what brings it back.
  await host(page).locator('.panel [data-act="close"]').click();
  await expect(host(page).locator(".panel")).toHaveCount(0);
  await host(page).locator('.bar [data-act="feedback"]').click();
  await expect(host(page).locator(".panel .note-row")).toHaveCount(1);
});

test("everything Annot stored can be removed from this browser", async ({ demo, seed, worker }) => {
  await seed();
  const page = await demo();
  await addNote(page, '[data-testid="hero-heading"]', "One");

  await openSettings(page, "forget");
  await host(page).locator('.modal [data-act="forget"]').click();
  await expect(host(page).locator(".modal .discard")).toContainText("Wipe every note, setting and connection");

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

test("the grip moves the card, and what is written comes with it", async ({ demo, seed }) => {
  await seed();
  const page = await demo();
  await page.locator('[data-testid="hero-heading"]').click();
  const card = host(page).locator(".card");
  await card.locator("#t").fill("Written before it was moved");

  const where = () => card.evaluate((c) => ({ left: parseFloat(c.style.left), top: parseFloat(c.style.top) }));
  const grip = card.locator(".note-grip");
  // The handle is three pixels tall, so where the press lands and where the
  // drag is measured from have to be the same box: hovering and then reading
  // the box again is two reads, and under load the card is still arriving
  // between them — which pressed next to the grip and moved nothing at all.
  await grip.hover();
  const start = await grip.boundingBox();
  const before = await where();

  await page.mouse.move(start.x + start.width / 2, start.y + start.height / 2);
  await page.mouse.down();
  await page.mouse.move(start.x + start.width / 2 + 140, start.y + start.height / 2 + 60, { steps: 8 });
  await page.mouse.up();

  const after = await where();
  expect(Math.round(after.left - before.left)).toBeGreaterThan(100);
  expect(Math.round(after.top - before.top)).toBeGreaterThan(40);
  // A card that moved is still the card that was being written in.
  await expect(card.locator("#t")).toHaveValue("Written before it was moved");
  await card.locator('[data-act="add"]').click();
  await expect(host(page).locator(".panel .note-row .t")).toHaveText("Written before it was moved");
});

test("the card cannot be dragged off the screen", async ({ demo, seed }) => {
  await seed();
  const page = await demo();
  await page.locator("#pricing-copy").click();
  const card = host(page).locator(".card");
  const grip = card.locator(".note-grip");
  await grip.hover();
  // Where the grip is *now*, and the pointer put there before it is pressed:
  // the card grows as it arrives, so a box read a frame earlier is a box the
  // grip has already left, and the press lands on the page instead.
  const start = await grip.boundingBox();
  await page.mouse.move(start.x + start.width / 2, start.y + start.height / 2);

  await page.mouse.down();
  await page.mouse.move(start.x - 4000, start.y - 4000, { steps: 6 });
  await page.mouse.up();

  const box = await card.boundingBox();
  expect(box.x).toBeGreaterThanOrEqual(6);
  expect(box.y).toBeGreaterThanOrEqual(6);
});
