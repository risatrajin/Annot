// The escaping, the guards and the links. Every one of these was a finding in
// docs/AUDIT-CODE.md.

import { test, expect, sendNow } from "../fixtures.mjs";

const host = (p) => p.locator("#annot-host");
const NASTY = 'x"><img src=x onerror="document.title=\'PWNED\'">';

test("a label is text, never markup", async ({ demo, seed }) => {
  await seed({ sync: { prefs: { reports: { labels: ["Bug", NASTY] } } } });
  const page = await demo();

  await page.locator('[data-testid="hero-heading"]').click();
  const card = host(page).locator(".card");
  await card.locator('[data-act="labels"]').click();
  await expect(card.locator(".note-menu [data-l]")).toHaveCount(2);
  // Nothing was smuggled in as an element, and nothing ran.
  await expect(card.locator("img")).toHaveCount(0);
  expect(await page.title()).not.toBe("PWNED");
  await expect(card.locator(".note-menu [data-l]").nth(1)).toHaveText(
    new RegExp(NASTY.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")),
  );

  // The same label on a note, in the panel and on its detail card.
  await card.locator(".note-menu [data-l]").nth(1).click();
  await card.locator("#t").fill("A note with an awkward label");
  await card.locator('[data-act="add"]').click();
  await expect(host(page).locator(".panel .note-row")).toHaveCount(1);
  await expect(host(page).locator(".panel .note-row img")).toHaveCount(0);

  await host(page).locator(".marker").first().click();
  await expect(host(page).locator(".card .d-meta .tag").last()).toHaveText(`# ${NASTY}`);
  await expect(host(page).locator(".card .shots img")).toHaveCount(1); // the screenshot, and nothing else
  expect(await page.title()).not.toBe("PWNED");
});

test("a label does not borrow another label's picture, or any class", async ({ demo, seed }) => {
  await seed({ sync: { prefs: { reports: { labels: ["sent", "Copy edit", "../bug-01"] } } } });
  const page = await demo();
  await page.locator('[data-testid="hero-heading"]').click();
  const card = host(page).locator(".card");
  await card.locator("#t").fill("One");
  await card.locator('[data-act="labels"]').click();
  await card.locator('.note-menu [data-l="sent"]').click();
  await card.locator('[data-act="add"]').click();
  await expect(host(page).locator(".panel .note-row")).toHaveCount(1);

  // A label is text. "sent" is also a state and "../bug-01" is also a path,
  // and neither buys the label anything: the picture on a tile comes from a
  // fixed list of five, and a label that is not one of them gets its own
  // first letter rather than a file named after it.
  const tile = host(page).locator(".panel .note-row .tile");
  expect(await tile.evaluate((n) => n.className)).toBe("tile");
  await expect(tile.locator("img")).toHaveCount(0);
  await expect(tile.locator(".ltr")).toHaveText("S");

  // And the same in the picker the tile opens.
  await tile.click();
  const rows = host(page).locator(".pmenu .opt");
  await expect(rows).toHaveCount(3);
  await expect(rows.locator("img")).toHaveCount(0);
  expect(await rows.evaluateAll((n) => n.map((x) => x.className))).toEqual(["opt", "opt", "opt"]);
});

test("the report only carries pictures Annot made", async ({ demo, seed, worker, fake }) => {
  await seed({
    local: {
      [`notes:${fake.url}`]: [
        {
          id: "n-1",
          title: "Planted",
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
          abs_x: 40,
          abs_y: 40,
          // Not a picture: what a tampered store could hold.
          screenshot: "data:text/html,<img src=x onerror=\"document.title='PWNED'\">",
          meta: { browser: "Chrome/1", viewport: "800x600" },
          page_url: `${fake.url}/demo/index.html`,
          page_title: "Acme",
          author_name: "Test Reviewer",
          created: Date.now(),
          sent: null,
        },
      ],
    },
  });
  const page = await demo();
  await host(page).locator('[data-act="feedback"]').click();

  const [report] = await Promise.all([
    page.context().waitForEvent("page"),
    host(page).locator('.panel [data-act="report"]').click(),
  ]);
  await report.waitForLoadState();
  await expect(report.locator("section.note")).toHaveCount(1);
  await expect(report.locator("section.note img")).toHaveCount(0);
  expect(await report.title()).toContain("Prototype review");
});

test("links out of Annot do not hand over the tab", async ({ demo, seed, fake }) => {
  await seed();
  const page = await demo();
  await page.locator('[data-testid="hero-heading"]').click();
  await host(page).locator(".card #t").fill("One");
  await host(page).locator('.card [data-act="add"]').click();
  await expect(host(page).locator(".panel .note-row")).toHaveCount(1);
  await sendNow(host(page).locator(".panel"));
  await expect(host(page).locator(".panel .note-row.sent")).toHaveCount(1, { timeout: 20_000 });

  await host(page).locator(".marker").first().click();
  const link = host(page).locator('.card a[target="_blank"]');
  await expect(link).toHaveAttribute("rel", "noopener noreferrer");

  // The cover over an embedded page links to the frame's own address, which
  // the page under review wrote.
  await expect(host(page).locator(".frame .lab a")).toHaveAttribute("rel", "noopener noreferrer");
});

test("a frame that points somewhere Annot will not follow gets no link", async ({ demo, seed }) => {
  await seed();
  const page = await demo();
  await page.evaluate(() => {
    const f = document.querySelector("#embedded-prototype");
    f.src = "javascript:void(0)";
  });
  await page.waitForTimeout(500);
  await host(page).locator('.bar [data-act="mode"]').click(); // repaint the covers
  await host(page).locator('.bar [data-act="mode"]').click();

  await expect(host(page).locator(".frame")).toHaveCount(1);
  await expect(host(page).locator(".frame .lab")).toHaveText("Embedded page");
  await expect(host(page).locator(".frame .lab a")).toHaveCount(0);
});

test("an element outside the body can still be noted", async ({ demo, seed, worker }) => {
  await seed();
  const page = await demo();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));

  // A page can put an element anywhere — this one is a sibling of <body>, so
  // walking up from it reaches <html>, which has no parent.
  await page.evaluate(() => {
    const stray = document.createElement("div");
    stray.className = "stray";
    stray.textContent = "Outside the body";
    stray.style.cssText = "position:fixed;top:200px;left:40px;width:220px;height:60px;background:#ffd;z-index:5";
    document.documentElement.appendChild(stray);
  });

  await page.locator(".stray").click();
  const card = host(page).locator(".card");
  await expect(card).toBeVisible();
  expect(errors).toEqual([]);

  await card.locator("#t").fill("Noted on a stray element");
  await card.locator('[data-act="add"]').click();
  await expect(host(page).locator(".panel .note-row")).toHaveCount(1);

  // It is written down with what could be worked out about it, and nothing
  // pretends to a selector that would find the wrong thing later.
  const saved = await worker.evaluate(() =>
    chrome.storage.local.get(null).then((all) => all[Object.keys(all).find((k) => k.startsWith("notes:"))]),
  );
  expect(saved[0].element).toBe("Section");
  expect(saved[0].abs_x).toBeGreaterThan(0);
  // The selector stops at <html> rather than walking past it, and still finds
  // the element it was written on.
  expect(saved[0].selector).not.toContain("html");
  expect(await page.evaluate((sel) => document.querySelector(sel)?.className, saved[0].selector)).toBe("stray");
});
