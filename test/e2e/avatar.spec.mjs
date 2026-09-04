// Avatars are DiceBear's "Glyphs" style, rendered from the vendored definition.
// Generated from the name, locally. No network call, ever.

import { test, expect } from "../fixtures.mjs";

const host = (p) => p.locator("#bmq-host");

test("the same name always draws the same avatar, a different one does not", async ({ openPopup, seed }) => {
  await seed();
  const popup = await openPopup();

  const drawn = await popup.evaluate(() => {
    const svg = (n) => BMQAvatar.avatarSvg(n);
    // The label echoes what was typed, and ids are namespaced per avatar; what
    // must be stable is which artwork and colour a name lands on.
    const drawing = (n) => JSON.stringify(BMQAvatar.pick(n));
    return {
      stable: svg("Rajin") === svg("Rajin"),
      caseAndSpaceInsensitive: drawing("Rajin") === drawing("  rajin "),
      differs: drawing("Rajin") !== drawing("Ada"),
      picks: [BMQAvatar.pick("Rajin"), BMQAvatar.pick("Ada Lovelace")],
      // Every draw comes from the vendored definition, nothing invented.
      variants: Object.keys(BMQGlyphsDefinition.components.shape.variants).length,
      palette: BMQGlyphsDefinition.colors.glyph.values,
      // Nothing typed can escape the SVG.
      escaped: svg('<img src=x onerror=alert(1)>').includes("<img"),
      // Two avatars in one document must not share mask ids.
      uniqueIds: svg("Rajin").match(/id="([^"]+)"/)[1] !== svg("Ada").match(/id="([^"]+)"/)[1],
    };
  });

  expect(drawn.stable).toBe(true);
  expect(drawn.caseAndSpaceInsensitive).toBe(true);
  expect(drawn.differs).toBe(true);
  expect(drawn.escaped).toBe(false);
  expect(drawn.uniqueIds).toBe(true);

  // The style ships 35 shapes and 7 colours; a pick is always one of each.
  expect(drawn.variants).toBe(35);
  for (const p of drawn.picks) {
    expect(drawn.palette).toContain(p.color);
    expect(p.variant).toMatch(/^variant\d{2}$/);
  }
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
  // The Glyphs artwork: a tinted ground, a glyph, and the shoulder silhouette.
  await expect(avatar.locator("ellipse")).toHaveCount(2);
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
  await expect(host(page).locator(".fab")).toBeVisible();

  expect(offsite).toEqual([]);
});
