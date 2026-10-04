// The shape most prototypes are: `html` and `body` do not scroll at all, and
// the content moves inside a pane of its own.

import { test, expect, host, write } from "./harness.mjs";

/** The marker, once it has finished arriving: mid-drop it is scaled. */
async function settledMarker(page) {
  const m = host(page).locator(".marker");
  await expect(m).toHaveCount(1);
  await expect(m).not.toHaveClass(/\bnew\b/);
  return m;
}

test("a marker follows its element when the pane scrolls, not the page", async ({ open }) => {
  const page = await open("shell.html");
  expect(await page.evaluate(() => document.documentElement.scrollHeight <= innerHeight + 1)).toBe(true);

  await write(page, "#row-2", "This row is wrong");
  const marker = await settledMarker(page);

  const gap = async () => {
    const m = await marker.boundingBox();
    const e = await page.locator("#row-2").boundingBox();
    return { dy: +(m.y - e.y).toFixed(1), dx: +(m.x - e.x).toFixed(1), el: e.y };
  };
  const before = await gap();

  await page.evaluate(() => document.getElementById("pane").scrollBy(0, 400));
  await page.waitForTimeout(400);
  const after = await gap();

  // The element moved; `scrollY` never did, because the document never moved.
  expect(await page.evaluate(() => scrollY)).toBe(0);
  expect(before.el - after.el).toBeGreaterThan(300);
  // So the marker had to be told by something other than the window. It was
  // placed once in document coordinates and never looked at again, and sat
  // still on screen while the row slid away underneath it.
  expect(after.dy, `was ${before.dy} from the row, now ${after.dy}`).toBeCloseTo(before.dy, 0);
  expect(after.dx).toBeCloseTo(before.dx, 0);

  // And back again, so this is not a one-way correction.
  await page.evaluate(() => document.getElementById("pane").scrollTo(0, 0));
  await page.waitForTimeout(400);
  const home = await gap();
  expect(home.dy).toBeCloseTo(before.dy, 0);
});

test("the note opens on the row it was written on, wherever the pane has got to", async ({ open }) => {
  const page = await open("shell.html");
  await write(page, "#row-3", "Still the third row");
  await settledMarker(page);

  // Not far enough to take the row off the top: a marker that followed its
  // element out of the window is the marker working, not the marker lost.
  await page.evaluate(() => document.getElementById("pane").scrollBy(0, 120));
  await page.waitForTimeout(400);

  // Pressing it opens the note, and the note is not calling itself a guess:
  // the element is still there to be found.
  await host(page).locator(".marker").click();
  const card = host(page).locator(".card.detail");
  await expect(card).toBeVisible();
  await expect(card).toContainText("Still the third row");
  await expect(card).not.toContainText("Approximate");
});

// Taking the picture means putting what is being photographed on screen — and
// then putting the page back. The restore was a `scrollTo` on a window that had
// never moved, so on an app shell Annot left the reviewer's pane somewhere they
// had not put it, with no way back but their own scrollbar.
test("the pane is where the reviewer left it after a picture is taken", async ({ open }) => {
  const page = await open("shell.html");
  const where = () => page.evaluate(() => document.getElementById("pane").scrollTop);

  await page.locator("#row-18").click();
  await expect(host(page).locator(".card #t")).toBeVisible();
  await host(page).locator(".card #t").fill("Right at the bottom");

  // The reviewer scrolls away while writing, which is the case that makes the
  // shutter scroll: the element it is photographing is no longer on screen.
  await page.evaluate(() => document.getElementById("pane").scrollTo(0, 0));
  await page.waitForTimeout(200);
  expect(await where()).toBe(0);

  await host(page).locator('.card [data-act="add"]').click();
  await expect(host(page).locator(".panel .note-row")).toHaveCount(1);
  // Back at the top, where they left it.
  await expect.poll(where, { timeout: 5000 }).toBe(0);
});

// And the same thing one level down. The wall puts the page in an iframe of a
// phone's exact size, and a scroll event does not cross a document boundary
// any more than it bubbles — so the listener on the page heard nothing from
// inside the phone, and the one inside the phone was on its `window`, which a
// pane scrolling within it never reaches either.
test("a mark follows its element when a pane inside the phone scrolls", async ({ open }) => {
  const page = await open("shell.html");
  await host(page).locator('.bar [data-act="mobile"]').click();
  await expect(host(page).locator(".wall")).toBeVisible();
  await page.waitForTimeout(900);

  const dev = host(page).locator('.wall .dev[data-id="ip15"]');
  const frame = await (await dev.locator("iframe").elementHandle()).contentFrame();

  await frame.evaluate(() => {
    const n = document.getElementById("row-2");
    const r = n.getBoundingClientRect();
    n.dispatchEvent(
      new MouseEvent("click", { bubbles: true, composed: true, clientX: r.left + 5, clientY: r.top + 5 }),
    );
  });
  await host(page).locator(".card #t").fill("Wrong inside the phone");
  await host(page).locator('.card [data-act="add"]').click();
  await expect(host(page).locator(".panel .note-row")).toHaveCount(1);

  const mark = dev.locator(".marks .marker").first();
  await expect(mark).toHaveCount(1);
  const gap = async () => {
    const top = await mark.evaluate((n) => parseFloat(n.style.top));
    const row = await frame.evaluate(() => document.getElementById("row-2").getBoundingClientRect().top);
    return { top, row, dy: +(top - row).toFixed(1) };
  };
  const before = await gap();

  await frame.evaluate(() => document.getElementById("pane").scrollBy(0, 300));
  await page.waitForTimeout(500);
  const after = await gap();

  // The phone's own window never moved; its pane did.
  expect(await frame.evaluate(() => scrollY)).toBe(0);
  expect(before.row - after.row).toBeGreaterThan(200);
  expect(after.dy, `was ${before.dy} from the row, now ${after.dy}`).toBeCloseTo(before.dy, 0);
});

// An app shell that also routes: `html` and `body` never scroll, a pane does,
// and the screens are hash routes that rewrite that pane. The two together are
// the shape most prototypes are, and each half has broken Annot on its own.
test("an app shell that routes keeps each screen's annotations to that screen", async ({ open }) => {
  const page = await open("portal.html");
  // On a named screen first: an address with no hash and one with `#/home` are
  // two routes, which is what a route *is*, even where the app renders the
  // same thing for both.
  await page.evaluate(() => (location.hash = "#/home"));
  await page.waitForTimeout(600);

  await write(page, "#card-1", "Home: the first card is tall");
  await expect(host(page).locator(".layer .marker")).toHaveCount(1);

  // The pane scrolls under it, and the marker goes along.
  await page.locator("#pane").evaluate((n) => n.scrollBy(0, 200));
  await page.waitForTimeout(400);
  await expect(host(page).locator(".layer .marker")).toHaveCount(1);

  // Another screen: its annotation is not this screen's.
  await page.evaluate(() => (location.hash = "#/office"));
  await page.waitForTimeout(700);
  await expect(host(page).locator(".layer .marker")).toHaveCount(0);
  await expect(host(page).locator(".panel .note-row")).toHaveCount(1);

  await write(page, "#card-2", "Onboarding: the step count is wrong");
  await expect(host(page).locator(".layer .marker")).toHaveCount(1);
  await expect(host(page).locator(".layer .marker")).toHaveText("2");

  // And back, where the first one is waiting and the second is not.
  await page.evaluate(() => (location.hash = "#/home"));
  await page.waitForTimeout(700);
  await expect(host(page).locator(".layer .marker")).toHaveCount(1);
  await expect(host(page).locator(".layer .marker")).toHaveText("1");
});
