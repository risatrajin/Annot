// The picture a note is written with: the element lit, the rest of the page
// dimmed around it. What is photographed has to be on screen and framed where
// it actually is when the shutter goes, not where it was when the reviewer
// first clicked.

import { test, expect, openSettings } from "../fixtures.mjs";

const host = (p) => p.locator("#annot-host");

/**
 * The brightest pixel in a band of the picture. Undimmed white comes back at
 * about 255; the same white under the dim at about 140.
 */
async function brightness(page, dataUrl) {
  return page.evaluate(async (src) => {
    const img = await new Promise((res, rej) => {
      const i = new Image();
      i.onload = () => res(i);
      i.onerror = rej;
      i.src = src;
    });
    const c = document.createElement("canvas");
    c.width = img.width;
    c.height = img.height;
    const ctx = c.getContext("2d");
    ctx.drawImage(img, 0, 0);
    const brightest = (x, y, w, h) => {
      const d = ctx.getImageData(x, y, w, h).data;
      let top = 0;
      for (let i = 0; i < d.length; i += 4) top = Math.max(top, (d[i] + d[i + 1] + d[i + 2]) / 3);
      return top;
    };
    // How much of the picture is undimmed — the lit element — and how bright
    // the brightest thing outside the middle of it gets.
    const all = ctx.getImageData(0, 0, img.width, img.height).data;
    let lit = 0;
    for (let i = 0; i < all.length; i += 4) if ((all[i] + all[i + 1] + all[i + 2]) / 3 > 220) lit++;
    return {
      lit: lit / (img.width * img.height),
      corner: brightest(4, 4, Math.round(img.width * 0.35), 20),
      width: img.width,
    };
  }, dataUrl);
}

const noteOf = (worker) =>
  worker.evaluate(() =>
    chrome.storage.local.get(null).then((a) => a[Object.keys(a).find((k) => k.startsWith("notes:"))][0]),
  );

async function write(page, target, title) {
  await page.locator(target).click();
  await host(page).locator(".card #t").fill(title);
  await host(page).locator('.card [data-act="add"]').click();
  await expect(host(page).locator(".panel .note-row")).toHaveCount(1);
}

test("the element is lit and the rest of the page is dimmed around it", async ({ demo, seed, worker }) => {
  await seed();
  const page = await demo();
  await write(page, '[data-testid="hero-heading"]', "Headline is too long");

  const it = await noteOf(worker);
  const light = await brightness(page, it.screenshot);
  // The element is the page as it really is — a real area of it, not a line.
  expect(light.lit).toBeGreaterThan(0.02);
  // Everything around it is under the dim, so nothing there comes back white.
  expect(light.corner).toBeLessThan(190);
});

test("an element below the fold is scrolled to, photographed, and the page put back", async ({
  demo,
  seed,
  worker,
}) => {
  await seed();
  const page = await demo();
  await expect.poll(() => page.evaluate(() => scrollY)).toBe(0);

  // #closing-copy is off the bottom of the page: Chrome can only photograph
  // what is on screen, so Annot has to go there and come back.
  await page.locator("#closing-copy").scrollIntoViewIfNeeded();
  const where = await page.evaluate(() => scrollY);
  await write(page, "#closing-copy", "The last line reads oddly");

  // Back where the reviewer had it.
  expect(await page.evaluate(() => scrollY)).toBe(where);

  const it = await noteOf(worker);
  const light = await brightness(page, it.screenshot);
  expect(light.lit).toBeGreaterThan(0.02);
  expect(light.corner).toBeLessThan(190);
});

test("a retake lights the element too", async ({ demo, seed, worker }) => {
  await seed();
  const page = await demo();
  await write(page, "#pricing-copy", "Middle tier is wrong");

  await host(page).locator(".marker").first().click();
  await host(page).locator('.card [data-act="retake"]').click();
  await expect(host(page).locator(".card .d-shot .shots")).toHaveClass(/two/, { timeout: 15_000 });

  const it = await noteOf(worker);
  const light = await brightness(page, it.after);
  expect(light.lit).toBeGreaterThan(0.02);
  expect(light.corner).toBeLessThan(190);
});

