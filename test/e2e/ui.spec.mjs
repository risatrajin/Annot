// How the overlay behaves between states: what can be reached, what can be
// pressed, and what stays out of the way.

import { test, expect, openSettings } from "../fixtures.mjs";

const host = (p) => p.locator("#annot-host");

async function addNote(page, target, title) {
  const rows = host(page).locator(".panel .note-row");
  const before = await rows.count();
  await page.locator(target).click();
  await host(page).locator(".card #t").fill(title);
  await host(page).locator('.card [data-act="add"]').click();
  await expect(rows).toHaveCount(before + 1);
}

test("the bar moves out from under the panel, and stays pressable", async ({ demo, seed }) => {
  await seed();
  const page = await demo();
  await addNote(page, '[data-testid="hero-heading"]', "One");

  // The panel is open: the bar has to be clear of it, and the point where the
  // Feedback label is has to be the Feedback label — it used to be the
  // panel's "Clear list".
  const onLabel = await page.evaluate(() => {
    const r = document.getElementById("annot-host").shadowRoot;
    const c = r.querySelector('.bar [data-act="feedback"]').getBoundingClientRect();
    const top = r.elementFromPoint(c.x + c.width / 2, c.y + c.height / 2);
    return top?.closest('[data-act="feedback"]') ? "the label" : "covered by " + (top?.className || top?.tagName);
  });
  expect(onLabel).toBe("the label");

  const bar = await host(page).locator(".bar").boundingBox();
  const panel = await host(page).locator(".panel").boundingBox();
  expect(bar.x + bar.width).toBeLessThanOrEqual(panel.x + 1);

  // Closing the list puts the bar back in the middle.
  await host(page).locator('.panel [data-act="close"]').click();
  await expect(host(page).locator(".panel")).toHaveCount(0);
  const middle = await host(page).locator(".bar").boundingBox();
  expect(Math.abs(middle.x + middle.width / 2 - 1280 / 2)).toBeLessThan(2);
});

test("a note can be opened from the list with a keyboard", async ({ demo, seed }) => {
  await seed();
  const page = await demo();
  await addNote(page, '[data-testid="hero-heading"]', "Headline is too long");

  const open = host(page).locator(".panel .note-row .open");
  await expect(open).toHaveJSProperty("tagName", "BUTTON");
  await open.focus();
  await page.keyboard.press("Enter");
  await expect(host(page).locator(".card h4")).toHaveText("Headline is too long");
});

