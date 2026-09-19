// The device wall: turning it on its side, scrolling the frames together,
// and looking at one device on its own.

import { test, expect } from "../fixtures.mjs";

const host = (p) => p.locator("#annot-host");
const wall = (p) => host(p).locator(".wall");

async function openWall(page) {
  await host(page).locator('.bar [data-act="mobile"]').click();
  await expect(wall(page)).toBeVisible();
  return wall(page);
}

const stored = (worker) =>
  worker.evaluate(() =>
    chrome.storage.local.get(null).then((all) => all[Object.keys(all).find((k) => k.startsWith("notes:"))]),
  );

test("the whole wall can be turned on its side", async ({ demo, seed }) => {
  await seed();
  const page = await demo();
  const w = await openWall(page);

  const ip15 = w.locator('.dev[data-id="ip15"]');
  await expect(ip15.locator("figcaption .px")).toHaveText("393 × 852");

  await w.locator('[data-act="turn"]').click();
  // The button is a picture of what pressing it would do, and the word it
  // used to carry is its tooltip; thrown, it is the wall's one filled pill.
  await expect(w.locator('[data-act="turn"]')).toHaveAttribute("title", "Portrait");
  await expect(w.locator('[data-act="turn"]')).toHaveAttribute("aria-pressed", "true");
  await expect(ip15.locator("figcaption .px")).toHaveText("852 × 393");
  // The frame really is that shape, so the page's own media queries answer it.
  const box = await ip15.locator("iframe").boundingBox();
  expect(box.width).toBeGreaterThan(box.height);

  await w.locator('[data-act="turn"]').click();
  await expect(ip15.locator("figcaption .px")).toHaveText("393 × 852");
});

test("a note written on a side-on device says which way round it was", async ({ demo, seed, worker }) => {
  await seed();
  const page = await demo();
  const w = await openWall(page);
  await w.locator('[data-act="turn"]').click();

  await page.waitForTimeout(800);
  // Dispatched inside the frame: the wall is over the page, and it is the
  // frame's own document that Annot listens to.
  const frame = await (await w.locator('.dev[data-id="ip15"] iframe').elementHandle()).contentFrame();
  await frame.evaluate(() => {
    const n = document.querySelector('[data-testid="hero-heading"]');
    const r = n.getBoundingClientRect();
    n.dispatchEvent(
      new MouseEvent("click", { bubbles: true, composed: true, clientX: r.left + 5, clientY: r.top + 5 }),
    );
  });
  await host(page).locator(".card #t").fill("Wrong at this width");
  await host(page).locator('.card [data-act="add"]').click();
  await expect(host(page).locator(".panel .note-row")).toHaveCount(1);

  const saved = await stored(worker);
  expect(saved[0].device).toBe("iPhone 15 852×393");
  expect(saved[0].meta.viewport).toContain("852x393");
});

test("one device can be looked at on its own", async ({ demo, seed }) => {
  await seed();
  const page = await demo();
  const w = await openWall(page);
  const shown = w.locator(".dev:not([hidden])");
  const all = await shown.count();
  expect(all).toBeGreaterThan(1);

  await w.locator('.dev[data-id="ipadair"] [data-only]').click();
  await expect(shown).toHaveCount(1);
  await expect(w.locator('.dev[data-id="ipadair"]')).toBeVisible();
  await expect(w.locator("#pickCount")).toHaveText(/1 of/);

  await w.locator('[data-act="all"]').click();
  await expect(shown).toHaveCount(all);
});

test("the frames can be made to scroll together", async ({ demo, seed }) => {
  await seed();
  const page = await demo();
  const w = await openWall(page);

  const a = w.locator('.dev[data-id="ip15"] iframe');
  const b = w.locator('.dev[data-id="se"] iframe');
  const topOf = (f) =>
    f
      .contentFrame()
      .locator("body")
      .evaluate(() => scrollY);

  // Off by default: one frame scrolls and the rest stay where they are.
  await a
    .contentFrame()
    .locator("body")
    .evaluate(() => scrollTo(0, 400));
  await expect.poll(() => topOf(b)).toBe(0);

  await w.locator('[data-act="together"]').click();
  await expect(w.locator('[data-act="together"]')).toHaveAttribute("aria-pressed", "true");
  await a
    .contentFrame()
    .locator("body")
    .evaluate(() => scrollTo(0, 700));
  await expect.poll(() => topOf(b)).toBe(700);

  // And it goes on following. A wheel sends a scroll every frame it moves,
  // and the window after each sync is for the echo that sync causes — not
  // for the frame doing the scrolling, which used to be ignored along with
  // it: the wall synced once and then went dead under a wheel that never
  // stopped sending.
  await a
    .contentFrame()
    .locator("body")
    .evaluate(async () => {
      for (const y of [720, 760, 800, 840, 880]) {
        scrollTo(0, y);
        await new Promise((r) => setTimeout(r, 16));
      }
    });
  await expect.poll(() => topOf(b)).toBe(880);
});