test("the element sits on white, so it is found at a glance", async ({ demo, seed, worker }) => {
  await seed();
  const page = await demo();
  await page.locator('[data-testid="hero-cta"]').click();
  await host(page).locator(".card #t").fill("The button is too quiet");
  await host(page).locator('.card [data-act="add"]').click();
  await expect(host(page).locator(".panel .note-row")).toHaveCount(1);

  const saved = await worker.evaluate(() =>
    chrome.storage.local.get(null).then((all) => all[Object.keys(all).find((k) => k.startsWith("notes:"))]),
  );

  // Read the row through the middle of the picture. The button is the dark run
  // in it; what this is about is what sits on either side of that run.
  const row = await page.evaluate(async (url) => {
    const img = await new Promise((r) => {
      const i = new Image();
      i.onload = () => r(i);
      i.src = url;
    });
    const c = document.createElement("canvas");
    c.width = img.width;
    c.height = img.height;
    c.getContext("2d").drawImage(img, 0, 0);
    const px = c.getContext("2d").getImageData(0, Math.round(img.height / 2), img.width, 1).data;
    const lum = [];
    for (let i = 0; i < px.length; i += 4) lum.push((px[i] + px[i + 1] + px[i + 2]) / 3);
    return lum;
  }, saved[0].screenshot);

  // The button is the dark thing in that row — its own label is white, so it
  // is bracketed by the first and last dark pixel rather than being one run.
  const dark = row.map((v, i) => (v < 90 ? i : -1)).filter((i) => i >= 0);
  expect(dark.length).toBeGreaterThan(20);
  const left = dark[0],
    right = dark[dark.length - 1];
  expect(right - left).toBeGreaterThan(50);

  // Immediately outside it: white. The dim over this page is about 146, so
  // anything this bright is the ring and nothing else.
  expect(row[left - 4]).toBeGreaterThan(240);
  expect(row[right + 4]).toBeGreaterThan(240);

  // Further out, past the ring: the page, dimmed. Not white, not black.
  const out = row[left - 40];
  expect(out).toBeLessThan(200);
  expect(out).toBeGreaterThan(80);
});

test("how much page a picture holds is a setting, and every picture answers it", async ({ demo, seed, worker }) => {
  await seed();
  const page = await demo();

  /** Writes a note on the same small button and returns its picture's size. */
  const shoot = async (n) => {
    await page.locator('[data-testid="hero-cta"]').click();
    await host(page).locator(".card #t").fill(`Note ${n}`);
    await host(page).locator('.card [data-act="add"]').click();
    await expect(host(page).locator(".panel .note-row")).toHaveCount(n);
    const saved = await worker.evaluate(() =>
      chrome.storage.local.get(null).then((all) => all[Object.keys(all).find((k) => k.startsWith("notes:"))]),
    );
    return page.evaluate(
      (url) =>
        new Promise((r) => {
          const i = new Image();
          i.onload = () => r({ w: i.naturalWidth, h: i.naturalHeight });
          i.src = url;
        }),
      saved[n - 1].screenshot,
    );
  };

  const pick = async (crop) => {
    await openSettings(page, "reports");
    await host(page).locator("#setCrop").selectOption(crop);
    await host(page).locator('.modal [data-act="close"]').click();
  };

  // The default is what every note has always been taken with.
  await expect(host(page).locator(".panel .note-row")).toHaveCount(0);
  const context = await shoot(1);
  // Its marker is sitting on the button now, so the rest are written with the
  // markers out of the way. The capture hides the overlay either way.
  await host(page).locator('.panel [data-act="marks"]').click();

  await pick("tight");
  const tight = await shoot(2);
  // A 120px button comes out as a 120px button, rather than being padded up to
  // the minimum box the default keeps.
  expect(tight.w).toBeLessThan(context.w / 2);

  await pick("screen");
  const screen = await shoot(3);
  expect(screen.w).toBeGreaterThan(context.w);
  // The whole viewport, at the shape the window is.
  const view = await page.evaluate(() => ({ w: innerWidth, h: innerHeight }));
  expect(Math.abs(screen.w / screen.h - view.w / view.h)).toBeLessThan(0.05);

  // And it is kept in sync, so it follows the reviewer to their other machine.
  const saved = await worker.evaluate(() => chrome.storage.sync.get("prefs"));
  expect(saved.prefs.reports.crop).toBe("screen");
});
