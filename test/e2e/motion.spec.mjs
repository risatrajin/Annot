// Motion: one easing curve and two durations, and all of it off when the
// reviewer has asked for less of it.

import { test, expect } from "../fixtures.mjs";
import { readFile } from "node:fs/promises";

const host = (p) => p.locator("#annot-host");

test("the stylesheet has one curve and two durations, named once", async () => {
  const css = await readFile("extension/styles.js", "utf8");
  const body = css.slice(css.indexOf("const css = `"), css.lastIndexOf("`;"));

  // Every duration is one of the two custom properties. The exception is the
  // mic's pulse, which is a breathing loop rather than a transition and cannot
  // be either of them.
  // Past the line that declares them, which is where the numbers live.
  const after = body.slice(body.indexOf("\n", body.indexOf("--annot-slow")));
  const times = [...after.matchAll(/[ (]([0-9]*\.?[0-9]+m?s)\b/g)].map((m) => m[1]);
  expect(
    times.filter((t) => t !== "1.2s"),
    `literal durations left: ${times.join(", ")}`,
  ).toEqual([]);

  // And one curve, declared once and used by name everywhere else.
  const curves = [...body.matchAll(/cubic-bezier\([^)]*\)|(?<![-\w])ease(?:-in|-out|-in-out)?(?![-\w(])/g)].map(
    (m) => m[0],
  );
  expect(curves, `curves in the stylesheet: ${curves.join(", ")}`).toEqual(["cubic-bezier(.22,.9,.3,1)"]);

  expect(body).toContain("--annot-fast: 120ms");
  expect(body).toContain("--annot-slow: 200ms");
});

test("what the browser actually computes is one curve and two durations", async ({ demo, seed }) => {
  await seed();
  const page = await demo();
  await page.locator('[data-testid="hero-heading"]').click();
  await host(page).locator(".card #t").fill("A note, so there is a panel and a marker to look at");
  await host(page).locator('.card [data-act="add"]').click();
  await expect(host(page).locator(".panel")).toBeVisible();

  const seen = await page.evaluate(() => {
    const root = document.getElementById("annot-host").shadowRoot;
    const times = new Set();
    const curves = new Set();
    for (const el of root.querySelectorAll("*")) {
      const s = getComputedStyle(el);
      // Paired by position: a browser reports a timing function for every
      // slot whether or not that slot has a duration, so the ones belonging to
      // a zero duration are the page's defaults and say nothing about us.
      for (const [dur, fn] of [
        [s.transitionDuration, s.transitionTimingFunction],
        [s.animationDuration, s.animationTimingFunction],
      ]) {
        // Split on the commas between values, not the ones inside
        // cubic-bezier(0.22, 0.9, 0.3, 1).
        const parts = (v) => v.split(/,\s*(?![^(]*\))/);
        const ds = parts(dur);
        const fs = parts(fn);
        ds.forEach((d, i) => {
          if (d && d !== "0s") {
            times.add(d);
            curves.add(fs[i] ?? fs[0]);
          }
        });
      }
    }
    return { times: [...times].sort(), curves: [...curves].sort() };
  });

  // 1.2s is the mic's pulse, which is only on while a recording is running.
  expect(seen.times.filter((t) => t !== "1.2s")).toEqual(["0.12s", "0.2s"]);
  expect(seen.curves, `curves the browser computed: ${seen.curves.join(" | ")}`).toEqual([
    "cubic-bezier(0.22, 0.9, 0.3, 1)",
  ]);
});

test("with reduced motion nothing in the overlay animates or transitions", async ({ context, fake, seed }) => {
  await seed();
  const page = await context.newPage();
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto(fake.demoUrl);
  await host(page).locator(".bar").waitFor();

  await page.locator('[data-testid="hero-heading"]').click();
  await host(page).locator(".card #t").fill("Still nothing moves");
  await host(page).locator('.card [data-act="add"]').click();
  await expect(host(page).locator(".panel")).toBeVisible();

  const moving = await page.evaluate(() => {
    const root = document.getElementById("annot-host").shadowRoot;
    const out = [];
    for (const el of root.querySelectorAll("*")) {
      const s = getComputedStyle(el);
      const any = (v) => v.split(", ").some((x) => x !== "0s");
      if (any(s.transitionDuration) || (s.animationName !== "none" && any(s.animationDuration))) {
        out.push(`${el.className || el.tagName}: ${s.animationName} ${s.animationDuration} / ${s.transitionDuration}`);
      }
    }
    return out;
  });
  expect(moving, `still moving:\n${moving.join("\n")}`).toEqual([]);
  await page.close();
});
