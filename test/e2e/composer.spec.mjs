// Writing the tenth note of a review. What the ninth was filed under, and the
// design on the clipboard that says what the thing should have looked like.

import { test, expect, storedNotes } from "../fixtures.mjs";

const host = (p) => p.locator("#annot-host");

async function compose(page, target) {
  await page.locator(target).click();
  await expect(host(page).locator(".card #t")).toBeVisible();
  return host(page).locator(".card");
}

async function write(page, target, title, { priority, label } = {}) {
  const rows = host(page).locator(".panel .note-row");
  const before = await rows.count();
  const card = await compose(page, target);
  await card.locator("#t").fill(title);
  if (priority) {
    await card.locator('[data-act="priority"]').click();
    await card.locator(`[data-p="${priority}"]`).click();
  }
  if (label !== undefined) {
    await card.locator('[data-act="labels"]').click();
    // Set exactly, rather than pressing: a new note starts on the last one's
    // labels, so what a test wants is the list it names and nothing else.
    for (const row of await card.locator("[data-l]").all()) {
      const want = (await row.getAttribute("data-l")) === label;
      if (((await row.getAttribute("aria-checked")) === "true") !== want) await row.click();
    }
    await card.locator('[data-act="labels"]').click();
  }
  await card.locator('[data-act="add"]').click();
  await expect(rows).toHaveCount(before + 1);
}

/** Puts a small PNG on the clipboard and pastes it into the focused field. */
async function pasteImage(page, card, field = "#t") {
  await card.locator(field).focus();
  await page.evaluate(
    ({ sel }) => {
      const canvas = document.createElement("canvas");
      canvas.width = 40;
      canvas.height = 30;
      const ctx = canvas.getContext("2d");
      ctx.fillStyle = "#9fe870";
      ctx.fillRect(0, 0, 40, 30);
      return new Promise((done) =>
        canvas.toBlob((blob) => {
          const dt = new DataTransfer();
          dt.items.add(new File([blob], "design.png", { type: "image/png" }));
          const root = document.getElementById("annot-host").shadowRoot;
          root
            .querySelector(`.card ${sel}`)
            .dispatchEvent(new ClipboardEvent("paste", { clipboardData: dt, bubbles: true, cancelable: true }));
          done();
        }, "image/png"),
      );
    },
    { sel: field },
  );
}

test("a new note starts where the last one was filed", async ({ demo, seed, worker }) => {
  await seed();
  const page = await demo();
  await write(page, '[data-testid="hero-heading"]', "The first one", { priority: "must", label: "Design" });

  // The second composer opens already labelled the same way, and says so at
  // the top rather than carrying a label nobody knew was there.
  const card = await compose(page, "#pricing-copy");
  await expect(card.locator("#noteTags")).toBeVisible();
  await expect(card.locator("#noteTags")).toHaveText(/Design/);
  // Priority is not carried: how badly a thing is wanted is a judgment about
  // that one thing, and having none is a real answer.
  await expect(card.locator("#noteTags")).not.toHaveText(/Must/);

  await card.locator("#t").fill("The second one");
  await card.locator('[data-act="add"]').click();
  await expect(host(page).locator(".panel .note-row")).toHaveCount(2);

  const saved = await storedNotes(worker);
  expect(saved[1].labels).toEqual(["Design"]);
  expect(saved[1].priority).toBe(null);
});

