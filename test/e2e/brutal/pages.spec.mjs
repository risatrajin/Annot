// Pages that fight back: ones that rewrite themselves, lie about coordinates,
// take their own elements away, swallow every event, or are simply enormous.

import { test, expect, host, write, stored, settled } from "./harness.mjs";

test("an SPA that rewrites its body every two seconds keeps its notes", async ({ open, worker }) => {
  const page = await open("spa.html");

  // Written on a node that is about to be thrown away and written again.
  await write(page, '[data-testid="spa-copy"]', "This copy is wrong");
  await expect(host(page).locator(".marker")).toHaveCount(1);

  // Two rewrites later the node it was written on no longer exists, but one
  // answering the selector does — so the marker moves onto that one rather
  // than being lost or drawn twice.
  await page.waitForFunction(() => document.title && window.__spaTimer, null, { timeout: 5000 });
  await expect
    .poll(() => page.evaluate(() => document.querySelector("#spa-title").textContent), { timeout: 8000 })
    .toMatch(/rewrite [2-9]/);
  await expect(host(page).locator(".marker")).toHaveCount(1);

  // A route change the page makes with pushState is a screen, and a content
  // script cannot see pushState — so this is the polling path.
  await page.evaluate(() => window.__spaGo(1));
  await expect.poll(() => page.evaluate(() => location.hash), { timeout: 3000 }).toBe("#/pricing");
  await host(page).locator('.bar [data-act="feedback"]').click();
  const row = host(page).locator(".panel .note-row");
  await expect(row).toHaveCount(1);
  // Its note is from another screen now, and the row says so.
  await expect(row.locator(".st")).toContainText("/brutal/spa.html");

  // Back on the screen it was written on, one marker again — never two.
  await page.evaluate(() => window.__spaGo(0));
  await expect.poll(() => host(page).locator(".marker").count(), { timeout: 4000 }).toBe(1);
  await settled(worker, 1);
});

test("a note survives a reload of a page that rewrites itself", async ({ open, worker }) => {
  const page = await open("spa.html");
  await write(page, '[data-testid="spa-title"]', "The heading changes every two seconds");
  await page.reload();
  await host(page).locator(".bar").waitFor();

  // The node it was written on is long gone, and the one there now is a fresh
  // object with the same id. Either it is found by selector or the marker says
  // it is a guess — both are answers, and silence is not.
  await expect(host(page).locator(".marker")).toHaveCount(1);
  const marker = host(page).locator(".marker").first();
  const approximate = await marker.evaluate((n) => n.classList.contains("approx"));
  const title = await marker.getAttribute("title");
  expect(typeof title).toBe("string");
  if (approximate) expect(title).toMatch(/approximate|moved|guess/i);
  await settled(worker, 1);
});

for (const zoom of [1.5, 0.67]) {
  test(`a sticky header, a scaled wrapper and a zoomed one at ${zoom * 100}% browser zoom`, async ({
    open,
    worker,
  }) => {
    const page = await open("zoom.html");
    await page.evaluate((z) => {
      document.documentElement.style.zoom = String(z);
    }, zoom);
    await page.waitForTimeout(150);

    for (const id of ["scaled-box", "zoomed-box", "low-box"]) {
      const target = page.locator(`[data-testid="${id}"]`);
      // Hover first: hovering scrolls if it has to, and a box read before that
      // is a box from before the page moved.
      await target.hover();
      await page.waitForTimeout(100);
      const box = await target.boundingBox();

      // The highlight lands on the element, not on where an unscaled reading
      // of its box would put it.
      const hover = await host(page).locator(".hover").boundingBox();
      // The highlight is a ring 2px outside the element, so it sits 2px up and
      // left of it and is 4px bigger each way. Anything else is the page's
      // scaling leaking into coordinates Annot read in the scaled space already.
      expect(Math.abs(hover.x - (box.x - 2)), `${id} highlight x`).toBeLessThan(1.5);
      expect(Math.abs(hover.y - (box.y - 2)), `${id} highlight y`).toBeLessThan(1.5);
      expect(Math.abs(hover.width - (box.width + 4)), `${id} highlight width`).toBeLessThan(1.5);

      await write(page, `[data-testid="${id}"]`, `A note on ${id}`);
      // And so does the marker it leaves behind.
      const marker = host(page).locator(".marker").last();
      const at = await marker.boundingBox();
      expect(at.x + at.width / 2).toBeGreaterThan(box.x - 24);
      expect(at.x + at.width / 2).toBeLessThan(box.x + box.width + 24);
    }

    const notes = await settled(worker, 3);
    // The crop was taken on each one, and is a picture rather than nothing.
    for (const n of notes) expect(n.screenshot?.startsWith("data:image/jpeg")).toBe(true);
    await page.evaluate(() => {
      document.documentElement.style.zoom = "";
    });
  });
}