test("focus is Annot's, not Chrome's", async ({ demo, seed }) => {
  await seed();
  const page = await demo();
  await page.locator('[data-testid="hero-heading"]').click();

  const ring = await page.evaluate(() => {
    const r = document.getElementById("annot-host").shadowRoot;
    const n = r.querySelector('.card [data-act="add"]');
    n.focus();
    const c = getComputedStyle(n);
    return { style: c.outlineStyle, width: c.outlineWidth, color: c.outlineColor, halo: c.boxShadow };
  });
  expect(ring.style).toBe("solid");
  expect(ring.width).toBe("2px");
  expect(ring.color).toBe("rgb(41, 37, 36)");
  expect(ring.halo).toContain("rgba(168, 162, 158");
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

test("things arrive rather than appearing", async ({ demo, seed }) => {
  await seed();
  const page = await demo();
  const animation = (sel) =>
    page.evaluate((s) => {
      const n = document.getElementById("annot-host").shadowRoot.querySelector(s);
      return n ? getComputedStyle(n).animationName : "missing";
    }, sel);

  expect(await animation(".bar")).toBe("annot-rise");

  await page.locator('[data-testid="hero-heading"]').click();
  expect(await animation(".card")).toBe("annot-pop");
  await host(page).locator(".card #t").fill("One");
  await host(page).locator('.card [data-act="add"]').click();
  await expect(host(page).locator(".panel .note-row")).toHaveCount(1);

  // The panel slides in when it opens. It is already open — the mode brings
  // it — so this closes it and asks for it again, which is the opening a
  // reviewer actually sees a second time.
  expect(await animation(".marker")).toBe("annot-drop");
  await host(page).locator('.panel [data-act="close"]').click();
  await expect(host(page).locator(".panel")).toHaveCount(0);
  await host(page).locator('.bar [data-act="feedback"]').click();
  expect(await animation(".panel")).toBe("annot-panel-in");
  // The first note gets the one-time bubble; a second one gets the toast.
  expect(await animation(".coach")).toBe("annot-pop");
  await page.locator("#pricing-copy").click();
  await host(page).locator(".card #t").fill("Two");
  await host(page).locator('.card [data-act="add"]').click();
  await expect(host(page).locator(".panel .note-row")).toHaveCount(2);
  expect(await animation(".toast")).toBe("annot-toast-in");

  await openSettings(page);
  expect(await animation(".modal")).toBe("annot-fade");
  expect(await animation(".modal .box")).toBe("annot-pop");
  await page.keyboard.press("Escape");

  // A repaint is not an opening: the panel does not slide in again.
  await host(page).locator(".panel .note-row").first().locator(".pick").click();
  await expect(host(page).locator(".panel .note-row").first()).toHaveClass(/picked/);
  await page.waitForTimeout(320); // the opening is allowed to finish first
  expect(await animation(".panel")).toBe("none");

  // Closing plays the way out, and the panel is gone once it has.
  await host(page).locator('.panel [data-act="close"]').click();
  await expect(host(page).locator(".panel")).toHaveCount(0);
});

test("the highlight travels, but does not fly in from the last thing it was on", async ({ demo, seed }) => {
  await seed();
  const page = await demo();

  const box = () =>
    page.evaluate(() => {
      const h = document.getElementById("annot-host").shadowRoot.querySelector(".hover");
      return { hidden: h.hidden, top: parseFloat(h.style.top), transition: getComputedStyle(h).transitionDuration };
    });

  await page.locator('[data-testid="hero-heading"]').hover();
  await expect(host(page).locator(".hover")).toBeVisible();
  const first = await box();
  expect(first.transition).toContain("0.12s");

  // Over Annot's own furniture, so the highlight is put away.
  await host(page).locator(".bar .pill").hover();
  await expect.poll(async () => (await box()).hidden).toBe(true);

  // Back on, far below: it must be there at once rather than travelling down
  // the page from where it last was.
  await page.locator("#deep-copy").hover();
  const back = await box();
  const target = await page.locator("#deep-copy").boundingBox();
  expect(Math.abs(back.top - (target.y + (await page.evaluate(() => scrollY)) - 2))).toBeLessThan(3);
});

test("with reduced motion, nothing moves", async ({ demo, seed, context }) => {
  await seed();
  const page = await demo();
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.reload();
  await host(page).locator(".bar").waitFor();

  await page.locator('[data-testid="hero-heading"]').click();
  const still = await page.evaluate(() => {
    const r = document.getElementById("annot-host").shadowRoot;
    const name = (s) => {
      const n = r.querySelector(s);
      return n ? getComputedStyle(n).animationName : "missing";
    };
    return { bar: name(".bar"), card: name(".card") };
  });
  expect(still.bar).toBe("none");
  expect(still.card).toBe("none");
});

test("every icon the overlay asks for is a file that is there", async ({ demo, seed }) => {
  // A mask whose file is missing is not an error anywhere: the element is
  // laid out, the mask resolves to nothing, and the button comes out blank.
  // The open eye shipped that way — the file was never committed — and the
  // whole suite passed over it.
  await seed();
  const page = await demo();
  await addNote(page, '[data-testid="hero-heading"]', "One");
  await host(page).locator(".panel .note-row .open").click();
  await expect(host(page).locator(".card.detail")).toBeVisible();

  /** Every url() in a --glyph or --art on screen right now. */
  const gather = () =>
    page.evaluate(() => {
      const root = document.getElementById("annot-host").shadowRoot;
      const out = new Set();
      for (const n of root.querySelectorAll("*")) {
        const s = getComputedStyle(n);
        for (const prop of ["--glyph", "--art"]) {
          const m = /url\(["']?([^"')]+)["']?\)/.exec(s.getPropertyValue(prop));
          if (m) out.add(m[1]);
        }
      }
      return [...out];
    });

  const urls = new Set(await gather());
  // The eye has two faces, and only one of them is on screen at a time.
  await host(page).locator('.panel [data-act="marks"]').click();
  for (const u of await gather()) urls.add(u);
  await host(page).locator('.panel [data-act="marks"]').click();
  await openSettings(page);
  for (const u of await gather()) urls.add(u);
  // Settings is four tabs over one pane, and a pane that is not showing has
  // not been built — so each of them is asked for its own icons.
  for (const tab of ["reports", "connection", "forget"]) {
    await host(page).locator(`.modal .tab[data-tab="${tab}"]`).click();
    for (const u of await gather()) urls.add(u);
  }

  expect(urls.size, "no icons were found at all").toBeGreaterThan(8);
  const missing = await page.evaluate(
    async (list) =>
      (
        await Promise.all(
          list.map(async (u) => {
            try {
              const r = await fetch(u);
              const text = await r.text();
              return r.ok && text.includes("<svg") ? null : `${u} → ${r.status}`;
            } catch (err) {
              return `${u} → ${err.message}`;
            }
          }),
        )
      ).filter(Boolean),
    [...urls],
  );
  expect(missing, `icons that are asked for and are not there:\n${missing.join("\n")}`).toEqual([]);
});

test("the panel stands beside the page rather than over it", async ({ demo, seed }) => {
  await seed();
  const page = await demo();
  const room = () => page.evaluate(() => document.documentElement.getBoundingClientRect().width);
  // The list comes up with the mode, so the page is already making room for
  // it: this closes it to see the page whole first.
  await host(page).locator('.panel [data-act="close"]').click();
  await expect(host(page).locator(".panel")).toHaveCount(0);
  const full = await room();

  await host(page).locator('.bar [data-act="feedback"]').click();
  await expect(host(page).locator(".panel")).toBeVisible();
  const panel = await host(page).locator(".panel").boundingBox();

  // The page is narrower by exactly the panel, so nothing of it is underneath.
  await expect.poll(room, { timeout: 3000 }).toBeCloseTo(full - panel.width, 0);
  const hero = await page.locator('[data-testid="hero-heading"]').boundingBox();
  expect(hero.x + hero.width).toBeLessThanOrEqual(panel.x + 1);

  // And the page is handed back when the panel goes.
  await host(page).locator('.panel [data-act="close"]').click();
  await expect(host(page).locator(".panel")).toHaveCount(0);
  await expect.poll(room, { timeout: 3000 }).toBe(full);
  expect(await page.evaluate(() => document.documentElement.getAttribute("style") || "")).not.toContain("margin-right");
});

test("the mode carries the list: Annotate brings it, Browse takes it away", async ({ demo, seed }) => {
  await seed();
  const page = await demo();
  await host(page).locator('.bar [data-act="feedback"]').click();
  await expect(host(page).locator(".panel")).toBeVisible();

  // Browse is the page on its own: nothing over it, and nothing beside it.
  await host(page).locator('.bar [data-act="browse"]').click();
  await expect(host(page).locator(".panel")).toHaveCount(0);
  await expect
    .poll(() => page.evaluate(() => document.documentElement.style.marginRight || ""), { timeout: 3000 })
    .toBe("");

  // And Annotate brings it back without being asked twice.
  await host(page).locator('.bar [data-act="feedback"]').click();
  await expect(host(page).locator(".panel")).toBeVisible();
});