test("what has been picked reads label first, and is the way to change it", async ({ demo, seed }) => {
  await seed();
  const page = await demo();
  const card = await compose(page, '[data-testid="hero-heading"]');

  await card.locator('[data-act="labels"]').click();
  await card.locator('.note-menu [data-l="Bug"]').click();
  await card.locator('[data-act="priority"]').click();
  await card.locator('.note-menu [data-p="nice"]').click();
  // The menu stands over the card while it is open, tags and field and all,
  // and the toolbar icon that opened it is what shuts it again.
  await card.locator('[data-act="priority"]').click();
  await expect(card.locator(".note-menu")).toHaveCount(0);

  // The label is what the annotation is; the priority is a judgment about it,
  // and it used to be printed first.
  const tags = card.locator("#noteTags .tag");
  await expect(tags).toHaveText(["Bug", "Nice"]);
  // The five Annot ships with carry their own picture.
  await expect(tags.first().locator("img")).toHaveCount(1);

  // And the word is the control: pressing it opens the menu that set it,
  // rather than sending the reviewer back to the icon in the toolbar.
  await tags.first().click();
  await expect(card.locator('.note-menu [data-l="Bug"]')).toHaveAttribute("aria-checked", "true");
  await card.locator('.note-menu [data-l="Bug"]').click();
  await card.locator('[data-act="labels"]').click();
  await expect(card.locator(".note-menu")).toHaveCount(0);
  await expect(card.locator("#noteTags .tag")).toHaveText(["Nice"]);

  await card.locator("#noteTags .tag").first().click();
  await expect(card.locator('.note-menu [data-p="nice"]')).toHaveAttribute("aria-checked", "true");
});

test("what was carried over can be taken off, and is not treated as unsaved work", async ({ demo, seed }) => {
  await seed();
  const page = await demo();
  await write(page, '[data-testid="hero-heading"]', "The first one", { label: "Bug" });

  const card = await compose(page, "#pricing-copy");
  await expect(card.locator("#noteTags")).toHaveText(/Bug/);

  // Nothing typed and nothing changed: Escape closes it without a question,
  // because a carried-over label is not something the reviewer would miss.
  await card.locator("#t").press("Escape");
  await expect(host(page).locator(".card")).toHaveCount(0);

  // Changing it, though, is work like any other.
  const again = await compose(page, "#pricing-copy");
  await again.locator('[data-act="labels"]').click();
  await again.locator('[data-l="Bug"]').click();
  await expect(again.locator("#noteTags")).toBeHidden();
  // Escape belongs to the open menu first, and to the note after it.
  await again.locator("#t").press("Escape");
  await expect(again.locator(".note-menu")).toHaveCount(0);
  await again.locator("#t").press("Escape");
  await expect(again.locator(".discard")).toContainText("Throw this one away?");
});

test("the first note of a cleared list starts on nothing", async ({ demo, seed }) => {
  await seed();
  const page = await demo();
  await write(page, '[data-testid="hero-heading"]', "The first one", { priority: "must", label: "Bug" });

  await host(page).locator(".panel [data-pick]").first().click();
  await host(page).locator('.panel [data-act="bulk-del"]').click();
  await expect(host(page).locator(".panel .note-row")).toHaveCount(0);

  const card = await compose(page, "#pricing-copy");
  await expect(card.locator("#noteTags")).toBeHidden();
});

test("a picture on the clipboard can be pasted into the note it is about", async ({ demo, seed, worker }) => {
  await seed();
  const page = await demo();
  const card = await compose(page, '[data-testid="hero-heading"]');

  await pasteImage(page, card);
  await expect(card.locator("#refShelf img")).toBeVisible();
  await expect(card.locator("#micNote")).toHaveText("Picture attached.");
  // The field is left alone: a pasted picture is not text in the note.
  await expect(card.locator("#t")).toHaveValue("");

  await card.locator("#t").fill("Should look like this");
  await card.locator('[data-act="add"]').click();
  await expect(host(page).locator(".panel .note-row")).toHaveCount(1);

  const saved = await storedNotes(worker);
  expect(saved[0].ref.startsWith("data:image/jpeg")).toBe(true);
  // Re-encoded rather than stored as it arrived.
  expect(saved[0].ref).not.toContain("image/png");

  // And it is on the note when the note is opened.
  await host(page).locator(".marker").first().click();
  await expect(host(page).locator(".card .ref img")).toBeVisible();
  await expect(host(page).locator(".card .ref figcaption")).toHaveText("Pasted with this note");
});

