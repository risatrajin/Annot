// How the overlay behaves between states: what can be reached, what can be
// pressed, and what stays out of the way.

import { test, expect } from "../fixtures.mjs";

const host = (p) => p.locator("#bmq-host");

async function addNote(page, target, title) {
  const rows = host(page).locator(".panel .item");
  const before = await rows.count();
  await page.locator(target).click();
  await host(page).locator(".card #t").fill(title);
  await host(page).locator('.card [data-act="add"]').click();
  await expect(rows).toHaveCount(before + 1);
}

test("the bar moves out from under the panel, and the chip stays clickable", async ({ demo, seed }) => {
  await seed();
  const page = await demo();
  await addNote(page, '[data-testid="hero-heading"]', "One");

  // The panel is open: the bar has to be clear of it, and the point where the
  // notes chip is has to be the notes chip — it used to be "Clear list".
  const onChip = await page.evaluate(() => {
    const r = document.getElementById("bmq-host").shadowRoot;
    const c = r.querySelector('.bar [data-act="panel"]').getBoundingClientRect();
    const top = r.elementFromPoint(c.x + c.width / 2, c.y + c.height / 2);
    return top?.closest('[data-act="panel"]') ? "the chip" : "covered by " + (top?.className || top?.tagName);
  });
  expect(onChip).toBe("the chip");

  const bar = await host(page).locator(".bar").boundingBox();
  const panel = await host(page).locator(".panel").boundingBox();
  expect(bar.x + bar.width).toBeLessThanOrEqual(panel.x + 1);

  // And clicking it closes the panel, which puts the bar back in the middle.
  await host(page).locator('.bar [data-act="panel"]').click();
  await expect(host(page).locator(".panel")).toHaveCount(0);
  const middle = await host(page).locator(".bar").boundingBox();
  expect(Math.abs(middle.x + middle.width / 2 - 1280 / 2)).toBeLessThan(2);
});

test("a note can be opened from the list with a keyboard", async ({ demo, seed }) => {
  await seed();
  const page = await demo();
  await addNote(page, '[data-testid="hero-heading"]', "Headline is too long");

  const open = host(page).locator(".panel .item .open");
  await expect(open).toHaveJSProperty("tagName", "BUTTON");
  await open.focus();
  await page.keyboard.press("Enter");
  await expect(host(page).locator(".card h4")).toHaveText("#1 Headline is too long");
});

test("focus is BMQ's, not Chrome's", async ({ demo, seed }) => {
  await seed();
  const page = await demo();
  await page.locator('[data-testid="hero-heading"]').click();

  const ring = await page.evaluate(() => {
    const r = document.getElementById("bmq-host").shadowRoot;
    const n = r.querySelector('.card [data-act="add"]');
    n.focus();
    const c = getComputedStyle(n);
    return { style: c.outlineStyle, width: c.outlineWidth, color: c.outlineColor, halo: c.boxShadow };
  });
  expect(ring.style).toBe("solid");
  expect(ring.width).toBe("2px");
  expect(ring.color).toBe("rgb(14, 15, 12)");
  expect(ring.halo).toContain("rgba(159, 232, 112");
});

test("a toast keeps clear of the panel", async ({ demo, seed }) => {
  await seed();
  const page = await demo();
  await addNote(page, '[data-testid="hero-heading"]', "One");
  await addNote(page, "#pricing-copy", "Two");

  const toast = host(page).locator(".toast");
  await expect(toast).toBeVisible();
  const box = await toast.boundingBox();
  const panel = await host(page).locator(".panel").boundingBox();
  expect(box.x + box.width).toBeLessThanOrEqual(panel.x + 1);
});
