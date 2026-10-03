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
