// A second press on a marker opens the note itself: the card from Figma
// 65-1727. 372 wide with 10px corners, the number and labels over the title,
// the picture it was written with, and one row — remove, edit, copy and
// Retake as the black pill.

import { test, expect, storedNotes } from "../fixtures.mjs";

const host = (p) => p.locator("#annot-host");

/** A note with everything on it: labels, a priority, a description. */
async function write(page, target, title, { desc = "", label = "Bug", priority = "must" } = {}) {
  await page.locator(target).click();
  const card = host(page).locator(".card");
  await card.locator("#t").fill(desc ? `${title}\n${desc}` : title);
  await card.locator('[data-act="labels"]').click();
  await card.locator(`.note-menu [data-l="${label}"]`).click();
  await card.locator('[data-act="priority"]').click();
  await card.locator(`.note-menu [data-p="${priority}"]`).click();
  await card.locator('[data-act="add"]').click();
  await expect(host(page).locator(".panel .note-row")).toHaveCount(1);
}

/** The card a second press on the marker opens. */
async function open(page) {
  await host(page).locator(".marker").first().click();
  const card = host(page).locator(".card.detail");
  await expect(card).toBeVisible();
  return card;
}

test("the note opens on a second press, and reads as the design does", async ({ demo, seed }) => {
  await seed();
  const page = await demo();
  await write(page, '[data-testid="hero-heading"]', "Headline is too long", { desc: "Cut it to six words." });
  const card = await open(page);

  // The number and what it was tagged with sit over the title.
  await expect(card.locator(".d-meta .n")).toHaveText("#1");
  await expect(card.locator(".d-meta .tag.must")).toHaveText("# Must");
  await expect(card.locator(".d-meta .tag").last()).toHaveText("# Bug");
  // Who wrote it sits above the number, not beside it.
  await expect(card.locator(".d-who")).toContainText("Test Reviewer");
  expect(
    await card.evaluate(
      (c) =>
        c.querySelector(".d-who").compareDocumentPosition(c.querySelector(".d-meta")) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ),
  ).toBeTruthy();
  await expect(card.locator("h4")).toHaveText("Headline is too long");
  await expect(card.locator(".d-desc")).toHaveText("Cut it to six words.");
  await expect(card.locator(".d-shot img")).toHaveCount(1);

  // The measurements are the design's own.
  const look = await card.evaluate((c) => {
    const px = (n, p) => parseFloat(getComputedStyle(n)[p]);
    const ico = c.querySelector('[data-act="del"]');
    const pill = c.querySelector(".d-retake");
    return {
      width: px(c, "width"),
      radius: px(c, "borderTopLeftRadius"),
      shot: px(c.querySelector(".d-shot"), "maxHeight"),
      shotH: px(c.querySelector(".d-shot"), "height"),
      imgH: px(c.querySelector(".d-shot img"), "height"),
      ico: [px(ico, "width"), px(ico, "height")],
      pill: [px(pill, "minWidth"), px(pill, "height")],
      pillBg: getComputedStyle(pill).backgroundColor,
      icons: [...c.querySelectorAll(".d-icons .d-ico")].map((b) => b.dataset.act),
    };
  });
  expect(look.width).toBe(372);
  expect(look.radius).toBe(10);
  // 202 is the most the window may be, not what it is: as a fixed height it
  // sat a landscape crop in eighty pixels of grey with the picture floating in
  // the middle of it.
  expect(look.shot).toBe(202);
  expect(look.shotH).toBeLessThanOrEqual(202);
  // No letterbox: the window is as tall as the picture in it.
  expect(Math.round(look.shotH - look.imgH)).toBeLessThanOrEqual(1);
  expect(look.ico).toEqual([32, 32]);
  expect(look.pill).toEqual([102, 29]);
  // Retake is a filled primary, and the primary is near-black.
  expect(look.pillBg).toBe("rgb(41, 37, 36)");
  expect(look.icons).toEqual(["del", "edit", "copyref"]);
});