test("a pasted picture counts as work, and can be taken off again", async ({ demo, seed }) => {
  await seed();
  const page = await demo();
  const card = await compose(page, '[data-testid="hero-heading"]');

  await pasteImage(page, card);
  // Nothing typed, but there is something to lose.
  await card.locator("#t").press("Escape");
  await expect(card.locator(".discard")).toContainText("Throw this one away?");
  await card.locator('[data-act="stay"]').click();

  await card.locator('[data-act="drop-ref"]').click();
  await expect(card.locator("#refShelf")).toBeHidden();
  await card.locator("#t").press("Escape");
  await expect(host(page).locator(".card")).toHaveCount(0);
});

test("a picture can be pasted into a note that is already written", async ({ demo, seed, worker }) => {
  await seed();
  const page = await demo();
  await write(page, '[data-testid="hero-heading"]', "Headline is too long");

  await host(page).locator(".marker").first().click();
  await host(page).locator('.card [data-act="edit"]').click();
  const card = host(page).locator(".card");

  await pasteImage(page, card, "#t");
  await expect(card.locator("#refShelf img")).toBeVisible();
  await card.locator('[data-act="save"]').click();

  await expect(host(page).locator(".card .ref img")).toBeVisible();
  const saved = await storedNotes(worker);
  expect(saved[0].ref.startsWith("data:image/jpeg")).toBe(true);
  expect(saved[0].title).toBe("Headline is too long");
});

test("a line written before can be put in again", async ({ demo, seed, worker }) => {
  await seed();
  const page = await demo();

  // Nothing has been written yet, so there is nothing to offer and the
  // toolbar is the three tools it has always been.
  let card = await compose(page, '[data-testid="hero-heading"]');
  await expect(card.locator('[data-act="again"]')).toHaveCount(0);
  await card.locator("#t").fill("Spacing is off");
  await card.locator('[data-act="add"]').click();
  await expect(host(page).locator(".panel .note-row")).toHaveCount(1);

  card = await compose(page, "#pricing-copy");
  const again = card.locator('[data-act="again"]');
  await expect(again).toBeVisible();
  // It joins the row rather than replacing anything in it.
  const order = await card.evaluate((c) =>
    [...c.querySelector(".note-icons").children].map(
      (n) => n.dataset.act || (n.classList.contains("mic") ? "mic" : n.className),
    ),
  );
  // No mic in this row: that one only exists with a key that can hear, and
  // voice.spec is where it is checked.
  expect(order).toEqual(["labels", "priority", "again"]);

  await again.click();
  await expect(card.locator(".note-menu .opt.line")).toHaveText(["Spacing is off"]);
  await card.locator('[data-line="Spacing is off"]').click();

  // Put in where the cursor was, and left there to be built on.
  await expect(card.locator("#t")).toHaveValue("Spacing is off");
  await expect(card.locator(".note-menu")).toHaveCount(0);
  await card.locator("#t").pressSequentially(" here too");
  await expect(card.locator("#t")).toHaveValue("Spacing is off here too");

  await card.locator('[data-act="add"]').click();
  await expect(host(page).locator(".panel .note-row")).toHaveCount(2);
  const saved = await storedNotes(worker);
  expect(saved[1].title).toBe("Spacing is off here too");
});

test("the same line twice is offered once, newest first", async ({ demo, seed }) => {
  await seed();
  const page = await demo();
  await write(page, '[data-testid="hero-heading"]', "Spacing is off");
  await write(page, "#pricing-copy", "Copy is unclear");
  await write(page, "#hero-copy", "Spacing is off");

  const card = await compose(page, "#deep-copy");
  await card.locator('[data-act="again"]').click();
  await expect(card.locator(".note-menu .opt.line")).toHaveText(["Spacing is off", "Copy is unclear"]);
});

