// Single-page prototypes: the screen changes without a page load, and the
// markers have to change with it.

import { test, expect } from "../fixtures.mjs";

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

  const saved = await worker.evaluate(() =>
    chrome.storage.local.get(null).then((all) => all[Object.keys(all).find((k) => k.startsWith("notes:"))]),
  );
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
