// Pages that show the same screen more than once — a device-preview page with
// five phone frames side by side, a design-system page with a component in
// three states. The note belongs to the copy that was clicked, and a selector
// that matches all of them is what used to send the marker to the first one.

import { test, expect } from "../fixtures.mjs";

const host = (p) => p.locator("#annot-host");

/** The preview page: five phones, identical markup, one colour each. */
/** The list is up, which is when the page has made room for it. */
async function settled(page) {
  await host(page).locator(".panel").waitFor();
  await page.waitForTimeout(60); // the frame the markers are redrawn on
}

async function preview(page, fake) {
  await page.goto(`${fake.url}/demo/repeats.html`);
  await host(page).locator(".bar").waitFor();
  // The list comes up with the mode and the page makes room for it, which
  // reflows everything on this page. Measuring a copy before that has settled
  // measures a width the note will never be written against.
  await settled(page);
  return page;
}

/** Which phone a box is inside, counting from 1. Null when it is in none. */
async function phoneAt(page, x, y) {
  return page.evaluate(
    ({ x, y }) => {
      const phones = [...document.querySelectorAll(".phone")];
      const i = phones.findIndex((p) => {
        const r = p.getBoundingClientRect();
        return x >= r.left + scrollX && x <= r.right + scrollX && y >= r.top + scrollY && y <= r.bottom + scrollY;
      });
      return i < 0 ? null : i + 1;
    },
    { x, y },
  );
}

/** The centre of a marker, in page coordinates. */
async function markerAt(page, n = 0) {
  const box = await host(page).locator(".marker").nth(n).boundingBox();
  const scroll = await page.evaluate(() => ({ x: scrollX, y: scrollY }));
  return { x: box.x + box.width / 2 + scroll.x, y: box.y + box.height / 2 + scroll.y };
}

/**
 * The colour of the card in the middle of a note's screenshot — which is which
 * phone it is of. Sampled to one side of the centre: the centre itself is
 * under the lime dot that marks where the reviewer clicked.
 */
async function cropColour(page, dataUrl) {
  return page.evaluate(async (src) => {
    const img = await new Promise((res, rej) => {
      const i = new Image();
      i.onload = () => res(i);
      i.onerror = rej;
      i.src = src;
    });
    const c = document.createElement("canvas");
    c.width = img.width;
    c.height = img.height;
    const ctx = c.getContext("2d");
    ctx.drawImage(img, 0, 0);
    const at = (dx) => ctx.getImageData(Math.round(img.width / 2 + dx), Math.round(img.height / 2), 1, 1).data;
    const [a, b] = [at(-70), at(70)];
    return { r: (a[0] + b[0]) / 2, g: (a[1] + b[1]) / 2, b: (a[2] + b[2]) / 2 };
  }, dataUrl);
}

const notes = (worker) =>
  worker.evaluate(async () => {
    const all = await chrome.storage.local.get(null);
    const list = all[Object.keys(all).find((k) => k.startsWith("notes:"))] || [];
    // The pictures live in `shot:<id>`; a test about a picture wants them back.
    return list.map((n) => ({ ...(all[`shot:${n.id}`] || {}), ...n }));
  });

test("a note written on the fourth copy stays on the fourth copy", async ({ demo, seed, fake, worker }) => {
  await seed();
  const page = await preview(await demo(), fake);

  const target = page.locator(".phone:nth-child(4) .card").first();
  const box = await target.boundingBox();
  await target.click();

  // The composer opens where the click was, not where the first copy is. It
  // is allowed to flip to the left of the click — it does that rather than
  // slide under the panel — so "where the click was" is within its own width
  // of it, not on top of it.
  // 520 is the card's own 340 and then some: measuring its width here would
  // catch it mid-arrival, when it is still scaling up from nothing.
  const composer = await host(page).locator(".card.compose").first().boundingBox();
  expect(Math.abs(composer.x - box.x)).toBeLessThan(520);
  // What it will not do is run under the panel, which is why it flips at all.
  // On this page — five 220px copies in a row, with the panel taking 380 of
  // the window — flipping left crosses two of them, so "beside the click" is
  // as much as can be said: which copy the note is actually on is the marker's
  // job below, and the selector's.
  const panel = await host(page).locator(".panel").boundingBox();
  expect(composer.x + composer.width).toBeLessThanOrEqual(panel.x + 1);

  await host(page).locator(".card #t").fill("Chase card is the wrong blue");
  await host(page).locator('.card [data-act="add"]').click();
  await expect(host(page).locator(".panel .note-row")).toHaveCount(1);

  // The marker is on the card that was clicked.
  const mark = await markerAt(page);
  expect(await phoneAt(page, mark.x, mark.y)).toBe(4);

  const [it] = await notes(worker);
  // The selector picks out one element, and it is that one.
  expect(await page.evaluate((s) => document.querySelectorAll(s).length, it.selector)).toBe(1);
  expect(
    await page.evaluate(
      (s) => [...document.querySelectorAll(".phone")].indexOf(document.querySelector(s).closest(".phone")) + 1,
      it.selector,
    ),
  ).toBe(4);
  // And the box it was written on is on the note, for the next load to
  // recognise it by.
  expect(it.abs_w).toBeCloseTo(box.width, 0);
  expect(it.abs_h).toBeCloseTo(box.height, 0);

  // The crop is of the fourth phone: its card is the blue one.
  const colour = await cropColour(page, it.screenshot);
  expect(colour.b).toBeGreaterThan(colour.r + 60);
  expect(colour.b).toBeGreaterThan(colour.g + 40);

  // And a reload, where the selector is all there is to go on, puts the
  // marker back on the same copy.
  await page.reload();
  await host(page).locator(".bar").waitFor();
  await settled(page);
  await expect(host(page).locator(".marker")).toHaveCount(1);
  const again = await markerAt(page);
  expect(await phoneAt(page, again.x, again.y)).toBe(4);
  await expect(host(page).locator(".marker")).not.toHaveClass(/approx/);
});

