// Avatars are DiceBear's "Loops" style, rendered from the vendored definition.
// Generated from the name, locally. No network call, ever.

import { test, expect, openSettings } from "../fixtures.mjs";

const host = (p) => p.locator("#annot-host");

test("the same name always draws the same avatar, a different one does not", async ({ demo, seed }) => {
  await seed();
  const page = await demo();
  // Settings is where the reviewer's own avatar is shown; the bar carries none.
  const av = page.locator("#annot-host #setAv svg");
  await openSettings(page);
  await expect(av).toHaveAttribute("aria-label", "Test Reviewer");
  const first = await av.innerHTML();

  // Renaming from Settings redraws it; renaming back brings the same one back.
  // Settings saves the name when the field is left; there is no Save button.
  // The field saves when it is left; there is no Save button, and the avatar
  // beside it redraws as the name is typed.
  const rename = async (name) => {
    await page.locator("#annot-host #setName").fill(name);
    await page.locator("#annot-host #setName").blur();
    await expect(av).toHaveAttribute("aria-label", name);
  };

  await rename("Ada Lovelace");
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
  await expect(host(page).locator(".panel .note-row")).toHaveCount(1);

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
  expect(art.tiles).toBe(9);
});

test("drawing an avatar makes no network request", async ({ context, fake, seed }) => {
  await seed({ replace: true, sync: {} });
  const page = context.pages()[0] ?? (await context.newPage());

  const offsite = [];
  page.on("request", (r) => {
    if (!r.url().startsWith(fake.url) && !r.url().startsWith("chrome-extension://")) offsite.push(r.url());
  });

  await page.goto(fake.demoUrl);
  await host(page).locator("#who").fill("Rajin");
  await expect(host(page).locator("#avPreview svg")).toBeVisible();
  await host(page).locator("#who").press("Enter");
  await expect(host(page).locator(".bar")).toBeVisible();

  expect(offsite).toEqual([]);
});

test("avatars are duotone in the design system's colours, and still", async ({ demo, seed }) => {
  await seed();
  const page = await demo();
  await openSettings(page);
  await expect(page.locator("#annot-host #setAv svg")).toBeVisible();

  const drawn = await page.evaluate(() => {
    const svg = document.getElementById("annot-host").shadowRoot.querySelector("#setAv svg");
    return {
      ground: svg.querySelector("rect").getAttribute("fill"),
      strokes: [...svg.querySelectorAll("path[stroke]")].map((p) => p.getAttribute("stroke")),
      rotations: [...svg.querySelectorAll("g[transform]")]
        .map((g) => g.getAttribute("transform"))
        .filter((t) => t.includes("rotate")),
      positions: [...svg.querySelectorAll("g[transform]")]
        .map((g) => (g.getAttribute("transform").match(/translate\([^)]*\)/) || [""])[0])
        .filter(Boolean),
      // The "default" pattern lays an overlay pass over a plain one, so it
      // draws each tile twice; "alt" draws them once.
      overlay: !!svg.querySelector('g[style*="overlay"]'),
      animated: svg.outerHTML.includes("@keyframes"),
      contrast: (() => {
        const lum = (h) => {
          const c = [1, 3, 5]
            .map((i) => parseInt(h.slice(i, i + 2), 16) / 255)
            .map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
          return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
        };
        const a = lum(svg.querySelector("rect").getAttribute("fill"));
        const b = lum(svg.querySelector("path[stroke]").getAttribute("stroke"));
        const [hi, lo] = [a, b].sort((x, y) => y - x);
        return (hi + 0.05) / (lo + 0.05);
      })(),
    };
  });

  // Nine cells, drawn once: the pattern that lays an overlay pass over a plain
  // one is ruled out, because blending the two colours makes a third.
  expect(drawn.overlay).toBe(false);
  expect(drawn.strokes).toHaveLength(9);
  expect(new Set(drawn.strokes).size).toBe(1);

  // Two tones, both from the design system, and readable against each other.
  const lime = ["#9fe870", "#c5edab", "#e2f6d5"];
  const ink = ["#0e0f0c", "#163300", "#054d28"];
  const tones = [drawn.ground.toLowerCase(), drawn.strokes[0].toLowerCase()];
  expect(tones.filter((t) => lime.includes(t))).toHaveLength(1);
  expect(tones.filter((t) => ink.includes(t))).toHaveLength(1);
  expect(drawn.contrast).toBeGreaterThan(4.5);

  // Nine cells, each turned on its own — that is what makes two names differ.
  // A turn of zero is left off as a no-op, so only the 90s appear here.
  expect(new Set(drawn.positions).size).toBe(9);
  expect(drawn.rotations.length).toBeGreaterThan(0);
  for (const t of drawn.rotations) expect(t).toContain("rotate(90 14 14)");

  // The style ships animation variants; an avatar in a toolbar sits still.
  expect(drawn.animated).toBe(false);
});
