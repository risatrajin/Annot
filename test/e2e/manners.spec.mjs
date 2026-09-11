// The things a reviewer notices without being able to name them: how quickly
// the overlay answers, whether it says the same thing twice, and whether a
// keyboard can get anywhere a mouse can.

import { test, expect } from "../fixtures.mjs";

const host = (p) => p.locator("#annot-host");

/** How long from `act()` until `wait()` is true, in milliseconds. */
async function timeTo(act, wait) {
  const started = Date.now();
  await act();
  await wait();
  return Date.now() - started;
}

test("the overlay answers within the time a reviewer would notice", async ({ demo, seed }) => {
  await seed();
  const page = await demo();

  // The highlight is drawn on the frame after the pointer moves, so what is
  // measured is that it is there at all by the time the next one could be.
  await page.locator("#hero-copy").hover();
  const highlight = await timeTo(
    () => page.locator('[data-testid="hero-heading"]').hover(),
    () => expect(host(page).locator(".hover .tag")).toContainText("Heading", { timeout: 2000 }),
  );

  const composer = await timeTo(
    () => page.locator('[data-testid="hero-heading"]').click(),
    () => expect(host(page).locator(".card #t")).toBeVisible({ timeout: 2000 }),
  );
  await host(page).locator(".card #t").fill("Headline is too long");

  // Add gives the marker at once and fills the picture in behind it: a
  // screenshot takes a frame plus whatever Chrome takes, and waiting for it
  // before saying anything would make every note feel slow.
  const added = await timeTo(
    () => host(page).locator('.card [data-act="add"]').click(),
    () => expect(host(page).locator(".panel .note-row")).toHaveCount(1, { timeout: 4000 }),
  );

  await host(page).locator('.panel [data-act="close"]').click();
  await expect(host(page).locator(".panel")).toHaveCount(0);
  const panel = await timeTo(
    () => host(page).locator('.bar [data-act="feedback"]').click(),
    () => expect(host(page).locator(".panel .note-row")).toBeVisible({ timeout: 2000 }),
  );

  console.log(`  highlight ${highlight}ms · composer ${composer}ms · add → row ${added}ms · panel ${panel}ms`);
  expect(highlight, `the highlight took ${highlight}ms`).toBeLessThan(120);
  expect(composer, `the composer took ${composer}ms`).toBeLessThan(100);
  expect(panel, `the panel took ${panel}ms`).toBeLessThan(150);
});

test("the marker is there before the picture is", async ({ demo, seed, worker }) => {
  await seed();
  const page = await demo();
  await page.locator('[data-testid="hero-heading"]').click();
  await host(page).locator(".card #t").fill("The marker comes first");

  await host(page).locator('.card [data-act="add"]').click();
  // The row and its marker arrive with the note. The screenshot is taken with
  // the overlay hidden and lands afterwards, which is why it is not waited on.
  await expect(host(page).locator(".panel .note-row")).toHaveCount(1, { timeout: 3000 });
  await expect(host(page).locator(".marker")).toHaveCount(1);

  await expect
    .poll(
      async () => {
        const notes = await worker.evaluate(() =>
          chrome.storage.local.get(null).then((a) => a[Object.keys(a).find((k) => k.startsWith("notes:"))] || []),
        );
        return notes[0]?.screenshot?.startsWith("data:image/jpeg") || false;
      },
      { timeout: 10_000 },
    )
    .toBe(true);
});

test("a first-time hint is shown once and never again", async ({ demo, seed, worker }) => {
  await seed({ replace: true, sync: { me: { name: "Rajin" } }, local: { hints: { tour: 1, reviewOn: 1 } } });
  const page = await demo();

  // The first note explains where the list went. The second says nothing.
  await page.locator('[data-testid="hero-heading"]').click();
  await host(page).locator(".card #t").fill("The first one");
  await host(page).locator('.card [data-act="add"]').click();
  await expect(host(page).locator(".coach")).toBeVisible();
  const said = await host(page).locator(".coach").innerText();

  // Two voices at once is the thing to avoid, so there is only ever one.
  await expect(host(page).locator(".coach")).toHaveCount(1);

  await page.locator("#hero-copy").click();
  await host(page).locator(".card #t").fill("The second one");
  await host(page).locator('.card [data-act="add"]').click();
  await expect(host(page).locator(".panel .note-row")).toHaveCount(2);
  await expect(host(page).locator(".coach"), `said twice: ${said.split("\n")[0]}`).toHaveCount(0);

  // And it is written down, so a reload does not bring it back.
  const hints = await worker.evaluate(() => chrome.storage.local.get("hints").then((r) => r.hints));
  expect(hints.firstNote).toBeTruthy();
  await page.reload();
  await host(page).locator(".bar").waitFor();
  await page.locator("#pricing-copy").click();
  await host(page).locator(".card #t").fill("The third one");
  await host(page).locator('.card [data-act="add"]').click();
  await expect(host(page).locator(".panel .note-row")).toHaveCount(3);
  await expect(host(page).locator(".coach")).toHaveCount(0);
});

