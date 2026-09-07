// Review lifecycle: resolving a note, how badly it is wanted, and what both
// of those do to the panel and to the report.

import { test, expect } from "../fixtures.mjs";

const host = (p) => p.locator("#bmq-host");

async function addNote(page, { target, title, priority }) {
  const rows = host(page).locator(".panel .item");
  const before = await rows.count();
  await page.locator(target).click();
  const card = host(page).locator(".card");
  await expect(card).toBeVisible();
  await card.locator("#t").fill(title);
  if (priority) {
    await card.locator('[data-act="priority"]').click();
    await card.locator(`.note-menu [data-p="${priority}"]`).click();
  }
  await card.locator('[data-act="add"]').click();
  // The composer hides itself while the screenshot is taken, so the note is
  // only really in the list once the panel has grown.
  await expect(rows).toHaveCount(before + 1);
}

/** Waits for any smooth scroll to come to rest. */
async function settle(page) {
  await expect.poll(async () => {
    const a = await page.evaluate(() => scrollY);
    await page.waitForTimeout(120);
    return (await page.evaluate(() => scrollY)) === a;
  }).toBe(true);
}

async function openReport(page) {
  const [report] = await Promise.all([
    page.context().waitForEvent("page"),
    host(page).locator('.panel [data-act="report"]').click(),
  ]);
  await report.waitForLoadState();
  return report;
}

test("a note is resolved from the panel, and stays resolved", async ({ demo, seed, worker }) => {
  await seed();
  const page = await demo();

  await addNote(page, { target: '[data-testid="hero-heading"]', title: "Headline is too long" });
  await addNote(page, { target: "#pricing-copy", title: "Middle tier is wrong" });

  const rows = host(page).locator(".panel .item");
  await expect(rows).toHaveCount(2);
  await rows.first().locator(".tick").click();

  await expect(rows.first()).toHaveClass(/done/);
  await expect(rows.first().locator(".tick")).toHaveAttribute("aria-pressed", "true");
  await expect(host(page).locator(".panel .sub")).toContainText("1 of 2 resolved");

  // Who and when, kept with the note itself.
  const saved = await worker.evaluate(() => chrome.storage.local.get(null).then((all) => all[Object.keys(all).find((k) => k.startsWith("notes:"))]));
  expect(saved[0].resolved).toBe(true);
  expect(saved[0].resolvedBy).toBe("Test Reviewer");
  expect(typeof saved[0].resolvedAt).toBe("number");
  expect(saved[1].resolved).toBe(false);

  // It survives a reload, and the check is not a one-way door.
  await page.reload();
  await host(page).locator('[data-act="panel"]').click();
  const back = host(page).locator(".panel .item").first();
  await expect(back.locator(".tick")).toHaveAttribute("aria-pressed", "true");
  await back.locator(".tick").click();
  await expect(back).not.toHaveClass(/done/);
  await expect(host(page).locator(".panel .sub")).not.toContainText("resolved");
});

test("a note resolved in the list says so on its own card", async ({ demo, seed }) => {
  await seed();
  const page = await demo();
  await addNote(page, { target: '[data-testid="hero-heading"]', title: "Headline is too long" });

  // Resolving is the list's job — a reviewer works through notes there, one
  // after another — and the note's own card has no control for it.
  await host(page).locator(".marker").first().click();
  await expect(host(page).locator(".card #resWho")).toHaveText("");
  await expect(host(page).locator('.card [data-act="resolve"]')).toHaveCount(0);
  await host(page).locator('.card [data-act="close"]').click();

  await host(page).locator(".panel .item").first().locator(".tick").click();
  await expect(host(page).locator(".panel .item").first().locator(".tick")).toHaveAttribute("aria-pressed", "true");

  await host(page).locator(".marker").first().click();
  await expect(host(page).locator(".card #resWho")).toContainText("Resolved by Test Reviewer");
});

test("resolved notes carry a check into the report, and the header counts them", async ({ demo, seed }) => {
  await seed();
  const page = await demo();
  await addNote(page, { target: '[data-testid="hero-heading"]', title: "Headline is too long" });
  await addNote(page, { target: "#pricing-copy", title: "Middle tier is wrong" });
  await host(page).locator(".panel .item").first().locator(".tick").click();

  const report = await openReport(page);
  await expect(report.locator(".sub")).toContainText("1 of 2 resolved");
  await expect(report.locator("section.note.done")).toHaveCount(1);
  await expect(report.locator("section.note.done h2 .tick")).toHaveText("✓");
  await expect(report.locator("section.note.done .meta")).toContainText("resolved by Test Reviewer");
});

