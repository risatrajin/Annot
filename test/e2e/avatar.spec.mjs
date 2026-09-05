// Avatars are DiceBear's "Glyphs" style, rendered from the vendored definition.
// Generated from the name, locally. No network call, ever.

import { test, expect } from "../fixtures.mjs";

const host = (p) => p.locator("#bmq-host");

test("the same name always draws the same avatar, a different one does not", async ({ demo, seed }) => {
  await seed();
  const page = await demo();
  const av = page.locator("#bmq-host #barAv svg");

  // The bar carries the reviewer's avatar.
  await expect(av).toHaveAttribute("aria-label", "Test Reviewer");
  const first = await av.innerHTML();

  // Renaming from Settings redraws it; renaming back brings the same one back.
  const rename = async (name) => {
    await page.locator('#bmq-host [data-act="settings"]').click();
    await page.locator("#bmq-host #setName").fill(name);
    await page.locator('#bmq-host [data-act="save"]').click();
    await expect(page.locator("#bmq-host .modal")).toHaveCount(0);
  };

  await rename("Ada Lovelace");
  await expect(page.locator("#bmq-host #barName")).toHaveText("Ada Lovelace");
  const ada = await av.innerHTML();
  expect(ada).not.toBe(first);

  await rename("Test Reviewer");
  expect(await av.innerHTML()).toBe(first);
});

test("the name modal previews the avatar as you type", async ({ context, fake, seed }) => {
  await seed({ replace: true, sync: {} });
  const page = context.pages()[0] ?? (await context.newPage());
  await page.goto(fake.demoUrl);

  const modal = host(page).locator(".modal");
  await expect(modal.locator("#avName")).toHaveText("Your avatar");

  await modal.locator("#who").fill("Rajin");
  await expect(modal.locator("#avName")).toHaveText("Rajin");
  await expect(modal.locator("#avPreview svg")).toBeVisible();
  const rajin = await modal.locator("#avPreview svg").innerHTML();

  await modal.locator("#who").fill("Ada");
  await expect(modal.locator("#avName")).toHaveText("Ada");
  const ada = await modal.locator("#avPreview svg").innerHTML();
  expect(ada).not.toBe(rajin);

  // Back to the first name, and the first avatar comes back unchanged.
  await modal.locator("#who").fill("Rajin");
  expect(await modal.locator("#avPreview svg").innerHTML()).toBe(rajin);
});

test("a note's detail card carries its author's avatar", async ({ demo, seed }) => {
  await seed();
  const page = await demo();

  await page.locator('[data-testid="hero-heading"]').click();
  await host(page).locator(".card #t").fill("Headline is too long");
  await host(page).locator('.card [data-act="add"]').click();
  await expect(host(page).locator(".panel .item")).toHaveCount(1);

  await host(page).locator(".marker").first().click();
  const avatar = host(page).locator(".card .av svg");
  await expect(avatar).toBeVisible();
  await expect(avatar).toHaveAttribute("aria-label", "Test Reviewer");
  // The Glyphs artwork: the glyph and the shoulder silhouette.
  await expect(avatar.locator("ellipse")).toHaveCount(2);

  // The style's white ground is dropped: on the bar's dark chip it read as a
  // white ring. The mask needs its own white rect, so that one stays.
  const grounds = await avatar.evaluate((svg) => {
    const drawing = svg.querySelector("g[mask]");
    return {
      inDrawing: [...drawing.querySelectorAll('path[fill="white"]')].length,
      inMask: [...svg.querySelectorAll('mask path[fill="white"]')].length,
    };
  });
  expect(grounds.inDrawing).toBe(0);
  expect(grounds.inMask).toBeGreaterThan(0);
});

test("drawing an avatar makes no network request", async ({ context, fake, seed }) => {
  await seed({ replace: true, sync: {} });
  const page = context.pages()[0] ?? (await context.newPage());

  const offsite = [];
  page.on("request", (r) => { if (!r.url().startsWith(fake.url) && !r.url().startsWith("chrome-extension://")) offsite.push(r.url()); });

  await page.goto(fake.demoUrl);
  await host(page).locator("#who").fill("Rajin");
  await expect(host(page).locator("#avPreview svg")).toBeVisible();
  await host(page).locator("#who").press("Enter");
  await expect(host(page).locator(".bar")).toBeVisible();

  expect(offsite).toEqual([]);
});
