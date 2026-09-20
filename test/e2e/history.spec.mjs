// What has been reviewed in this browser. Every note already stamps when it
// was written, changed and sent, so a history is a reading of what the notes
// remember rather than a second record kept beside them.

import { test, expect, openSettings } from "../fixtures.mjs";

const host = (p) => p.locator("#annot-host");

const note = (over) => ({
  id: "n" + Math.random().toString(36).slice(2),
  title: "A note",
  desc: "",
  labels: [],
  priority: null,
  resolved: false,
  resolvedBy: null,
  resolvedAt: null,
  element: "Heading",
  selector: "h1",
  rel_x: 0.5,
  rel_y: 0.5,
  abs_x: 10,
  abs_y: 10,
  screenshot: null,
  meta: { browser: "Chrome/1", viewport: "800x600" },
  page_url: "https://acme.test/",
  page_title: "Acme",
  author_name: "Rajin",
  created: Date.now(),
  sent: null,
  ...over,
});

const DAY = 86_400_000;

/** Two prototypes reviewed before today, seeded into this browser. */
const seenBefore = {
  "notes:https://acme.test": [
    // Written by an older build, back when a note could be resolved: the
    // fields are still on it, and `resolvedAt` is still one of the times that
    // note was touched.
    note({
      title: "Headline",
      created: Date.now() - DAY * 4,
      resolved: true,
      resolvedAt: Date.now() - DAY * 3,
      sent: { at: Date.now() - DAY * 3 },
      version: "v2",
      page_url: "https://acme.test/pricing",
    }),
    // Clearly the newest thing that happened there, so it is unambiguous
    // which page the list offers to pick up again.
    note({ title: "Button", created: Date.now() - DAY * 2, version: "v3" }),
  ],
  "notes:https://northwind.test": [
    note({ title: "Spacing", created: Date.now() - 3_600_000, page_url: "https://northwind.test/" }),
  ],
};

async function openHistory(page) {
  await host(page).locator('.panel [data-act="history"]').click();
  await expect(host(page).locator(".modal h2")).toHaveText("Everywhere you've reviewed");
  return host(page).locator(".modal");
}

test("every prototype with notes is listed, most recently worked on first", async ({ demo, seed }) => {
  await seed({ local: seenBefore });
  const page = await demo();
  await host(page).locator('.bar [data-act="feedback"]').click();
  const m = await openHistory(page);

  // Newest first, and the one being reviewed right now says so.
  await expect(m.locator(".rev .rev-t")).toHaveText([/northwind\.test/, /acme\.test/]);

  // Counts are read off the notes: nothing is kept beside them to drift.
  await expect(m.locator(".rev").nth(1)).toContainText("2 notes · 1 sent");
  await expect(m.locator(".rev").nth(0)).toContainText("1 note");
  // Which builds it has been reviewed at, when the notes remember any.
  await expect(m.locator(".rev").nth(1).locator(".pill")).toHaveText(["v2", "v3"]);
  await expect(m.locator(".rev").nth(0).locator(".pill")).toHaveCount(0);
});

test("the prototype in front of you is marked, and is not a link to itself", async ({ demo, seed }) => {
  await seed({ local: seenBefore });
  const page = await demo();
  await page.locator('[data-testid="hero-heading"]').click();
  await host(page).locator(".card #t").fill("Written just now");
  await host(page).locator('.card [data-act="add"]').click();
  await expect(host(page).locator(".panel .note-row")).toHaveCount(1);

  const m = await openHistory(page);
  const here = m.locator(".rev.here");
  await expect(here).toHaveCount(1);
  await expect(here).toContainText("This one");
  // Nowhere to go: it is already open.
  await expect(here.locator("[data-open]")).toHaveCount(0);
  // It is the newest, so it leads.
  await expect(m.locator(".rev").first()).toHaveClass(/here/);
});

test("a prototype in the list can be opened again", async ({ demo, seed }) => {
  await seed({ local: seenBefore });
  const page = await demo();
  await host(page).locator('.bar [data-act="feedback"]').click();
  const m = await openHistory(page);

  // The page the most recently touched note there is on, not just the origin:
  // picking a review up again means going back to where it was left.
  const acme = m.locator(".rev").nth(1);
  await expect(acme.locator("[data-open]")).toHaveAttribute("data-open", "https://acme.test/");

  // And the one written on another page of the same prototype is not it.
  await expect(acme.locator("[data-open]")).not.toHaveAttribute("data-open", "https://acme.test/pricing");
});