test("priority is one of three or none, and the panel filters by it", async ({ demo, seed }) => {
  await seed();
  const page = await demo();

  await addNote(page, { target: '[data-testid="hero-heading"]', title: "Headline is too long", priority: "must" });
  await addNote(page, { target: "#pricing-copy", title: "Middle tier is wrong", priority: "nice" });
  await addNote(page, { target: "#deep-copy", title: "No priority on this one" });

  const rows = host(page).locator(".panel .item");
  await expect(rows).toHaveCount(3);
  await expect(rows.first().locator(".pill.must")).toHaveText("Must");

  // The counts are on the filters themselves. Sent and Not sent are there
  // because this reviewer has somewhere to send to.
  const filters = host(page).locator(".panel .filters .chip");
  await expect(filters).toHaveText(["All", "Not sent 3", "Sent 0", "Must 1", "Should 0", "Nice 1"]);

  await filters.nth(3).click();
  await expect(rows).toHaveCount(1);
  // Numbered by the whole list, so #1 is still #1 under a filter.
  await expect(rows.first().locator(".num")).toHaveText("1");

  await filters.nth(5).click();
  await expect(rows).toHaveCount(1);
  await expect(rows.first().locator(".num")).toHaveText("2");

  await filters.nth(4).click();
  await expect(rows).toHaveCount(0);
  await expect(host(page).locator(".panel .empty")).toContainText("Nothing matches that filter");

  await filters.first().click();
  await expect(rows).toHaveCount(3);
});

test("only one priority sticks, and pressing it again clears it", async ({ demo, seed }) => {
  await seed();
  const page = await demo();
  await page.locator('[data-testid="hero-heading"]').click();
  const card = host(page).locator(".card");

  await card.locator('[data-act="priority"]').click();
  await card.locator('.note-menu [data-p="must"]').click();
  await card.locator('.note-menu [data-p="should"]').click();
  await expect(card.locator('.note-menu [data-p="must"]')).toHaveAttribute("aria-checked", "false");
  await expect(card.locator('.note-menu [data-p="should"]')).toHaveAttribute("aria-checked", "true");
  // What is chosen reads back at the top of the note.
  await expect(card.locator("#noteTags")).toHaveText("⚑ Should");

  await card.locator('.note-menu [data-p="should"]').click();
  await expect(card.locator('.note-menu [data-p="should"]')).toHaveAttribute("aria-checked", "false");
  await expect(card.locator("#noteTags")).toBeHidden();

  await card.locator("#t").fill("No priority after all");
  await card.locator('[data-act="add"]').click();
  await expect(host(page).locator(".panel .item .pill.should")).toHaveCount(0);
});

test("the report groups by priority, what is wanted most first", async ({ demo, seed }) => {
  await seed();
  const page = await demo();

  await addNote(page, { target: "#pricing-copy", title: "Nice one", priority: "nice" });
  await addNote(page, { target: '[data-testid="hero-heading"]', title: "Must one", priority: "must" });
  await addNote(page, { target: "#deep-copy", title: "Plain one" });

  const report = await openReport(page);
  await expect(report.locator(".grp")).toHaveText(["Must1", "Nice1", "No priority1"]);
  // The order on the page follows the headings, not the order they were written.
  await expect(report.locator("section.note h2")).toHaveText(["2Must one", "1Nice one", "3Plain one"]);
});

test("retaking a screenshot keeps the first one, and shows both", async ({ demo, seed, worker }) => {
  await seed();
  const page = await demo();
  await addNote(page, { target: '[data-testid="hero-heading"]', title: "Headline is too long" });

  await host(page).locator(".marker").first().click();
  let card = host(page).locator(".card");
  await expect(card.locator(".shots img")).toHaveCount(1);

  // The page changes under the note, the way a prototype does.
  await page.evaluate(() => { document.querySelector('[data-testid="hero-heading"]').textContent = "Send money, no drama"; });
  await card.locator('[data-act="retake"]').click();

  card = host(page).locator(".card");
  await expect(card.locator(".shots")).toHaveClass(/two/);
  await expect(card.locator(".shots figcaption")).toHaveText([/^Before/, /^After/]);
  await expect(card.locator('[data-act="retake"]')).toHaveText("Retake again");

  const saved = await worker.evaluate(() => chrome.storage.local.get(null).then((all) => all[Object.keys(all).find((k) => k.startsWith("notes:"))]));
  expect(saved[0].screenshot.startsWith("data:image/jpeg")).toBe(true);
  expect(saved[0].after.startsWith("data:image/jpeg")).toBe(true);
  // Two pictures of the same element, not the same picture twice.
  expect(saved[0].after).not.toBe(saved[0].screenshot);
  expect(typeof saved[0].afterAt).toBe("number");
});

