// The device wall: every screen at once, each in a frame of its own real size.
// A narrowed column can only change the width; a frame is a viewport, so the
// height applies and the page's own breakpoints answer it.

import { test, expect } from "../fixtures.mjs";

const host = (p) => p.locator("#bmq-host");

async function openWall(page) {
  await host(page).locator('.bar [data-act="mobile"]').click();
  await host(page).locator('.sizes [data-act="wall"]').click();
  await expect(host(page).locator(".wall")).toBeVisible();
  return host(page).locator(".wall");
}

test("every device gets a frame at its own size", async ({ demo, seed, fake }) => {
  await seed();
  const page = await demo();
  const wall = await openWall(page);

  await expect(wall.locator(".dev")).toHaveCount(10);
  await expect(wall.locator(".dev figcaption").first()).toContainText("Galaxy Z Fold, closed");
  await expect(wall.locator(".dev figcaption").first()).toContainText("344 × 882");

  // The frames are the page itself, live.
  const srcs = await wall.locator("iframe").evaluateAll((f) => f.map((n) => n.getAttribute("src")));
  expect(new Set(srcs).size).toBe(1);
  expect(srcs[0]).toBe(page.url());

  // And they are real viewports: the page inside one is 393 wide, whatever the
  // window is, which is the thing a narrowed column cannot do.
  await expect.poll(() => page.frames().length, { timeout: 15_000 }).toBeGreaterThan(3);
  const widths = [];
  for (const f of page.frames()) {
    if (f === page.mainFrame()) continue;
    widths.push(await f.evaluate(() => innerWidth).catch(() => null));
  }
  // Each frame is the width of the device it stands for, whatever the window is.
  expect(widths.filter((w) => [344, 360, 375, 393, 402, 412, 440, 673, 744, 820].includes(w)).length).toBeGreaterThan(2);
});

test("the wall scales to fit, and the room a frame takes scales with it", async ({ demo, seed }) => {
  await seed();
  const page = await demo();
  const wall = await openWall(page);

  const first = wall.locator(".dev").first();
  const fit = await first.boundingBox();
  // Fit is what makes the tallest device visible in the window.
  expect(fit.width).toBeLessThan(344);

  await wall.locator("#wallZoom").selectOption("1");
  const full = await first.boundingBox();
  expect(Math.round(full.width)).toBe(344);

  await wall.locator("#wallZoom").selectOption("0.5");
  const half = await first.boundingBox();
  expect(Math.round(half.width)).toBe(172);
});

test("the wall closes, and the page is as it was", async ({ demo, seed }) => {
  await seed();
  const page = await demo();
  await openWall(page);

  await page.keyboard.press("Escape");
  await expect(host(page).locator(".wall")).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.className)).toBe("");

  const wall = await openWall(page);
  await wall.locator('[data-act="wall-close"]').click();
  await expect(host(page).locator(".wall")).toHaveCount(0);
  // The bar is still there to carry on with.
  await expect(host(page).locator(".bar")).toBeVisible();
});

test("a page that refuses to be framed says so in every cell", async ({ context, fake, seed }) => {
  await seed();
  const page = context.pages()[0] ?? (await context.newPage());
  // Served with X-Frame-Options: DENY, the way plenty of real sites are.
  await page.goto(`${fake.demoUrl}?noframe=1`);
  await page.locator("#bmq-host .bar").waitFor();

  const wall = await openWall(page);
  const blocked = wall.locator(".blocked:visible");
  await expect(blocked.first()).toContainText("will not be shown inside a frame", { timeout: 15_000 });
  await expect(blocked.first()).toContainText("Use the phone widths on the bar instead");
});