test("each copy gets its own note, and its own marker", async ({ demo, seed, fake, worker }) => {
  await seed();
  const page = await preview(await demo(), fake);

  // Two copies on the left of the page: the panel opens over the right of it
  // once the first note is written.
  const copies = [1, 3];
  for (const [n, copy] of copies.entries()) {
    await page.locator(`.phone:nth-child(${copy}) .card`).first().click();
    await host(page).locator(".card #t").fill(`Note on copy ${copy}`);
    await host(page).locator('.card [data-act="add"]').click();
    await expect(host(page).locator(".panel .note-row")).toHaveCount(n + 1);
  }

  for (const [n, copy] of copies.entries()) {
    const mark = await markerAt(page, n);
    expect(await phoneAt(page, mark.x, mark.y)).toBe(copy);
  }

  const saved = await notes(worker);
  expect(new Set(saved.map((n) => n.selector)).size).toBe(2);
});

test("a note from an older build is placed by the box it recorded", async ({ demo, seed, fake }) => {
  await seed();
  const page = await preview(await demo(), fake);
  const box = await page.locator(".phone:nth-child(4) .card").first().boundingBox();
  const scroll = await page.evaluate(() => ({ x: scrollX, y: scrollY }));

  // A selector that answers with all ten cards on the page — which is what
  // the old selectorFor wrote — plus the box the note was written on.
  await seed({
    local: {
      [`notes:${fake.url}`]: [
        {
          id: "n-old",
          title: "Chase card is the wrong blue",
          desc: "",
          labels: [],
          priority: null,
          resolved: false,
          element: 'Card "Chase"',
          selector: ".slot > .card",
          rel_x: 0.5,
          rel_y: 0.5,
          abs_x: box.x + box.width / 2 + scroll.x,
          abs_y: box.y + box.height / 2 + scroll.y,
          abs_w: box.width,
          abs_h: box.height,
          screenshot: null,
          meta: { browser: "Chrome/1", viewport: "1280x720" },
          page_url: `${fake.url}/demo/repeats.html`,
          page_title: "Harmony — device preview",
          author_name: "Test Reviewer",
          created: Date.now(),
          sent: null,
        },
      ],
    },
  });
  await page.reload();
  await host(page).locator(".bar").waitFor();
  await settled(page);

  // Ten elements answer to that selector; the one the note recorded a box for
  // is the fourth phone's.
  expect(await page.evaluate(() => document.querySelectorAll(".slot > .card").length)).toBe(10);
  const mark = await markerAt(page);
  expect(await phoneAt(page, mark.x, mark.y)).toBe(4);
});

test("a note with nothing to tell the copies apart says it is a guess", async ({ demo, seed, fake }) => {
  await seed();
  const page = await preview(await demo(), fake);
  const box = await page.locator(".phone:nth-child(4) .card").first().boundingBox();
  const scroll = await page.evaluate(() => ({ x: scrollX, y: scrollY }));

  await seed({
    local: {
      [`notes:${fake.url}`]: [
        {
          id: "n-older",
          title: "Written before boxes were kept",
          desc: "",
          labels: [],
          priority: null,
          resolved: false,
          element: 'Card "Chase"',
          selector: ".slot > .card",
          rel_x: 0.5,
          rel_y: 0.5,
          abs_x: box.x + box.width / 2 + scroll.x,
          abs_y: box.y + box.height / 2 + scroll.y,
          screenshot: null,
          meta: { browser: "Chrome/1", viewport: "1280x720" },
          page_url: `${fake.url}/demo/repeats.html`,
          page_title: "Harmony — device preview",
          author_name: "Test Reviewer",
          created: Date.now(),
          sent: null,
        },
      ],
    },
  });
  await page.reload();
  await host(page).locator(".bar").waitFor();
  await settled(page);

  // No box on the note, ten answers to the selector: Annot places it where it
  // was written and marks it approximate rather than picking one at random.
  await expect(host(page).locator(".marker")).toHaveClass(/approx/);
  const mark = await markerAt(page);
  expect(await phoneAt(page, mark.x, mark.y)).toBe(4);
});
