// The picture a note is written with: the element lit, the rest of the page
// dimmed around it. What is photographed has to be on screen and framed where
// it actually is when the shutter goes, not where it was when the reviewer
// first clicked.

import { test, expect } from "../fixtures.mjs";

const host = (p) => p.locator("#bmq-host");

/**
 * The brightest pixel in a band of the picture. Undimmed white comes back at
 * about 255; the same white under the dim at about 140.
 */
async function brightness(page, dataUrl) {
  return page.evaluate(async (src) => {
    const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = src; });
    const c = document.createElement("canvas");
    c.width = img.width; c.height = img.height;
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

const noteOf = (worker) => worker.evaluate(() => chrome.storage.local.get(null).then((a) => a[Object.keys(a).find((k) => k.startsWith("notes:"))][0]));

async function write(page, target, title) {
  await page.locator(target).click();
  await host(page).locator(".card #t").fill(title);
  await host(page).locator('.card [data-act="add"]').click();
  await expect(host(page).locator(".panel .item")).toHaveCount(1);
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

test("an element below the fold is scrolled to, photographed, and the page put back", async ({ demo, seed, worker }) => {
  await seed();
  const page = await demo();
  await expect.poll(() => page.evaluate(() => scrollY)).toBe(0);

  // #closing-copy is off the bottom of the page: Chrome can only photograph
  // what is on screen, so BMQ has to go there and come back.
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
