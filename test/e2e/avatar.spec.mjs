// Avatars are DiceBear's "Loops" style, rendered from the vendored definition.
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
  // The Loops artwork: a coloured ground under a three-by-three grid of arcs.
  const art = await avatar.evaluate((svg) => ({
    ground: svg.querySelector("rect")?.getAttribute("fill"),
    tiles: svg.querySelectorAll("path[stroke]").length,
  }));
  expect(art.ground).toMatch(/^#[0-9a-f]{6}$/i);
  // Nine tiles, drawn twice by the "default" pattern and once by "alt".
  expect([9, 18]).toContain(art.tiles);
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

test("the style's own rules are followed: contrast, nine turns, and no motion", async ({ demo, seed }) => {
  await seed();
  const page = await demo();
  await expect(page.locator("#bmq-host #barAv svg")).toBeVisible();

  const drawn = await page.evaluate(() => {
    const svg = document.getElementById("bmq-host").shadowRoot.querySelector("#barAv svg");
    return {
      ground: svg.querySelector("rect").getAttribute("fill"),
      strokes: [...svg.querySelectorAll("path[stroke]")].map((p) => p.getAttribute("stroke")),
      rotations: [...svg.querySelectorAll("g[transform]")].map((g) => g.getAttribute("transform")).filter((t) => t.includes("rotate")),
      positions: [...svg.querySelectorAll("g[transform]")].map((g) => (g.getAttribute("transform").match(/translate\([^)]*\)/) || [""])[0]).filter(Boolean),
      // The "default" pattern lays an overlay pass over a plain one, so it
      // draws each tile twice; "alt" draws them once.
      overlay: !!svg.querySelector('g[style*="overlay"]'),
      animated: svg.outerHTML.includes("@keyframes"),
    };
  });

  const tiles = drawn.overlay ? 18 : 9;
  expect(drawn.strokes).toHaveLength(tiles);
  expect(new Set(drawn.strokes).size).toBe(1);
  expect(drawn.ground).toMatch(/^#[0-9a-f]{6}$/i);
  // Every background in the style is dark, so the readable line is white.
  expect(drawn.strokes[0].toLowerCase()).toBe("#ffffff");

  // Nine cells, each turned on its own — that is what makes two names differ.
  // A turn of zero is left off as a no-op, so only the 90s appear here.
  expect(new Set(drawn.positions).size).toBe(9);
  expect(drawn.rotations.length).toBeGreaterThan(0);
  for (const t of drawn.rotations) expect(t).toContain("rotate(90 14 14)");

  // The style ships animation variants; an avatar in a toolbar sits still.
  expect(drawn.animated).toBe(false);
});
