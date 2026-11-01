// Single-page prototypes: the screen changes without a page load, and the
// markers have to change with it.

import { test, expect, storedNotes } from "../fixtures.mjs";

const host = (p) => p.locator("#annot-host");

async function write(page, target, title) {
  const rows = host(page).locator(".panel .note-row");
  const before = await rows.count();
  await page.locator(target).click();
  await host(page).locator(".card #t").fill(title);
  await host(page).locator('.card [data-act="add"]').click();
  await expect(rows).toHaveCount(before + 1);
}

test("a pushState route change takes the old screen's markers away", async ({ demo, seed }) => {
  await seed();
  const page = await demo();
  await write(page, '[data-testid="hero-heading"]', "On the first screen");
  await expect(host(page).locator(".marker")).toHaveCount(1);

  await page.evaluate(() => history.pushState({}, "", "/demo/index.html#/pricing"));
  await expect(host(page).locator(".marker")).toHaveCount(0);
  // The note is still in the list, and says which screen it belongs to.
  await expect(host(page).locator(".panel .note-row")).toHaveCount(1);
  await expect(host(page).locator(".panel .note-row .st .where")).toHaveText("/demo/index.html");

  // Back again, and it is where it was.
  await page.evaluate(() => history.back());
  await expect(host(page).locator(".marker")).toHaveCount(1);
  await expect(host(page).locator(".panel .note-row .st .where")).toHaveCount(0);
});

test("a hash route is a screen of its own", async ({ demo, seed }) => {
  await seed();
  const page = await demo();
  await write(page, '[data-testid="hero-heading"]', "On the front screen");

  await page.evaluate(() => {
    location.hash = "#/pricing";
  });
  await expect(host(page).locator(".marker")).toHaveCount(0);

  await write(page, "#pricing-copy", "On the pricing screen");
  await expect(host(page).locator(".marker")).toHaveCount(1);
  await expect(host(page).locator(".panel .note-row")).toHaveCount(2);

  // Each note carries the screen it was written on.
  await expect(host(page).locator(".panel .note-row").first().locator(".st .where")).toHaveText("/demo/index.html");
  await expect(host(page).locator(".panel .note-row").nth(1).locator(".st .where")).toHaveCount(0);
});

test("a query route is a screen of its own too", async ({ demo, seed }) => {
  await seed();
  const page = await demo();
  await write(page, '[data-testid="hero-heading"]', "Default tab");

  await page.evaluate(() => history.pushState({}, "", "/demo/index.html?tab=pricing"));
  await expect(host(page).locator(".marker")).toHaveCount(0);
  await write(page, "#pricing-copy", "Pricing tab");
  await expect(host(page).locator(".marker")).toHaveCount(1);

  await page.evaluate(() => history.pushState({}, "", "/demo/index.html"));
  await expect(host(page).locator(".marker")).toHaveCount(1);
  await expect(host(page).locator(".marker")).toHaveText("1");
});

test("a note keeps the screen it was written on, even if the app routes away", async ({ demo, seed, worker }) => {
  await seed();
  const page = await demo();

  await page.locator('[data-testid="hero-heading"]').click();
  await host(page).locator(".card #t").fill("Written before the app moved");
  // The prototype routes away mid-sentence, as they do.
  await page.evaluate(() => history.pushState({}, "", "/demo/index.html#/somewhere-else"));
  await host(page).locator('.card [data-act="add"]').click();
  await expect(host(page).locator(".panel .note-row")).toHaveCount(1);

  const saved = await storedNotes(worker);
  expect(saved[0].page_url).toContain("/demo/index.html");
  expect(saved[0].page_url).not.toContain("somewhere-else");
});

test("an annotation says which screen it was written on, hash routes included", async ({ demo, seed }) => {
  await seed();
  const page = await demo();
  await write(page, '[data-testid="hero-heading"]', "Front screen note");
  await page.evaluate(() => {
    location.hash = "#/pricing";
  });
  await write(page, "#pricing-copy", "Pricing screen note");

  const [report] = await Promise.all([
    page.context().waitForEvent("page"),
    host(page).locator('.panel [data-act="report"]').click(),
  ]);
  await report.waitForLoadState();
  // A hash route is a screen of its own, and each annotation says which one
  // it was written on — the route rides in its own tags rather than over a
  // section of them.
  await expect(report.locator(".path")).toHaveCount(0);
  await expect(report.locator(".entry .tags").first()).toContainText("/demo/index.html");
  await expect(report.locator(".entry .tags").nth(1)).toContainText("/demo/index.html#/pricing");
});