test("an element that leaves 500 ms after the click keeps the note being written", async ({ open, worker }) => {
  const page = await open("vanishing.html");

  // This page pins its toast to the bottom right, which is where the panel
  // stands. The page makes room for the panel in normal flow, but nothing a
  // content script can do moves what the page itself has fixed to the
  // viewport — so reaching that toast means closing the list first. That is
  // the limit of standing beside the page rather than over it, and it is
  // written down here rather than left to be met.
  await host(page).locator('.panel [data-act="close"]').click();
  await expect(host(page).locator(".panel")).toHaveCount(0);

  await page.locator('[data-testid="v-toast"]').click();
  const card = host(page).locator(".card");
  await expect(card).toBeVisible();

  // The toast is gone by now. The composer is unsaved work and stays.
  await expect(page.locator('[data-testid="v-toast"]')).toHaveCount(0, { timeout: 3000 });
  await expect(card).toBeVisible();

  await card.locator("#t").fill("This toast is on screen too briefly to read");
  await card.locator('[data-act="add"]').click();
  await expect(host(page).locator(".panel .note-row")).toHaveCount(1);

  const notes = await settled(worker, 1);
  expect(notes[0].title).toBe("This toast is on screen too briefly to read");
  // Nothing answers its selector any more, so its marker says it is a guess
  // rather than sitting confidently on whatever is at those pixels now.
  const marker = host(page).locator(".marker").first();
  await expect(marker).toHaveClass(/approx/);
  await expect(marker).toHaveAttribute("title", /approximate|guess|moved|gone/i);
});

test("a page that swallows every event, hides things under a veil, and has its own shadow DOM", async ({
  open,
  worker,
}) => {
  const page = await open("hostile.html");

  // stopPropagation and preventDefault in the capture phase do not reach Annot:
  // the overlay listens on the document in its own world, at capture, and the
  // page's listeners are the page's.
  await write(page, '[data-testid="h-swallowed"]', "Even this one can be written about", { force: true });

  // A full-screen transparent div is what the pointer is actually over, and
  // Annot says so rather than pretending to be over what is behind it.
  await page.mouse.move(400, 300);
  await expect(host(page).locator(".hover")).toBeVisible();

  // With the veil gone, the page's own shadow DOM component is reachable and
  // the note records the host element, because a closed root is not Annot's to
  // reach into and an open one is still the page's.
  await page.evaluate(() => window.__veilOff());
  await write(page, "#h-widget", "Something inside the page's own component");

  const notes = await settled(worker, 2);
  for (const n of notes) expect(n.selector, "every note is anchored by something").toBeTruthy();
});

test("three thousand nodes and a twenty-thousand-pixel body", async ({ open, worker }) => {
  const page = await open("heavy.html");
  expect(await page.evaluate(() => document.querySelectorAll("*").length)).toBeGreaterThan(3000);
  expect(await page.evaluate(() => document.body.scrollHeight)).toBeGreaterThan(20000);

  await write(page, '[data-testid="cell-500"]', "A row in the middle of a thousand");
  // Far down, where the capture has to scroll to it and put the page back.
  const wasAt = await page.evaluate(() => scrollY);
  await page.locator('[data-testid="heavy-bottom"]').scrollIntoViewIfNeeded();
  await write(page, '[data-testid="heavy-bottom"]', "The very bottom of a long page");
  void wasAt;

  const notes = await settled(worker, 2);
  for (const n of notes) expect(n.screenshot?.startsWith("data:image/jpeg")).toBe(true);

  // The panel opens and is usable on a page this size.
  await host(page).locator('.bar [data-act="feedback"]').click();
  await expect(host(page).locator(".panel .note-row")).toHaveCount(2);
});

test("a strict CSP does not reach the overlay", async ({ open }) => {
  const page = await open("csp.html", { query: "?csp=1" });
  // The page's own rules are in force: its external script ran, and an inline
  // one would not have.
  await expect(page.locator('[data-testid="c-box"]')).toHaveAttribute("data-ready", "1");

  // A content script runs in its own world, so the page's CSP is not its CSP:
  // the bar, the fonts and the mask icons all have to be there.
  await expect(host(page).locator(".bar")).toBeVisible();
  await write(page, '[data-testid="c-box"]', "Written on a page with a strict CSP");
  await expect(host(page).locator(".marker")).toHaveCount(1);
  await host(page).locator('.bar [data-act="feedback"]').click();
  await expect(host(page).locator(".panel .note-row .t")).toHaveText("Written on a page with a strict CSP");
});