test("every control on it does its job", async ({ demo, seed, worker, context, fake }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"], { origin: fake.url });
  await seed();
  const page = await demo();
  await write(page, '[data-testid="hero-heading"]', "Headline is too long");

  let card = await open(page);

  // Copy the reference.
  await card.locator('[data-act="copyref"]').click();
  await expect(card.locator('[data-line="ref"]')).toHaveText("Copied.");
  // The reference is the note's number, what it is on, and where — not its title.
  expect(await page.evaluate(() => navigator.clipboard.readText())).toContain("#1 · Heading");

  // Edit opens the note back in the card it was written in.
  await card.locator('[data-act="edit"]').click();
  const editor = host(page).locator(".card.compose").first();
  await expect(editor.locator("#t")).toHaveValue("Headline is too long");
  await editor.locator('[data-act="cancel"]').first().click();

  // Retake takes a second picture and shows both.
  card = host(page).locator(".card.detail");
  await card.locator('[data-act="retake"]').click();
  await expect(card.locator(".d-shot .shots")).toHaveClass(/two/, { timeout: 15_000 });
  await expect(card.locator(".d-shot figcaption")).toHaveText(["Before", "After"]);
  await expect(card.locator('[data-act="retake"]')).toHaveText("Retake again");

  // ✕ closes it and keeps the note.
  await card.locator('[data-act="close"]').click();
  await expect(host(page).locator(".card")).toHaveCount(0);
  await expect(host(page).locator(".panel .note-row")).toHaveCount(1);

  // Remove takes the note away, with the undo the panel has always offered.
  card = await open(page);
  await card.locator('[data-act="del"]').click();
  await expect(host(page).locator(".panel .note-row")).toHaveCount(0);
  await expect(host(page).locator(".panel #hint")).toContainText("Gone.");
  await host(page).locator('.panel #hint [data-act="undo"]').click();
  await expect(host(page).locator(".panel .note-row")).toHaveCount(1);
  const saved = await storedNotes(worker);
  expect(saved[0].title).toBe("Headline is too long");
});

test("what Annot said can be taken back down", async ({ demo, seed }) => {
  await seed();
  const page = await demo();
  await write(page, '[data-testid="hero-heading"]', "Headline is too long");

  // A line stays said until something else is said, which on one the reviewer
  // has read and acted on is a line over the footer for the rest of the
  // session with nothing to press.
  await host(page).locator(".marker").first().click();
  await host(page).locator('.card [data-act="del"]').click();
  const hint = host(page).locator(".panel #hint");
  await expect(hint).toContainText("Gone.");

  await hint.locator('[data-act="hint-off"]').click();
  await expect(hint).not.toContainText("Gone.");
  await expect(hint.locator('[data-act="hint-off"]')).toHaveCount(0);
  // And the line it falls back to is the one the footer always carries.
  await expect(hint).toHaveClass(/hint/);
});

test("a note sent onward links to it, and a note with nothing to show has no picture", async ({
  demo,
  seed,
  worker,
}) => {
  await seed();
  const page = await demo();
  await write(page, '[data-testid="hero-heading"]', "Headline is too long");

  // As if it had been sent, and its picture had been refused. The pictures
  // live beside the list, so taking one away means taking away its own key.
  await worker.evaluate(async () => {
    const key = Object.keys(await chrome.storage.local.get(null)).find((k) => k.startsWith("notes:"));
    const notes = (await chrome.storage.local.get(key))[key];
    await chrome.storage.local.remove(notes.map((n) => `shot:${n.id}`));
    await chrome.storage.local.set({
      [key]: notes.map((n) => ({
        ...n,
        screenshot: null,
        sent: { gid: "9", url: "https://app.asana.com/0/1/9", at: Date.now() },
      })),
    });
  });
  await page.reload();
  await host(page).locator(".bar").waitFor();

  const card = await open(page);
  await expect(card.locator(".d-shot")).toHaveCount(0);
  await expect(card.locator(".d-head")).toContainText("No screenshot");
  const link = card.locator(".d-meta a.out");
  await expect(link).toHaveText(/In Asana/);
  await expect(link).toHaveAttribute("href", "https://app.asana.com/0/1/9");
  await expect(link).toHaveAttribute("rel", "noopener noreferrer");
});

