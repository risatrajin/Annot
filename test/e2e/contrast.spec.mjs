// Every piece of text in the overlay, against the background it is actually
// drawn on, at WCAG AA.
//
// Read off the live DOM rather than out of the stylesheet: most rules set a
// colour and inherit their ground, so a static reading of the CSS cannot say
// what any of them sit on. This walks up from each text node until it finds an
// opaque background, which is what a reader's eye does.

import { test, expect } from "../fixtures.mjs";

const host = (p) => p.locator("#annot-host");

/** In the page, because it has to resolve computed styles. */
const MEASURE = `(root) => {
  const rgb = (s) => (s.match(/[\\d.]+/g) || []).map(Number);
  const lum = ([r, g, b]) => {
    const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
    return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
  };
  const over = (fg, bg) => fg.length < 4 || fg[3] === 1 ? fg.slice(0, 3)
    : [0, 1, 2].map((i) => fg[i] * fg[3] + bg[i] * (1 - fg[3]));
  const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

  /** The first opaque thing behind this element, blending anything sheer on top. */
  const ground = (el) => {
    const stack = [];
    for (let n = el; n; n = n.parentElement || n.getRootNode()?.host) {
      if (n.nodeType !== 1) continue;
      const c = rgb(getComputedStyle(n).backgroundColor);
      if (!c.length) continue;
      const a = c.length > 3 ? c[3] : 1;
      if (a === 0) continue;
      stack.push(c);
      if (a === 1) break;
    }
    // The page behind the overlay is whatever it is; the demo page is white.
    let base = [255, 255, 255];
    for (const c of stack.reverse()) base = over(c, base);
    return base;
  };

  const out = [];
  const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  for (let t = walk.nextNode(); t; t = walk.nextNode()) {
    const said = t.nodeValue.trim();
    if (!said) continue;
    const el = t.parentElement;
    if (!el || !el.getClientRects().length) continue;
    const s = getComputedStyle(el);
    if (s.visibility === "hidden" || s.opacity === "0") continue;
    // WCAG 1.4.3 exempts text that is part of an inactive control. A disabled
    // Send has to *look* disabled, and darkening it until it passes would make
    // it look pressable — which is a worse answer to the same question.
    if (el.closest("[disabled], [aria-disabled='true']")) continue;
    const fg = rgb(s.color);
    // Text drawn in nothing is not text: the row's checkbox keeps its tick in
    // the markup and shows it by colouring it in when the row is ticked.
    if (fg.length > 3 && fg[3] === 0) continue;
    const bg = ground(el);
    const size = parseFloat(s.fontSize);
    const weight = Number(s.fontWeight) || 400;
    // WCAG's "large text" is 18.66px bold or 24px, and takes 3:1.
    const large = size >= 24 || (size >= 18.66 && weight >= 700);
    out.push({
      text: said.slice(0, 40),
      where: (el.className && typeof el.className === "string" ? "." + el.className.split(" ").join(".") : el.tagName).slice(0, 46),
      colour: s.color, on: \`rgb(\${bg.map(Math.round).join(", ")})\`,
      size, weight, large,
      ratio: Math.round(ratio(over(fg, bg), bg) * 100) / 100,
      needs: large ? 3 : 4.5,
    });
  }
  return out;
}`;

const measure = (page, sel) =>
  page.evaluate(
    ([code, s]) => new Function("return " + code)()(document.getElementById("annot-host").shadowRoot.querySelector(s)),
    [MEASURE, sel],
  );

/** Anything the overlay draws that a reader has to be able to read. */
async function check(page, sel, label) {
  const rows = await measure(page, sel);
  expect(rows.length, `${label} had no text to measure`).toBeGreaterThan(0);
  const failing = rows.filter((r) => r.ratio < r.needs);
  const said = failing
    .map((r) => `  ${r.ratio}:1 (needs ${r.needs}) ${r.colour} on ${r.on} — ${r.where} “${r.text}”`)
    .join("\n");
  expect(failing, `${label}:\n${said}`).toEqual([]);
  return rows.length;
}

test("every word in the bar, the panel and a note card passes AA", async ({ demo, seed }) => {
  await seed();
  const page = await demo();

  let measured = await check(page, ".bar", "the bar");

  await page.locator('[data-testid="hero-heading"]').click();
  await host(page).locator(".card #t").fill("Headline is too long\nTwo lines at most.");
  measured += await check(page, ".card", "the composer");
  await host(page).locator('.card [data-act="add"]').click();
  await expect(host(page).locator(".card")).toHaveCount(0);

  measured += await check(page, ".panel", "the panel");

  await host(page).locator(".panel .note-row .open").click();
  await expect(host(page).locator(".card.detail")).toBeVisible();
  measured += await check(page, ".card.detail", "a note's card");
  await host(page).locator('.card [data-act="close"]').click();

  // Only a floor, so a selector that stopped matching cannot pass as a clean run.
  expect(measured, "nothing was measured").toBeGreaterThan(15);
});

test("every word in Settings, the history and a hint passes AA", async ({ demo, seed }) => {
  await seed();
  const page = await demo();

  await host(page).locator('.bar [data-act="feedback"]').click();
  await host(page).locator('.panel [data-act="settings"]').click();
  await expect(host(page).locator(".modal")).toBeVisible();
  // Every tab, because a pane that is not showing has not been built — and an
  // unreadable word on the one nobody checked is still an unreadable word.
  await check(page, ".modal", "Settings");
  for (const tab of ["reports", "connection", "forget"]) {
    await host(page).locator(`.modal .tab[data-tab="${tab}"]`).click();
    await check(page, ".modal", `Settings → ${tab}`);
  }
  await host(page).locator('.modal [data-act="close"]').click();

  await host(page).locator('.panel [data-act="history"]').click();
  await expect(host(page).locator(".modal")).toBeVisible();
  await check(page, ".modal", "the history");
  await host(page).locator('.modal [data-act="close"]').click();

  // The empty list, which is its own piece of copy on its own ground.
  await check(page, ".panel", "the panel with nothing in it");
});

test("the device wall and its dropdown pass AA on their dark ground", async ({ demo, seed }) => {
  await seed();
  const page = await demo();
  await host(page).locator('.bar [data-act="mobile"]').click();
  await host(page).locator(".wall").waitFor();
  await check(page, ".wall-top", "the wall's header");

  await host(page).locator('.wall [data-act="picks"]').click();
  await expect(host(page).locator(".picks")).toBeVisible();
  await check(page, ".picks", "the device dropdown");
});