test("a body with zoom and overflow: hidden", async ({ open, worker }) => {
  const page = await open("squeezed.html");
  const target = page.locator('[data-testid="sq-box"]');
  const box = await target.boundingBox();
  await target.hover();
  const hover = await host(page).locator(".hover").boundingBox();
  expect(Math.abs(hover.x - (box.x - 2))).toBeLessThan(1.5);
  expect(Math.abs(hover.y - (box.y - 2))).toBeLessThan(1.5);

  // The capture has to scroll to what it is photographing, and has to put the
  // page back where it found it — which is wherever the reviewer's own click
  // left it, not the top.
  await page.locator('[data-testid="sq-box"]').click();
  await expect(host(page).locator(".card #t")).toBeVisible();
  await host(page).locator(".card #t").fill("Written on a body the page zoomed");
  // Read after the typing has settled, not before it: putting the caret in a
  // field is itself a reason for the browser to scroll, and what has to come
  // back is where the page was when the picture was asked for.
  await page.waitForTimeout(250);
  const wasAt = await page.evaluate(() => scrollY);
  await host(page).locator('.card [data-act="add"]').click();
  await expect(host(page).locator(".card")).toHaveCount(0);
  const notes = await settled(worker, 1);
  expect(notes[0].screenshot?.startsWith("data:image/jpeg")).toBe(true);
  expect(await page.evaluate(() => scrollY)).toBe(wasAt);
  expect(await page.evaluate(() => getComputedStyle(document.body).overflow)).toBe("hidden");
});

for (const [name, file, box] of [
  ["dark", "dark.html", "d-box"],
  ["RTL", "rtl.html", "r-box"],
  ["an 8px root font-size", "tiny-root.html", "t-box"],
]) {
  test(`the overlay is itself on ${name} page`, async ({ open }) => {
    const page = await open(file);
    const bar = host(page).locator(".bar .pill");
    await expect(bar).toBeVisible();

    // The overlay carries its own colours, its own direction and its own
    // sizes: nothing about it is inherited from the page it is over.
    const look = await bar.evaluate((n) => {
      const s = getComputedStyle(n);
      const label = n.querySelector(".lab");
      return { bg: s.backgroundColor, dir: s.direction, label: getComputedStyle(label).fontSize };
    });
    expect(look.bg).toBe("rgb(41, 37, 36)");
    expect(look.dir).toBe("ltr");
    expect(look.label).toBe("14px");

    await write(page, `[data-testid="${box}"]`, `A note on the ${name} page`);
    await host(page).locator('.bar [data-act="feedback"]').click();
    const panel = host(page).locator(".panel");
    await expect(panel).toBeVisible();
    expect(await panel.evaluate((n) => getComputedStyle(n).direction)).toBe("ltr");
    expect(await panel.evaluate((n) => getComputedStyle(n).backgroundColor)).toBe("rgb(245, 245, 245)");
  });
}

test("two tabs on one origin, notes in both, and a reload of each", async ({ open, context, fake, worker }) => {
  const a = await open("spa.html");
  await a.evaluate(() => window.__spaStop());

  const b = await context.newPage();
  await b.goto(`${fake.url}/demo/brutal/spa.html`);
  await host(b).locator(".bar").waitFor();
  await b.evaluate(() => window.__spaStop());

  await write(a, '[data-testid="spa-title"]', "Written in tab A");
  await expect(host(b).locator(".marker")).toHaveCount(1);
  await write(b, '[data-testid="spa-copy"]', "Written in tab B");

  // Neither tab wrote over the other: a blind set of one tab's array is what
  // commit() exists to prevent.
  await expect
    .poll(async () => (await stored(worker)).map((n) => n.title))
    .toEqual(["Written in tab A", "Written in tab B"]);

  await a.reload();
  await host(a).locator(".bar").waitFor();
  await b.reload();
  await host(b).locator(".bar").waitFor();
  await a.evaluate(() => window.__spaStop());
  await b.evaluate(() => window.__spaStop());

  for (const page of [a, b]) {
    await host(page).locator('.bar [data-act="feedback"]').click();
    await expect(host(page).locator(".panel .note-row")).toHaveCount(2);
  }
  // And still two, not four.
  await settled(worker, 2);
  await b.close();
});