test("the picture opens full window, at its own pixels", async ({ demo, seed, worker }) => {
  await seed();
  const page = await demo();
  await write(page, '[data-testid="hero-heading"]', "Headline is too long");
  const card = await open(page);

  // A note's evidence is unreadable at 324 by 202. Pressing it opens it over
  // the page.
  await card.locator(".d-open").click();
  const box = host(page).locator(".lightbox");
  await expect(box).toBeVisible();
  const view = page.viewportSize();
  const on = await box.boundingBox();
  expect(Math.round(on.width)).toBe(view.width);
  expect(Math.round(on.height)).toBe(view.height);

  // The picture is the same one, and it is worth opening: it is far bigger
  // than the 202px window in the card.
  const shown = await box.locator("img").evaluate((n) => ({ w: n.naturalWidth, h: n.naturalHeight, src: n.src }));
  expect(shown.w).toBeGreaterThan(700);
  expect(shown.w).toBeGreaterThan((await card.locator(".d-shot").boundingBox()).width * 2);
  const it = (await storedNotes(worker))[0];
  expect(shown.src).toBe(it.screenshot);

  // It opens at the size it was on screen, and the − and + under it step from
  // there. There is no "fit" and no "actual size": both are words for a
  // picture you have to do something to before you can read it.
  const level = box.locator(".lb-lvl");
  // The picture grows over 200ms, so the width is waited for rather than read.
  const wide = () => box.locator("img").evaluate((n) => Math.round(parseFloat(getComputedStyle(n).width)));
  const settles = (px) => expect.poll(wide, { timeout: 4000 }).toBe(px);
  await expect(level).toHaveText("1×");
  await settles(shown.w);
  // Nowhere below it: 1× is the floor, and it is where it opens.
  await expect(box.locator('[data-act="out"]')).toBeDisabled();
  // The controls are under the picture, where the hand already is.
  const foot = await box.locator(".lb-foot").boundingBox();
  const stage = await box.locator(".lb-stage").boundingBox();
  expect(foot.y).toBeGreaterThanOrEqual(stage.y + stage.height - 1);

  await box.locator('[data-act="in"]').click();
  await expect(level).toHaveText("1.5×");
  await settles(Math.round(shown.w * 1.5));
  await box.locator('[data-act="in"]').click();
  await expect(level).toHaveText("2×");
  await settles(shown.w * 2);

  await box.locator('[data-act="in"]').click();
  await expect(level).toHaveText("3×");
  await box.locator('[data-act="in"]').click();
  await expect(level).toHaveText("4×");
  await expect(box.locator('[data-act="in"]')).toBeDisabled();

  // Pressing the picture at the top starts again at the bottom.
  await box.locator("img").click();
  await expect(level).toHaveText("1×");
  // The keyboard walks the same steps, and 0 goes back to where it opened,
  // which is 1×.
  await page.keyboard.press("+");
  await expect(level).toHaveText("1.5×");
  await page.keyboard.press("0");
  await expect(level).toHaveText("1×");

  // Escape closes the picture and leaves the note open behind it.
  await page.keyboard.press("Escape");
  await expect(box).toHaveCount(0);
  await expect(host(page).locator(".card.detail")).toBeVisible();
});

test("before and after are two pictures in the same window", async ({ demo, seed }) => {
  await seed();
  const page = await demo();
  await write(page, "#pricing-copy", "Middle tier is wrong");
  const card = await open(page);
  await card.locator('[data-act="retake"]').click();
  await expect(card.locator(".d-shot .shots")).toHaveClass(/two/, { timeout: 15_000 });

  // Opening the second one opens on it, and the arrows move between them.
  await card.locator(".d-open").nth(1).click();
  const box = host(page).locator(".lightbox");
  await expect(box.locator(".lb-cap")).toContainText("After");
  await box.locator('[data-act="prev"]').click();
  await expect(box.locator(".lb-cap")).toContainText("Before");
  await page.keyboard.press("ArrowRight");
  await expect(box.locator(".lb-cap")).toContainText("After");

  // A press anywhere off the picture and its tools closes it.
  await box.click({ position: { x: 5, y: 300 } });
  await expect(box).toHaveCount(0);
});

