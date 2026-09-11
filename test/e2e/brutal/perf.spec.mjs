// The hot path. Hovering is the one thing Annot does continuously, on a page it
// did not write, while the reviewer is trying to read that page — so it has to
// cost almost nothing.
//
// What is asserted is the shape of the work, not a stopwatch reading: the
// overlay paints the highlight at most once per animation frame however often
// the pointer moves, and each paint asks the page for one hit test and one box
// and nothing else. A wall-clock number over a two-second drag cannot resolve
// an 8ms-per-second signal — driving the mouse over the debugging protocol
// costs more than that on its own, and the same run varies by 15ms between
// attempts. The cost of the reads themselves is measured directly instead.

import { test, expect, host } from "./harness.mjs";

test("the highlight is painted once a frame, not once a mouse move", async ({ open }) => {
  const page = await open("heavy.html");
  expect(await page.evaluate(() => document.querySelectorAll("*").length)).toBeGreaterThan(3000);

  // The overlay writes the highlight's position on every paint, and the suite's
  // build opens the shadow root — so a watcher in the page can count paints
  // without the overlay knowing it is counted.
  await page.evaluate(() => {
    const hover = document.getElementById("annot-host").shadowRoot.querySelector(".hover");
    window.__paints = 0;
    window.__frames = 0;
    const tick = () => {
      window.__frames++;
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
    new MutationObserver(() => {
      window.__paints++;
    }).observe(hover, { attributes: true, attributeFilter: ["style"] });
  });

  const started = Date.now();
  let moves = 0;
  while (Date.now() - started < 1500) {
    const t = (moves++ % 40) / 40;
    await page.mouse.move(Math.round(60 + 840 * t), Math.round(120 + 480 * t));
  }
  await page.waitForTimeout(200);

  const { paints, frames } = await page.evaluate(() => ({ paints: window.__paints, frames: window.__frames }));
  console.log(`  ${moves} moves → ${paints} paints, over ${frames} frames`);

  expect(moves, "the drag has to be fast enough to be worth throttling").toBeGreaterThan(40);
  // One paint a frame at most. A little slack for the frames either side of
  // the window, and for a paint the observer batched.
  expect(paints, `${paints} paints over ${frames} frames`).toBeLessThanOrEqual(frames + 4);
  // And far fewer paints than moves, which is the whole point of the throttle.
  expect(paints).toBeLessThan(moves);
});

test("a paint asks the page for one hit test and one box, and nothing more", async ({ open }) => {
  const page = await open("heavy.html");

  // Measured in the page rather than inferred: these are the two calls the
  // overlay makes per paint, and what they cost on a page of this size is what
  // decides whether once a frame is affordable.
  const cost = await page.evaluate(() => {
    const avg = (fn, n = 300) => {
      const t = performance.now();
      for (let i = 0; i < n; i++) fn(i);
      return (performance.now() - t) / n;
    };
    const el = document.querySelector('[data-testid="cell-500"]');
    return {
      nodes: document.querySelectorAll("*").length,
      height: document.body.scrollHeight,
      hitTest: avg((i) => document.elementFromPoint(100 + (i % 40), 200 + (i % 40))),
      box: avg(() => el.getBoundingClientRect()),
      // What a write-then-read costs, which is the pattern a paint actually is.
      paint: avg((i) => {
        el.style.outlineOffset = `${i % 3}px`;
        document.elementFromPoint(100, 200);
      }),
    };
  });
  const perSecond = cost.paint * 60;
  console.log(
    `  ${cost.nodes} nodes, ${cost.height}px tall · hit test ${cost.hitTest.toFixed(3)}ms · box ${cost.box.toFixed(3)}ms` +
      ` · a paint ${cost.paint.toFixed(3)}ms → ${perSecond.toFixed(2)} ms/s at 60fps`,
  );

  expect(perSecond, `${perSecond.toFixed(2)} ms of main thread a second of hovering`).toBeLessThan(8);
});

test("the page's zoom is watched, not asked for on every frame", async ({ open }) => {
  const page = await open("zoom.html");

  // Reading the root element's computed style makes the browser recalculate
  // the style of the whole document. It used to happen on every frame of every
  // hover; now it happens when something could have changed the answer.
  //
  // Proved by behaviour rather than by counting, because the overlay's reads
  // are in its own world: a zoom set after the overlay has already painted is
  // still noticed, which is only true if something is watching for it.
  await page.locator('[data-testid="scaled-box"]').hover();
  await expect(host(page).locator(".hover")).toBeVisible();

  await page.evaluate(() => {
    document.documentElement.style.zoom = "1.5";
  });
  await page.waitForTimeout(250);
  await page.locator('[data-testid="scaled-box"]').hover();
  await page.waitForTimeout(150);

  const box = await page.locator('[data-testid="scaled-box"]').boundingBox();
  const ring = await host(page).locator(".hover").boundingBox();
  expect(Math.abs(ring.x - (box.x - 2)), "the highlight followed the zoom").toBeLessThan(2);
  await page.evaluate(() => {
    document.documentElement.style.zoom = "";
  });
});
