// The device wall: every screen at once, each in a frame of its own real size.
// A narrowed column can only change the width; a frame is a viewport, so the
// height applies and the page's own breakpoints answer it.

import { test, expect } from "../fixtures.mjs";

const host = (p) => p.locator("#bmq-host");

async function openWall(page) {
  // Mobile is the wall: one press, every screen.
  await host(page).locator('.bar [data-act="mobile"]').click();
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

test("the bar stays in front of the wall, and the panel still opens", async ({ demo, seed }) => {
  await seed();
  const page = await demo();
  await openWall(page);

  // The wall is a view, not a takeover: BMQ's own furniture stays on top.
  await expect(host(page).locator(".bar")).toBeVisible();
  const onBar = await page.evaluate(() => {
    const r = document.getElementById("bmq-host").shadowRoot;
    const c = r.querySelector('.bar [data-act="panel"]').getBoundingClientRect();
    const top = r.elementFromPoint(c.x + c.width / 2, c.y + c.height / 2);
    return top?.closest('[data-act="panel"]') ? "the chip" : "covered by " + (top?.className || top?.tagName);
  });
  expect(onBar).toBe("the chip");

  await host(page).locator('.bar [data-act="panel"]').click();
  await expect(host(page).locator(".panel")).toBeVisible();
});

test("a note can be written inside a device frame", async ({ demo, seed, worker }) => {
  await seed();
  const page = await demo();
  await openWall(page);
  await page.waitForTimeout(800);

  // The demo page has an embed of its own, so a device frame is one whose
  // parent is the page itself.
  const frame = page.frames().find((f) => f.parentFrame() === page.mainFrame() && !f.url().includes("embedded"));
  // Dispatched rather than pointed: Playwright hit-tests a frame that lives
  // inside a shadow root as if the host covered it. A real pointer does reach
  // it, which is what the listeners below are for.
  const at = (type) => frame.evaluate((t) => {
    const n = document.querySelector('[data-testid="hero-heading"]');
    const r = n.getBoundingClientRect();
    n.dispatchEvent(new MouseEvent(t, { bubbles: true, composed: true, clientX: r.left + 5, clientY: r.top + 5 }));
  }, type);

  await at("mousemove");
  // The highlight follows into the frame, and says which device it is over.
  await expect(host(page).locator(".hover .tag")).toContainText("Galaxy Z Fold, closed");
  await expect(host(page).locator(".hover")).toHaveClass(/fixed/);

  await at("click");
  const card = host(page).locator(".card");
  await expect(card).toBeVisible();
  await expect(card.locator(".ctx")).toContainText("Heading");
  await card.locator("#t").fill("Cramped on the fold");
  await card.locator('[data-act="add"]').click();
  await expect(host(page).locator(".panel .item")).toHaveCount(1);

  // The note remembers the screen it was written on.
  const saved = await worker.evaluate(() => chrome.storage.local.get(null).then((all) => all[Object.keys(all).find((k) => k.startsWith("notes:"))]));
  expect(saved[0].device).toBe("Galaxy Z Fold, closed 344×882");
  expect(saved[0].meta.viewport).toBe("344x882 Galaxy Z Fold, closed (device frame)");
  expect(saved[0].screenshot.startsWith("data:image/jpeg")).toBe(true);
  await expect(host(page).locator(".panel .item .pill.where").first()).toHaveText("Galaxy Z Fold, closed 344×882");
});

test("the devices are chosen from the wall's own dropdown", async ({ demo, seed, worker }) => {
  await seed();
  const page = await demo();
  const wall = await openWall(page);

  await expect(wall.locator('[data-act="picks"]')).toContainText("All 10 devices");
  await wall.locator('[data-act="picks"]').click();
  const picks = host(page).locator(".picks");
  await expect(picks.locator(".size")).toHaveCount(10);

  // The list scrolls inside the dropdown rather than running off the screen.
  const fits = await picks.evaluate((n) => {
    const list = n.querySelector(".picks-list");
    return { scrolls: list.scrollHeight > list.clientHeight + 1, inWindow: n.getBoundingClientRect().bottom <= innerHeight + 1 };
  });
  expect(fits).toEqual({ scrolls: true, inWindow: true });

  // Turning one off takes its frame off the wall, and is remembered.
  await picks.locator('.size[data-w="744"]').click();
  await expect(picks.locator('.size[data-w="744"]')).toHaveAttribute("aria-checked", "false");
  // A row is a checkbox, and its name stays readable whether it is on or off.
  const ink = await picks.locator('.size[data-w="744"] .nm').evaluate((n) => getComputedStyle(n).color);
  const lit = await picks.locator('.size[data-w="360"] .nm').evaluate((n) => getComputedStyle(n).color);
  expect(lit).toBe("rgb(244, 244, 244)");
  expect(ink).not.toBe(lit);
  await expect(picks.locator('.size[data-w="360"] .box')).toBeVisible();
  await expect(wall.locator('[data-act="picks"]')).toContainText("9 of 10 devices");
  await expect(wall.locator('.dev[data-w="744"]')).toBeHidden();
  await expect(wall.locator(".dev:visible")).toHaveCount(9);

  const saved = (await worker.evaluate(() => chrome.storage.sync.get("prefs"))).prefs;
  expect(saved.viewport.devices).not.toContain(744);

  await picks.locator('[data-act="pick-all"]').click();
  await expect(wall.locator(".dev:visible")).toHaveCount(10);
});

test("desktop closes the wall, and mobile opens it again", async ({ demo, seed }) => {
  await seed();
  const page = await demo();
  await openWall(page);
  await expect(host(page).locator('.bar [data-act="mobile"]')).toHaveAttribute("aria-pressed", "true");

  await host(page).locator('.bar [data-act="desktop"]').click();
  await expect(host(page).locator(".wall")).toHaveCount(0);
  await expect(host(page).locator('.bar [data-act="desktop"]')).toHaveAttribute("aria-pressed", "true");

  // Nothing was left on the page: the document was never narrowed to begin with.
  expect(await page.evaluate(() => document.documentElement.className)).toBe("");
  await host(page).locator('.bar [data-act="mobile"]').click();
  await expect(host(page).locator(".wall")).toBeVisible();
});