test("a retake scrolls to the element and puts the page back", async ({ demo, seed }) => {
  await seed();
  const page = await demo();
  await addNote(page, { target: "#closing-copy", title: "Buried copy" });

  // Opening the note from the panel scrolls to it, smoothly; let that finish
  // before putting the page back to the top, or the retake inherits a moving
  // scroll position.
  await host(page).locator(".panel .item").first().click();
  await expect(host(page).locator(".card")).toBeVisible();
  await settle(page);
  await page.evaluate(() => scrollTo(0, 0));
  await settle(page);
  expect(await page.evaluate(() => scrollY)).toBe(0);

  // The element is well below the fold from here, so the capture has to move
  // the page to get a picture of it at all.
  expect(await page.evaluate(() => document.querySelector("#closing-copy").getBoundingClientRect().top > innerHeight)).toBe(true);

  // Dispatched, not clicked: a real click would scroll the button into view
  // first, and the point here is what the retake does to the scroll position.
  await host(page).locator('.card [data-act="retake"]').dispatchEvent("click");
  await expect(host(page).locator(".card .shots")).toHaveClass(/two/);

  // Back where the reviewer left it, even though the capture had to scroll.
  await expect.poll(() => page.evaluate(() => scrollY)).toBe(0);
});

test("an element that is gone says so, and keeps the first picture", async ({ demo, seed }) => {
  await seed();
  const page = await demo();
  await addNote(page, { target: "#pricing-copy", title: "Middle tier is wrong" });

  await page.evaluate(() => document.querySelector("#pricing-copy").remove());
  await host(page).locator(".panel .item").first().click();
  const card = host(page).locator(".card");
  await card.locator('[data-act="retake"]').click();

  await expect(card.locator("#retakeNote")).toHaveText(
    "That element is not on this page any more. Open the page the note was written on and retake it there.",
  );
  await expect(card.locator(".shots img")).toHaveCount(1);
});

test("the report shows before and after side by side", async ({ demo, seed }) => {
  await seed();
  const page = await demo();
  await addNote(page, { target: '[data-testid="hero-heading"]', title: "Headline is too long" });
  await addNote(page, { target: "#pricing-copy", title: "Middle tier is wrong" });

  await host(page).locator(".marker").first().click();
  await host(page).locator('.card [data-act="retake"]').click();
  await expect(host(page).locator(".card .shots")).toHaveClass(/two/);
  await host(page).locator('.card [data-act="close"]').click();

  const report = await openReport(page);
  // The retaken note has both, the other still has one plain picture.
  await expect(report.locator("section.note .shots figure")).toHaveCount(2);
  await expect(report.locator("section.note .shots figcaption")).toHaveText(["Before", "After"]);
  await expect(report.locator("section.note > img")).toHaveCount(1);
});

test("Copy reference puts one quotable line on the clipboard", async ({ demo, seed, context, fake }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"], { origin: fake.url });
  await seed();
  const page = await demo();
  await addNote(page, { target: "#pricing-copy", title: "Middle tier is wrong" });
  await addNote(page, { target: '[data-testid="hero-heading"]', title: "Headline is too long" });

  await host(page).locator(".panel .item").nth(1).click();
  const card = host(page).locator(".card");
  await card.locator('[data-act="copyref"]').click();
  await expect(card.locator("#refOut")).toHaveText("Copied.");

  const copied = await page.evaluate(() => navigator.clipboard.readText());
  const { host: h } = new URL(fake.demoUrl);
  expect(copied).toBe(`#2 · Heading “Send money without the drama” · ${h}/demo/index.html`);
});

test("a version typed once rides on every report from that site", async ({ demo, seed, worker, fake }) => {
  await seed();
  const page = await demo();
  await addNote(page, { target: '[data-testid="hero-heading"]', title: "Headline is too long" });

  let report = await openReport(page);
  await expect(report.locator(".sub")).not.toContainText("Version");
  await report.close();

  await host(page).locator('.bar [data-act="settings"]').click();
  await host(page).locator("#setVersion").fill("v3");
  await host(page).locator("#setVersion").blur();
  await host(page).locator('.modal [data-act="close"]').click();

  // Per origin, in sync, so the reviewer's other machine says the same thing.
  const saved = await worker.evaluate(() => chrome.storage.sync.get("versions"));
  expect(saved.versions[fake.url]).toBe("v3");

  report = await openReport(page);
  await expect(report.locator(".sub")).toContainText("Version v3");
  await expect(report.locator(".sub")).toContainText("exported by Test Reviewer");
});

