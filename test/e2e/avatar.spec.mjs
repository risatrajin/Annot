// Avatars are generated from the name, locally. No network call, ever.

import { test, expect } from "../fixtures.mjs";

const host = (p) => p.locator("#bmq-host");

test("the same name always draws the same avatar, a different one does not", async ({ openPopup, seed }) => {
  await seed();
  const popup = await openPopup();

  const drawn = await popup.evaluate(() => {
    const svg = (n) => BMQAvatar.avatarSvg(n);
    // The label echoes what was typed; the drawing is what must be stable.
    const drawing = (n) => svg(n).replace(/aria-label="[^"]*"/, "");
    return {
      stable: svg("Rajin") === svg("Rajin"),
      caseAndSpaceInsensitive: drawing("Rajin") === drawing("  rajin "),
      differs: drawing("Rajin") !== drawing("Ada"),
      // Two people whose names start the same still get told apart.
      sameLetterDiffers: drawing("Rajin") !== drawing("Rosa"),
      glyphs: [BMQAvatar.glyph("Rajin"), BMQAvatar.glyph("ada lovelace"), BMQAvatar.glyph(""), BMQAvatar.glyph("চন্দ্র")],
      // Nothing typed can escape the SVG.
      escaped: svg('<img src=x onerror=alert(1)>').includes("<img"),
    };
  });

  expect(drawn.stable).toBe(true);
  expect(drawn.caseAndSpaceInsensitive).toBe(true);
  expect(drawn.differs).toBe(true);
  expect(drawn.sameLetterDiffers).toBe(true);
  expect(drawn.glyphs).toEqual(["R", "A", "?", "\u099A"]);
  expect(drawn.escaped).toBe(false);
});

test("the name modal previews the avatar as you type", async ({ context, fake, seed }) => {
  await seed({ replace: true, sync: {} });
  const page = context.pages()[0] ?? (await context.newPage());
  await page.goto(fake.demoUrl);

  const modal = host(page).locator(".modal");
  await expect(modal.locator("#avName")).toHaveText("Your avatar");

  await modal.locator("#who").fill("Rajin");
  await expect(modal.locator("#avName")).toHaveText("Rajin");
  const rajin = await modal.locator("#avPreview svg").innerHTML();
  expect(await modal.locator("#avPreview text").textContent()).toBe("R");

  await modal.locator("#who").fill("Ada");
  await expect(modal.locator("#avPreview text")).toHaveText("A");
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
  await expect(avatar.locator("text")).toHaveText("T"); // Test Reviewer
  await expect(avatar).toHaveAttribute("aria-label", "Test Reviewer");
});

test("drawing an avatar makes no network request", async ({ context, fake, seed }) => {
  await seed({ replace: true, sync: {} });
  const page = context.pages()[0] ?? (await context.newPage());

  const offsite = [];
  page.on("request", (r) => { if (!r.url().startsWith(fake.url) && !r.url().startsWith("chrome-extension://")) offsite.push(r.url()); });

  await page.goto(fake.demoUrl);
  await host(page).locator("#who").fill("Rajin");
  await expect(host(page).locator("#avPreview text")).toHaveText("R");
  await host(page).locator("#who").press("Enter");
  await expect(host(page).locator(".fab")).toBeVisible();

  expect(offsite).toEqual([]);
});