test("nothing reviewed yet says so rather than showing an empty box", async ({ demo, seed }) => {
  await seed();
  const page = await demo();
  await host(page).locator('.bar [data-act="feedback"]').click();
  const m = await openHistory(page);
  await expect(m.locator(".lede")).toContainText("Nothing yet");
  await expect(m.locator(".rev")).toHaveCount(0);
});

test("it says where all of it lives, and Escape closes it", async ({ demo, seed }) => {
  await seed({ local: seenBefore });
  const page = await demo();
  await host(page).locator('.bar [data-act="feedback"]').click();
  const m = await openHistory(page);

  await expect(m.locator(".fine")).toContainText("in this browser and nowhere else");
  await expect(m.locator(".fine")).toContainText("Settings → Wipe it all");

  await page.keyboard.press("Escape");
  await expect(host(page).locator(".modal")).toHaveCount(0);
});

test("the card that has to be answered is not pushed aside by history", async ({ context, fake, seed }) => {
  // No name yet: the first run is the one card that must be answered.
  await seed({ replace: true, sync: {}, local: seenBefore });
  const page = context.pages()[0] ?? (await context.newPage());
  await page.goto(fake.demoUrl);
  await expect(host(page).locator(".modal #who")).toBeVisible();

  // Even asked for directly, history gives way to it rather than removing it.
  await page.evaluate(() => {
    const r = document.getElementById("annot-host").shadowRoot;
    r.querySelector(".modal").dataset.probe = "1";
  });
  await host(page).locator(".modal #who").fill("Rajin");
  await expect(host(page).locator(".modal[data-probe]")).toHaveCount(1);
});

test("history is a reading of the notes, so another tab's change shows in it", async ({
  demo,
  seed,
  context,
  fake,
}) => {
  await seed();
  const a = await demo();
  await a.locator('[data-testid="hero-heading"]').click();
  await host(a).locator(".card #t").fill("One");
  await host(a).locator('.card [data-act="add"]').click();
  await expect(host(a).locator(".panel .note-row")).toHaveCount(1);

  const b = await context.newPage();
  await b.goto(fake.demoUrl);
  await host(b).locator(".bar").waitFor();

  // Written in the first tab; the second tab's history says so without a
  // reload, because there is no index between the notes and the list.
  await a.locator("#pricing-copy").click();
  await host(a).locator(".card #t").fill("Two");
  await host(a).locator('.card [data-act="add"]').click();
  await expect(host(a).locator(".panel .note-row")).toHaveCount(2);

  await host(b).locator('.bar [data-act="feedback"]').click();
  const m = await openHistory(b);
  await expect(m.locator(".rev").first()).toContainText("2 notes");
});

test("the tools are one press away from browsing the page", async ({ demo, seed }) => {
  await seed({ local: seenBefore });
  const page = await demo();
  await host(page).locator('.bar [data-act="feedback"]').click();
  await expect(host(page).locator(".panel")).toBeVisible();

  // Browse gives the page its clicks back and takes the list with it: the mode
  // carries the panel. Settings and the history live in the panel's header, so
  // browsing is one press from either rather than none.
  await host(page).locator('.bar [data-act="mode"]').click();
  await expect(host(page).locator('.bar [data-act="mode"]')).toHaveAttribute("aria-checked", "false");
  await expect(host(page).locator(".panel")).toHaveCount(0);

  // And the page really is the page's again while it is off.
  await page.locator("#pricing-copy").click();
  await expect(host(page).locator(".card")).toHaveCount(0);

  await host(page).locator('.bar [data-act="feedback"]').click();
  const m = await openHistory(page);
  await expect(m.locator(".rev")).toHaveCount(2);
  await page.keyboard.press("Escape");

  await openSettings(page);
  await expect(host(page).locator("#setName")).toBeVisible();
  await page.keyboard.press("Escape");
});