// The toolbar's lists grow upwards, and five labels grew far enough to reach
// the head — where the ✕ stands above them and painted straight through the
// rows. The ✕ is the only way to put the card away, so it is not what gives.
test("a toolbar list stops short of the card's ✕", async ({ demo, seed }) => {
  await seed();
  const page = await demo();
  const card = await compose(page, '[data-testid="hero-heading"]');

  await card.locator('[data-act="labels"]').click();
  const menu = card.locator(".note-menu");
  await expect(menu.locator(".opt")).toHaveCount(5);

  const [x, m] = await Promise.all([card.locator(".note-x").boundingBox(), menu.boundingBox()]);
  expect(m.y).toBeGreaterThanOrEqual(x.y + x.height);
  // Clipping is not losing: whatever does not fit is scrolled to.
  const cut = await menu.evaluate((n) => n.scrollHeight - n.clientHeight);
  if (cut > 0) {
    await menu.locator('[data-l="Idea"]').scrollIntoViewIfNeeded();
    const last = await menu.locator('[data-l="Idea"]').boundingBox();
    const box = await menu.boundingBox();
    expect(last.y + last.height).toBeLessThanOrEqual(box.y + box.height + 1);
  }
  await expect(menu.locator('[data-l="Idea"]')).toBeVisible();
});

// The caret is drawn at the text's own origin. With the whole of the card's
// gutter on the wrapper, that origin was the first glyph's, and the W of the
// placeholder had a caret through it.
test("the caret has room, and the field still keeps the card's gutter", async ({ demo, seed }) => {
  await seed();
  const page = await demo();
  const card = await compose(page, '[data-testid="hero-heading"]');

  const m = await card.evaluate((c) => {
    const ta = c.querySelector("#t");
    const cs = getComputedStyle(ta);
    const card0 = c.getBoundingClientRect().left;
    const ta0 = ta.getBoundingClientRect().left;
    // The line under the field, which keeps the card's own 16px gutter — the
    // toolbar below it is at 10, because icon buttons carry their own.
    const under = c.querySelector(".microw");
    const row0 = under.getBoundingClientRect().left + parseFloat(getComputedStyle(under).paddingLeft);
    return {
      pad: parseFloat(cs.paddingLeft),
      box: +(ta0 - card0).toFixed(1),
      text: +(ta0 + parseFloat(cs.paddingLeft) - card0).toFixed(1),
      under: +(row0 - card0).toFixed(1),
    };
  });

  // Room to the left of the first glyph for the caret to stand in...
  expect(m.pad).toBeGreaterThanOrEqual(2);
  expect(m.box).toBeLessThan(m.text);
  // ...and the text still begins where the line under it does, which is the
  // card's own gutter: the room comes out of the wrapper, not off the edge.
  expect(Math.abs(m.text - m.under)).toBeLessThanOrEqual(1);
});

// The row was two icons and a character. `↩` is a glyph of whatever face the
// card is set in, at whatever size the button inherited, on its own baseline —
// so it came out smaller and lighter than the two beside it, which are masked
// out of icons/ui at 20px. Everything in this row is one of those now.
test("every icon in the toolbar is an icon, not a letter", async ({ demo, seed }) => {
  await seed();
  const page = await demo();

  // A line written before is what puts the third one in the row.
  let card = await compose(page, '[data-testid="hero-heading"]');
  await card.locator("#t").fill("Spacing is off");
  await card.locator('[data-act="add"]').click();
  await expect(host(page).locator(".panel .note-row")).toHaveCount(1);

  card = await compose(page, "#pricing-copy");
  const tools = await card.evaluate((c) =>
    [...c.querySelectorAll(".note-icons .tool")].map((b) => {
      const g = b.querySelector(".glyph");
      const r = g?.getBoundingClientRect();
      return {
        act: b.dataset.act,
        masked: !!g && getComputedStyle(g).maskImage !== "none",
        // Nothing but the icon: a stray character would show up here.
        text: b.textContent.trim(),
        w: Math.round(r?.width ?? 0),
        h: Math.round(r?.height ?? 0),
        top: Math.round(r?.top ?? 0),
      };
    }),
  );

  expect(tools.map((t) => t.act)).toEqual(["labels", "priority", "again"]);
  for (const t of tools) {
    expect(t.masked, t.act).toBe(true);
    expect(t.text, t.act).toBe("");
  }
  // One size, one line: they are the same icon pipeline or they are not level.
  expect(new Set(tools.map((t) => `${t.w}x${t.h}@${t.top}`)).size).toBe(1);
});