test("an embedded prototype says what can and cannot be done with it", async ({ demo, seed }) => {
  await seed();
  const page = await demo();

  // A pointer over an iframe never reaches the top frame at all, so Annot puts
  // its own cover over it rather than pretending it can see inside.
  const cover = host(page).locator(".frame");
  await expect(cover).toHaveCount(1);
  await expect(cover.locator(".lab")).toContainText("Embedded page");
  await expect(cover.locator(".lab a")).toHaveAttribute("href", /\/demo\/index\.html\?embedded=1$/);

  await cover.click({ position: { x: 40, y: 90 } });
  const card = host(page).locator(".card");
  await expect(card.locator(".note-embed")).toContainText("Annot cannot see inside an embedded page");

  // A note about the frame itself is a perfectly good note.
  await card.locator("#t").fill("This embed is too short");
  await card.locator('[data-act="add"]').click();
  await expect(host(page).locator(".panel .note-row .t")).toHaveText("This embed is too short");
  await host(page).locator(".panel .note-row .open").click();
  await expect(host(page).locator(".card")).toContainText("Embedded page");
  await host(page).locator('.card [data-act="close"]').click();

  // Browsing is for using the page, embeds included: the cover steps aside.
  await host(page).locator('.bar [data-act="mode"]').click();
  await expect(host(page).locator(".frame")).toHaveCount(0);
});

test("a marker whose element is gone says it is approximate", async ({ demo, seed }) => {
  await seed();
  const page = await demo();
  await write(page, "#pricing-copy", "On something that will vanish");
  const marker = host(page).locator(".marker").first();
  await expect(marker).not.toHaveClass(/approx/);

  await page.evaluate(() => document.querySelector("#pricing-copy").remove());
  await page.evaluate(() => window.dispatchEvent(new Event("resize")));
  await expect(marker).toHaveClass(/approx/);
  await expect(marker).toHaveAttribute("title", /approximate/);
  // It says so by going quiet, not by breaking its own outline: a dashed
  // border on a 30px circle reads as a cog, and as a broken one when a device
  // frame scales it down.
  const look = await marker.evaluate((m) => {
    const s = getComputedStyle(m);
    return { border: s.borderTopStyle, radius: s.borderTopLeftRadius, background: s.backgroundColor };
  });
  expect(look.border).toBe("solid");
  expect(look.radius).toBe("50%");
  expect(look.background).toBe("rgb(78, 78, 78)"); // muted, not the ink of a sure one

  await marker.click();
  await expect(host(page).locator(".card .fine").first()).toContainText("Approximate");
});

test("a cover follows the frame it is over", async ({ demo, seed }) => {
  await seed();
  const page = await demo();
  const cover = host(page).locator(".frame");
  await expect(cover).toHaveCount(1);
  const before = await cover.boundingBox();

  // The page grows its embed, the way a prototype does when its content loads.
  await page.evaluate(() => {
    document.querySelector("#embedded-prototype").style.height = "420px";
  });
  // The cover is replaced as it is redrawn, so a measurement can land between
  // the two: poll past that rather than reading a detached node.
  await expect
    .poll(async () => Math.round((await cover.boundingBox())?.height ?? 0))
    .toBeGreaterThan(before.height + 100);

  const frame = await page.locator("#embedded-prototype").boundingBox();
  const after = await cover.boundingBox();
  expect(Math.abs(after.y - frame.y)).toBeLessThan(2);
});