test("notes spread over pages come back as one section per page", async ({ demo, seed, fake }) => {
  const note = (id, title, path, priority = null) => ({
    id, title, desc: "", labels: [], priority, resolved: false, resolvedBy: null, resolvedAt: null,
    element: "Heading", selector: "h1", rel_x: 0.5, rel_y: 0.5, abs_x: 40, abs_y: 40,
    screenshot: null, meta: { browser: "Chrome/1", viewport: "800x600" },
    page_url: `${fake.url}${path}`, page_title: "Acme", author_name: "Test Reviewer", created: Date.now(), sent: null,
  });
  await seed({
    local: {
      [`notes:${fake.url}`]: [
        note("n-1", "Pricing is wrong", "/demo/pricing", "must"),
        note("n-2", "Hero is loud", "/demo/index.html"),
        note("n-3", "Pricing again", "/demo/pricing", "nice"),
      ],
    },
  });
  const page = await demo();
  await host(page).locator('[data-act="panel"]').click();
  await expect(host(page).locator(".panel .item")).toHaveCount(3);

  const report = await openReport(page);
  // One section per page, in the order the pages were first written about,
  // and priorities inside each of them.
  await expect(report.locator(".path")).toHaveText(["/demo/pricing2 notes", "/demo/index.html1 note"]);
  await expect(report.locator(".grp")).toHaveText(["Must1", "Nice1", "No priority1"]);
  await expect(report.locator("section.note h2")).toHaveText(["1Pricing is wrong", "3Pricing again", "2Hero is loud"]);
});

test("a review of one page has no page headings", async ({ demo, seed }) => {
  await seed();
  const page = await demo();
  await addNote(page, { target: '[data-testid="hero-heading"]', title: "Headline is too long" });
  await addNote(page, { target: "#pricing-copy", title: "Middle tier is wrong" });

  const report = await openReport(page);
  await expect(report.locator(".path")).toHaveCount(0);
  await expect(report.locator("section.note")).toHaveCount(2);
});

test("the panel filters by sent and not sent once there is somewhere to send", async ({ demo, seed, fake }) => {
  await seed();
  const page = await demo();
  await addNote(page, { target: '[data-testid="hero-heading"]', title: "Goes to Asana" });
  await addNote(page, { target: "#pricing-copy", title: "Stays here for now" });

  await host(page).locator('.panel [data-act="send"]').click();
  await expect(host(page).locator(".panel .item.sent")).toHaveCount(2, { timeout: 20_000 });

  const filters = host(page).locator(".panel .filters .chip");
  await expect(filters.nth(1)).toHaveText("Not sent 0");
  await expect(filters.nth(2)).toHaveText("Sent 2");

  await filters.nth(1).click();
  await expect(host(page).locator(".panel .item")).toHaveCount(0);
  await filters.nth(2).click();
  await expect(host(page).locator(".panel .item")).toHaveCount(2);
});

test("a note from another page says which one, and opening it says so too", async ({ demo, seed, fake }) => {
  await seed({
    local: {
      [`notes:${fake.url}`]: [{
        id: "n-1", title: "Pricing is wrong", desc: "", labels: [], priority: null,
        resolved: false, resolvedBy: null, resolvedAt: null, element: "Heading", selector: "h1",
        rel_x: 0.5, rel_y: 0.5, abs_x: 40, abs_y: 40, screenshot: null,
        meta: { browser: "Chrome/1", viewport: "800x600" },
        page_url: `${fake.url}/demo/pricing`, page_title: "Acme", author_name: "Test Reviewer",
        created: Date.now(), sent: null,
      }],
    },
  });
  const page = await demo();
  await host(page).locator('[data-act="panel"]').click();

  const row = host(page).locator(".panel .item").first();
  await expect(row.locator(".pill.where")).toHaveText("/demo/pricing");
  // No marker for it here: it does not belong to this page.
  await expect(host(page).locator(".marker")).toHaveCount(0);
});

test("no filter without notes, and no filters row at all", async ({ demo, seed }) => {
  await seed();
  const page = await demo();
  await host(page).locator('[data-act="panel"]').click();
  await expect(host(page).locator(".panel .filters")).toHaveCount(0);
  await expect(host(page).locator(".panel .empty")).toContainText("No notes yet");
});