test("a tour step is never shown beside a hint", async ({ context, fake, seed }) => {
  // The tour and the first-note hint both want to explain the same moment.
  await seed({ replace: true, sync: {}, local: { hints: {} } });
  const page = context.pages()[0] ?? (await context.newPage());
  await page.goto(fake.demoUrl);
  await host(page).locator("#who").fill("Rajin");
  await host(page).locator('.modal [data-act="start"]').click();

  await expect(host(page).locator(".coach")).toContainText("Step 1 of 4");
  await page.locator('[data-testid="hero-heading"]').click();
  await host(page).locator(".card #t").fill("Written during the tour");
  await host(page).locator('.card [data-act="add"]').click();

  // Step two, and only step two: the hint that would otherwise explain the
  // list stays quiet while the tour is doing the explaining.
  await expect(host(page).locator(".coach")).toContainText("Step 2 of 4");
  await expect(host(page).locator(".coach")).toHaveCount(1);
});

test("Tab reaches everything in the composer, and Escape closes one thing at a time", async ({ demo, seed }) => {
  await seed();
  const page = await demo();
  await page.locator('[data-testid="hero-heading"]').click();
  await expect(host(page).locator(".card #t")).toBeFocused();

  // Every control in the composer is reachable, in the order it is read.
  const reached = [];
  for (let i = 0; i < 12; i++) {
    const at = await page.evaluate(() => {
      const el = document.getElementById("annot-host").shadowRoot.activeElement;
      if (!el) return null;
      return el.dataset.act || el.id || el.className || el.tagName;
    });
    if (at && !reached.includes(at)) reached.push(at);
    await page.keyboard.press("Tab");
  }
  expect(reached, `tab order: ${reached.join(" → ")}`).toEqual(
    expect.arrayContaining(["t", "labels", "priority", "add"]),
  );

  // A menu opened over the composer takes Escape; the composer keeps its own.
  await host(page).locator('.card [data-act="labels"]').click();
  await expect(host(page).locator(".card .note-menu")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(host(page).locator(".card .note-menu")).toHaveCount(0);
  await expect(host(page).locator(".card")).toBeVisible();

  // Now the composer, which asks first because there is something written.
  await host(page).locator(".card #t").fill("Something worth keeping");
  await page.keyboard.press("Escape");
  await expect(host(page).locator(".card .discard")).toBeVisible();
  await host(page).locator(".card .discard [data-act='drop']").click();
  await expect(host(page).locator(".card")).toHaveCount(0);
});

test("Cmd+Enter files the note, and focus goes back to the page", async ({ demo, seed }) => {
  await seed();
  const page = await demo();
  await page.locator('[data-testid="hero-heading"]').click();
  await host(page).locator(".card #t").fill("Filed with the keyboard");
  await page.keyboard.press("ControlOrMeta+Enter");
  await expect(host(page).locator(".panel .note-row")).toHaveCount(1);

  // The composer is gone and nothing inside the overlay is holding the focus,
  // so the next thing typed goes to the page, where the reviewer is.
  await expect(host(page).locator(".card")).toHaveCount(0);
  const held = await page.evaluate(() => {
    const root = document.getElementById("annot-host").shadowRoot;
    return root.activeElement ? root.activeElement.tagName : null;
  });
  expect(held).toBe(null);
});

test("every control in the panel shows where the keyboard is", async ({ demo, seed }) => {
  await seed();
  const page = await demo();
  await page.locator('[data-testid="hero-heading"]').click();
  await host(page).locator(".card #t").fill("One to look at");
  await host(page).locator('.card [data-act="add"]').click();
  await expect(host(page).locator(".panel")).toBeVisible();

  // Driven with Tab, not with .focus(): `:focus-visible` is the whole point —
  // a ring that shows for the keyboard and not for the mouse — and calling
  // focus() in script does not match it, so measuring that way would report
  // every control in the overlay as having no ring at all.
  // Tabbed into from the page, so every stop measured is one the keyboard
  // actually arrived at. Focusing the first one in script would report it as
  // ringless, because that is exactly what :focus-visible is for.
  await page.evaluate(() => document.body.focus());
  const stops = [];
  for (let i = 0; i < 60 && stops.length < 12; i++) {
    const at = await page.evaluate(() => {
      const root = document.getElementById("annot-host").shadowRoot;
      const el = root.activeElement;
      if (!el || !root.querySelector(".panel")?.contains(el)) return null;
      const s = getComputedStyle(el);
      return {
        what: el.dataset.act || el.id || (typeof el.className === "string" ? el.className : "") || el.tagName,
        ring: (s.outlineStyle !== "none" && parseFloat(s.outlineWidth) > 0) || s.boxShadow !== "none",
      };
    });
    if (at && !stops.some((x) => x.what === at.what)) stops.push(at);
    await page.keyboard.press("Tab");
  }

  expect(stops.length, "the keyboard reached nothing in the panel").toBeGreaterThan(5);
  const dark = stops.filter((x) => !x.ring).map((x) => x.what);
  expect(dark, `no visible focus on: ${dark.join(", ")}`).toEqual([]);
});