// The offer to point a guessing marker at something is its own line under the
// reason, not a pill dropped into the middle of one. Inline, it broke the
// sentence across itself and left the last word stranded beside a control
// twice the height of the type it was sitting in.
test("the offer to point at it stands under the reason, not inside it", async ({ demo, seed }) => {
  await seed();
  const page = await demo();
  await page.locator('[data-testid="hero-heading"]').click();
  await host(page).locator(".card #t").fill("On something that will not last");
  await host(page).locator('.card [data-act="add"]').click();
  await expect(host(page).locator(".panel .note-row")).toHaveCount(1);

  // The next build rebuilt it: the selector no longer matches, but something on
  // the screen still says what it said — which is the state where pointing at
  // the right one is worth offering. (Where nothing is found at all there is
  // nothing to point at, and that card has two buttons instead.)
  await page.evaluate(() => {
    const n = document.querySelector('[data-testid="hero-heading"]');
    const copy = document.createElement(n.tagName);
    copy.textContent = n.textContent;
    n.replaceWith(copy);
  });
  await page.waitForTimeout(600);
  await host(page).locator(".panel .note-row .open").first().click();

  const point = host(page).locator('.card.detail [data-act="repoint"]');
  await expect(point).toBeVisible();

  const laid = await host(page)
    .locator(".card.detail")
    .evaluate((c) => {
      const why = [...c.querySelectorAll(".fine")].find((n) => /wording/i.test(n.textContent));
      const b = c.querySelector('[data-act="repoint"]');
      return {
        insideTheSentence: !!why?.contains(b),
        sentenceBottom: why.getBoundingClientRect().bottom,
        buttonTop: b.getBoundingClientRect().top,
        sentenceLeft: Math.round(why.getBoundingClientRect().left),
        buttonLeft: Math.round(b.getBoundingClientRect().left),
      };
    });
  // Not a child of the sentence, and standing below it rather than within it.
  expect(laid.insideTheSentence).toBe(false);
  expect(laid.buttonTop).toBeGreaterThanOrEqual(laid.sentenceBottom - 1);
  // And starting where the sentence starts, not wherever the text ran out.
  expect(Math.abs(laid.buttonLeft - laid.sentenceLeft)).toBeLessThanOrEqual(1);
});

// An annotation whose element the prototype no longer has anywhere. It was not
// obvious that anything was missing, and the card offered four things to do
// with it — edit it against nothing, photograph nothing, copy a reference to
// nothing, point at nothing. There are two things a reviewer does with one of
// these: say the thing was done, or say it is not wanted.
test("an annotation whose element is gone says so, and offers the two things left", async ({
  demo,
  seed,
  page: _p,
  worker,
}) => {
  void _p;
  await seed();
  const page = await demo();
  await page.locator('[data-testid="hero-heading"]').click();
  await host(page).locator(".card #t").fill("On something the next build drops");
  await host(page).locator('.card [data-act="add"]').click();
  await expect(host(page).locator(".panel .note-row")).toHaveCount(1);

  // The next build does not have it, and the reviewer comes back to that screen.
  await page.addInitScript(() => {
    addEventListener("DOMContentLoaded", () => {
      const go = () => document.querySelector('[data-testid="hero-heading"]')?.remove();
      go();
      setTimeout(go, 50);
      setTimeout(go, 200);
    });
  });
  await page.reload();
  await page.locator("#annot-host .bar").waitFor();
  await host(page).locator('.bar [data-act="feedback"]').click();

  // The list says it, so it is answerable without opening each one.
  await expect(host(page).locator(".panel .note-row .pill.gone")).toHaveCount(1, { timeout: 10_000 });

  await host(page).locator(".panel .note-row .open").first().click();
  const acts = host(page).locator(".card.detail .d-acts");
  await expect(acts).toBeVisible();

  // Two buttons, and only two. Nothing to edit against, photograph or point at.
  await expect(acts.locator("button")).toHaveCount(2);
  await expect(host(page).locator('.card.detail [data-act="fixed"]')).toBeVisible();
  await expect(host(page).locator('.card.detail [data-act="del"]')).toBeVisible();
  await expect(host(page).locator('.card.detail [data-act="retake"]')).toHaveCount(0);
  await expect(host(page).locator('.card.detail [data-act="edit"]')).toHaveCount(0);
  await expect(host(page).locator('.card.detail [data-act="copyref"]')).toHaveCount(0);
  await expect(host(page).locator('.card.detail [data-act="repoint"]')).toHaveCount(0);

  // Fixed takes it off the list, and says a different thing about why.
  await host(page).locator('.card.detail [data-act="fixed"]').click();
  await expect(host(page).locator(".panel .note-row")).toHaveCount(0);
  const undo = host(page).locator('[data-act="undo"]');
  await expect(undo).toBeVisible();
  await undo.click();
  await expect(host(page).locator(".panel .note-row")).toHaveCount(1);
  expect(await storedNotes(worker)).toHaveLength(1);
});
