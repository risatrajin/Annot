// The device wall: turning it on its side, scrolling the frames together,
// and looking at one device on its own.

import { test, expect, storedNotes } from "../fixtures.mjs";

const host = (p) => p.locator("#annot-host");
const wall = (p) => host(p).locator(".wall");

async function openWall(page) {
  await host(page).locator('.bar [data-act="mobile"]').click();
  await expect(wall(page)).toBeVisible();
  return wall(page);
}

const stored = storedNotes;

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

// The row carries the phone's own icon, so pressing it is the reviewer saying
// "show me". It used to scroll the desktop to a phone's coordinates — which
// are nothing out here — and open a card in the middle saying to press the
// phone on the bar instead.
test("pressing a device note's row takes the reviewer to that device", async ({ demo, seed }) => {
  await seed();
  const page = await demo();
  const w = await openWall(page);
  await page.waitForTimeout(800);

  const frame = await (await w.locator('.dev[data-id="ip15"] iframe').elementHandle()).contentFrame();
  await frame.evaluate(() => {
    const n = document.querySelector('[data-testid="hero-heading"]');
    const r = n.getBoundingClientRect();
    n.dispatchEvent(
      new MouseEvent("click", { bubbles: true, composed: true, clientX: r.left + 5, clientY: r.top + 5 }),
    );
  });
  await host(page).locator(".card #t").fill("Only wrong on the phone");
  await host(page).locator('.card [data-act="add"]').click();
  await expect(host(page).locator(".panel .note-row")).toHaveCount(1);

  // Back to the page, which is where a reviewer reads the list from.
  await host(page).locator('.bar [data-act="desktop"]').click();
  await expect(host(page).locator(".wall")).toHaveCount(0);

  await host(page).locator(".panel .note-row .open").first().click();

  // The wall comes back, on that device and no other, with the note open.
  await expect(host(page).locator(".wall")).toBeVisible();
  await expect(w.locator('.dev[data-id="ip15"]')).toBeVisible();
  await expect(w.locator(".dev:not([hidden])")).toHaveCount(1);
  await expect(host(page).locator(".card.detail")).toBeVisible();
  await expect(host(page).locator(".card.detail")).toContainText("Only wrong on the phone");

  // And one frame loads, not fourteen. The device is chosen before the wall is
  // built, so the other thirteen figures are hidden from the first paint and
  // their lazy frames never begin — pressing one annotation's row used to open
  // fourteen copies of the prototype, which on a real application is not a slow
  // wall but a tab that gives up.
  const frames = await page.evaluate(() => {
    const w = document.getElementById("annot-host").shadowRoot.querySelector(".wall");
    const all = [...w.querySelectorAll("iframe")];
    const loaded = all.filter((f) => {
      try {
        return !!f.contentDocument?.body?.children.length;
      } catch {
        return true; // cross-origin means it loaded
      }
    });
    return { total: all.length, loaded: loaded.length };
  });
  expect(frames.total).toBeGreaterThan(1);
  expect(frames.loaded).toBe(1);

  // The way back to all of them is offered from that first paint, not only
  // once a device has been singled out by hand.
  await expect(w.locator('[data-act="all"]')).toBeVisible();
  await w.locator('[data-act="all"]').click();
  await expect(w.locator(".dev:not([hidden])").first()).toBeVisible();
  expect(await w.locator(".dev:not([hidden])").count()).toBeGreaterThan(1);
});