// Pressing a row for a note on another screen leaves this one, and `routeOf`
// drops the origin — so a note written before the prototype moved (http to
// https, one port to another, an IP to a name) is still "another screen" here,
// and following the URL it stored took the reviewer off this origin entirely.
// Review is switched on per origin, so nothing mounted there: the bar was
// gone and the only way back was the toolbar icon. Which is what "the
// extension crashed" looks like.
test("opening a note never leaves the origin review was switched on for", async ({ demo, seed, worker, fake }) => {
  await seed();
  const page = await demo();
  await write(page, '[data-testid="hero-heading"]', "Written before the address changed");
  await expect(host(page).locator(".panel .note-row")).toHaveCount(1);

  // The same server under a name it is also reachable by, which is a different
  // origin as far as a browser — and as far as `activeOrigins` — is concerned.
  const elsewhere = `${fake.url.replace("127.0.0.1", "localhost")}/demo/index.html#/pricing`;
  await worker.evaluate(async (url) => {
    const all = await chrome.storage.local.get(null);
    const key = Object.keys(all).find((k) => k.startsWith("notes:"));
    const list = all[key];
    list[0].page_url = url;
    await chrome.storage.local.set({ [key]: list });
  }, elsewhere);
  await page.reload();
  await page.locator("#annot-host .bar").waitFor();
  await host(page).locator('.bar [data-act="feedback"]').click();

  await host(page).locator(".panel .note-row .open").first().click();
  await page.waitForTimeout(2500);

  // The screen it asked for, on the origin it was already on.
  const at = await page.evaluate(() => ({ origin: location.origin, route: location.pathname + location.hash }));
  expect(at.origin).toBe(fake.url);
  expect(at.route).toBe("/demo/index.html#/pricing");
  // And Annot is still there, which is the whole of it.
  await expect(page.locator("#annot-host")).toHaveCount(1);
  await expect(host(page).locator(".bar")).toHaveCount(1);
});

// A trailing slash is not a different screen. Every router settles its own
// address a tick after it loads, and a marker that vanished because of one was
// a note Annot could no longer find its way back to.
test("a trailing slash is the same screen", async ({ demo, seed }) => {
  await seed();
  const page = await demo();
  await write(page, '[data-testid="hero-heading"]', "On the page");
  await expect(host(page).locator(".layer .marker")).toHaveCount(1);

  await page.evaluate(() => history.replaceState({}, "", location.pathname + "/" + location.hash));
  await page.waitForTimeout(700);
  await expect(host(page).locator(".layer .marker")).toHaveCount(1);
});

// Pressing a row for a note on another screen worked the *second* time and
// not the first. What is pressed is kept in storage across the navigation it
// causes, and the write was made and not waited for: `location.href` throws
// this content script's world away, and a `set` still in flight goes with it.
// The second press needed no navigation, so nothing was there to lose it —
// which is why it looked like the row simply had to be pressed twice.
test("pressing a row opens the annotation on the first press, not the second", async ({ demo, seed }) => {
  await seed();
  // The write that is kept across the navigation takes 400ms here, so a
  // navigation made without waiting for it loses it, the way a real browser
  // loses one nobody waited for.
  const page = await demo("?fail=slow-open#/");
  await write(page, '[data-testid="hero-heading"]', "On the first screen");

  await page.evaluate(() => history.pushState({}, "", "#/pricing"));
  await page.waitForTimeout(700);
  await expect(host(page).locator(".layer .marker")).toHaveCount(0);

  // One press, and the annotation is open on the screen it was written on.
  await host(page).locator(".panel .note-row .open").first().click();
  await expect(host(page).locator(".card.detail")).toBeVisible({ timeout: 15_000 });
  await expect(host(page).locator(".card.detail h4")).toHaveText("On the first screen");
  expect(await page.evaluate(() => location.hash)).toBe("#/");
});

// The other half of the same press: a screen that is a different document, so
// the navigation really does throw this overlay away. What was put aside has
// to have landed before it goes, or the reviewer arrives on the right screen
// with nothing open and no sign that anything was asked for.
test("a row for a screen that is a whole page load opens it too", async ({ demo, seed, worker }) => {
  await seed();
  // `routeOf` keeps the query, so this page and the bare one are two screens
  // — and going between them is a real load rather than a hash change.
  const page = await demo("?fail=slow-open");
  await write(page, '[data-testid="hero-heading"]', "On the screen with the query");

  await worker.evaluate(async () => {
    const all = await chrome.storage.local.get(null);
    const key = Object.keys(all).find((k) => k.startsWith("notes:"));
    const list = all[key];
    list[0].page_url = list[0].page_url.replace("?fail=slow-open", "");
    await chrome.storage.local.set({ [key]: list });
  });
  await page.reload();
  await page.locator("#annot-host .bar").waitFor();
  await host(page).locator('.bar [data-act="feedback"]').click();

  await host(page).locator(".panel .note-row .open").first().click();
  await expect(host(page).locator(".card.detail")).toBeVisible({ timeout: 15_000 });
  await expect(host(page).locator(".card.detail h4")).toHaveText("On the screen with the query");
  expect(await page.evaluate(() => location.search)).toBe("");
});
