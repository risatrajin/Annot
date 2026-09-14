// What the reviewer can make their own.
//
// Four things: which lines an annotation carries, what a new one starts as,
// the words for the labels and the priorities, and the overlay's own size.
// Every one of them is checked where it lands — in the report, in what is
// sent, on the page — rather than in the switch that sets it.

import { test, expect, choose, openSettings, sendNow } from "../fixtures.mjs";

const host = (p) => p.locator("#annot-host");

async function addNote(page, target, title) {
  const before = await host(page).locator(".panel .note-row").count();
  await page.locator(target).click();
  await host(page).locator(".card #t").fill(title);
  await host(page).locator('.card [data-act="add"]').click();
  await expect(host(page).locator(".panel .note-row")).toHaveCount(before + 1);
}

const openReport = async (page) => {
  const [report] = await Promise.all([
    page.context().waitForEvent("page"),
    page.locator('#annot-host .panel [data-act="report"]').click(),
  ]);
  await report.waitForLoadState();
  return report;
};

test("an annotation carries the lines the reviewer left on, in the report", async ({ demo, seed }) => {
  await seed();
  const page = await demo();
  await addNote(page, '[data-testid="hero-heading"]', "Headline is too long");

  // All of them, to start with. Who wrote it is on the cover rather than under
  // every annotation — one reviewer's name printed thirty times is thirty grey
  // lines saying what the first page already said — and the same for the
  // browser and the screen it was written on.
  let report = await openReport(page);
  const meta = report.locator("section.note .meta");
  await expect(meta).toContainText("On ");
  await expect(report.locator(".cover .sub")).toContainText("Test Reviewer");
  await expect(meta).not.toContainText("Test Reviewer");
  await expect(meta).toContainText(new URL(page.url()).pathname.split("/").pop() || "demo");
  await expect(report.locator("section.note img")).toHaveCount(1);
  await report.close();

  // Three of them off, and the report says three fewer things.
  const modal = await openSettings(page, "annotations");
  for (const id of ["field-author", "field-page", "field-screenshot"]) await modal.locator(`#${id}`).click();
  await modal.locator('[data-act="close"]').click();

  report = await openReport(page);
  await expect(report.locator("section.note img")).toHaveCount(0);
  // The cover line drops the reporter with it: it is the same preference.
  await expect(report.locator(".cover .sub")).not.toContainText("Test Reviewer");
  // And what the note actually says is never a preference.
  await expect(report.locator("section.note h2")).toContainText("Headline is too long");
  await report.close();

  // Nothing is left with no meta line at all — the row is dropped, not emptied.
  const modal2 = await openSettings(page, "annotations");
  for (const id of ["field-element", "field-device", "field-version", "field-browser"])
    await modal2.locator(`#${id}`).click();
  await modal2.locator('[data-act="close"]').click();
  report = await openReport(page);
  await expect(report.locator("section.note .meta")).toHaveCount(0);
  await report.close();
});

test("what every annotation shares goes on the cover; what they disagree on stays on them", async ({
  demo,
  seed,
  fake,
  worker,
}) => {
  await seed();
  const page = await demo();
  await addNote(page, '[data-testid="hero-heading"]', "Headline is too long");
  // A second annotation from someone else — two people reviewing the same
  // prototype in the same browser is what a shared machine looks like.
  await worker.evaluate(async (origin) => {
    const key = `notes:${origin}`;
    const { [key]: list } = await chrome.storage.local.get(key);
    await chrome.storage.local.set({
      [key]: [...list, { ...list[0], id: "n-other", title: "Pricing is wrong", author_name: "Someone Else" }],
    });
  }, fake.url);
  await expect(page.locator("#annot-host .panel .note-row")).toHaveCount(2);

  const report = await openReport(page);
  // They disagree, so each carries its own and the cover carries neither.
  await expect(report.locator(".cover .sub")).not.toContainText("Test Reviewer");
  await expect(report.locator("section.note").first().locator(".meta")).toContainText("Test Reviewer");
  await expect(report.locator("section.note").nth(1).locator(".meta")).toContainText("Someone Else");
  await report.close();
});

test("a line switched off is a line the destination never sees", async ({ demo, seed, fake }) => {
  await seed();
  const page = await demo();

  const modal = await openSettings(page, "annotations");
  await modal.locator("#field-author").click();
  await modal.locator("#field-browser").click();
  await modal.locator("#field-screenshot").click();
  await modal.locator('[data-act="close"]').click();

  await addNote(page, '[data-testid="hero-heading"]', "Headline is too long");
  await sendNow(host(page).locator(".panel"));
  await expect(host(page).locator(".panel .note-row.sent")).toHaveCount(1, { timeout: 20_000 });

  const sub = [...fake.state.tasks.values()].find((t) => t.parent);
  expect(sub.notes).toContain("Annot ref:");
  expect(sub.notes).toContain("On: ");
  expect(sub.notes).not.toContain("Reported by:");
  expect(sub.notes).not.toContain("Browser:");
  // The picture is one of the lines, so it is not attached either.
  expect(fake.state.attachments).toHaveLength(0);
});

test("a new annotation starts on the label and priority the reviewer picked", async ({ demo, seed }) => {
  await seed();
  const page = await demo();

  const modal = await openSettings(page, "annotations");
  await modal.locator("#setStartLabel").selectOption("Design");
  await choose(page, "setStartPrio", "should");
  await modal.locator('[data-act="close"]').click();

  await page.locator('[data-testid="hero-heading"]').click();
  const card = host(page).locator(".card");
  await expect(card.locator("#noteTags")).toContainText("# Design");
  await expect(card.locator("#noteTags")).toContainText("Should");
  await card.locator("#t").fill("Starts filed");
  await card.locator('[data-act="add"]').click();
  await expect(host(page).locator(".panel .note-row")).toHaveCount(1);

  // The second note keeps the first one's labels, as it always has — the
  // default is what the first one starts with, not a rule applied forever.
  await addNote(page, "#pricing-copy", "The one after");
  await expect(host(page).locator(".panel .note-row")).toHaveCount(2);
});

test("a label can be renamed, and the annotations filed under it come along", async ({ demo, seed, worker }) => {
  await seed();
  const page = await demo();

  await page.locator('[data-testid="hero-heading"]').click();
  const card = host(page).locator(".card");
  await card.locator('[data-act="labels"]').click();
  await card.locator('.note-menu [data-l="Bug"]').click();
  await card.locator('[data-act="labels"]').click();
  await card.locator("#t").fill("Filed under Bug");
  await card.locator('[data-act="add"]').click();
  await expect(host(page).locator(".panel .note-row")).toHaveCount(1);

  const modal = await openSettings(page, "annotations");
  const first = modal.locator("#setLabels .lrow input").first();
  await first.fill("Defect");
  await first.blur();
  await expect(modal.locator("#setLabels .lrow input").first()).toHaveValue("Defect");
  await modal.locator('[data-act="close"]').click();

  const labels = await worker.evaluate(async () => {
    const all = await chrome.storage.local.get(null);
    const key = Object.keys(all).find((k) => k.startsWith("notes:"));
    return all[key][0].labels;
  });
  expect(labels).toEqual(["Defect"]);
});

test("labels can be reordered, and that is the order they are offered in", async ({ demo, seed }) => {
  await seed();
  const page = await demo();
  const modal = await openSettings(page, "annotations");

  await expect(modal.locator("#setLabels .lrow input").first()).toHaveValue("Bug");
  // The first row cannot go up, and the last cannot go down.
  await expect(modal.locator("#setLabels .lrow").first().locator("[data-up]")).toBeDisabled();
  await expect(modal.locator("#setLabels .lrow").last().locator("[data-down]")).toBeDisabled();

  await modal.locator("#setLabels .lrow").first().locator("[data-down]").click();
  await expect(modal.locator("#setLabels .lrow input").first()).toHaveValue("Design");
  await modal.locator('[data-act="close"]').click();

  await page.locator('[data-testid="hero-heading"]').click();
  await host(page).locator('.card [data-act="labels"]').click();
  await expect(host(page).locator(".note-menu .opt").first()).toContainText("Design");
});

test("the overlay is the size the reviewer asked for", async ({ demo, seed }) => {
  await seed();
  const page = await demo();
  await addNote(page, '[data-testid="hero-heading"]', "Headline is too long");

  // The laid-out width, not the painted one: a marker that has just landed is
  // still finishing an animation that scales it.
  const size = (sel) =>
    page.evaluate(
      (s) =>
        Math.round(
          parseFloat(getComputedStyle(document.getElementById("annot-host").shadowRoot.querySelector(s)).width),
        ),
      sel,
    );
  expect(await size(".marker")).toBe(30);
  expect(await size(".panel")).toBe(380);

  const modal = await openSettings(page, "look");
  await choose(page, "setMark", "large");
  await choose(page, "setWide", "wide");
  await modal.locator('[data-act="close"]').click();

  expect(await size(".marker")).toBe(38);
  expect(await size(".panel")).toBe(460);
  // The page makes room for the width that is actually there, not the old one.
  const pushed = await page.evaluate(() => document.documentElement.style.marginRight);
  expect(pushed).toBe("460px");

  // And it survives a reload: this is a preference, not a mood.
  await page.reload();
  await host(page).locator(".bar").waitFor();
  expect(await size(".marker")).toBe(38);
});

test("the list text size is the list's, and nothing else moves with it", async ({ demo, seed }) => {
  await seed();
  const page = await demo();
  await addNote(page, '[data-testid="hero-heading"]', "Headline is too long");

  const rowHeight = async () => Math.round((await host(page).locator(".panel .note-row").first().boundingBox()).height);
  // Where the marker is laid out, not where it is painted this frame: one
  // that has just landed is still finishing the animation it arrives with.
  const markerAt = () =>
    page.evaluate(() => {
      const m = document.getElementById("annot-host").shadowRoot.querySelector(".marker");
      const s = getComputedStyle(m);
      return { left: s.left, top: s.top, width: s.width };
    });
  const was = await rowHeight();
  const mark = await markerAt();

  const modal = await openSettings(page, "look");
  await choose(page, "setText", "large");
  await modal.locator('[data-act="close"]').click();

  expect(await rowHeight()).toBeGreaterThan(was);
  // A card is placed in page pixels by hand, so nothing outside the list may
  // be scaled — a marker that moved would be a marker pointing at the wrong
  // thing.
  expect(await markerAt()).toEqual(mark);
});

test("a build that stored the old two screenshot switches keeps them off", async ({ demo, seed, bg }) => {
  // Before 0.6.0 these were reports.screenshots and reports.reporter, and they
  // meant the report alone.
  await seed({ sync: { prefs: { reports: { screenshots: false, reporter: false } } } });
  await demo();
  const s = await bg({ type: "settings" });
  expect(s.prefs.fields.screenshot).toBe(false);
  expect(s.prefs.fields.author).toBe(false);
  // Everything else is on, because nothing said otherwise.
  expect(s.prefs.fields.element).toBe(true);
});

test("nothing of Annot's ends up in the picture of the page", async ({ demo, seed, worker }) => {
  await seed({ sync: { prefs: { reports: { crop: "screen" } } } });
  const page = await demo();

  // One note, so there is a marker on the page — and a toast, and a panel.
  await addNote(page, '[data-testid="hero-heading"]', "One");
  const mark = await host(page).locator(".marker").first().boundingBox();

  // A second one, taken with all of that still on screen. It used to come out
  // with "Added." across it and the first note's marker in it.
  await addNote(page, "#pricing-copy", "Two");

  // The whole viewport, so the pixel the marker sits over is in the picture.
  const shot = await worker.evaluate(async () => {
    const all = await chrome.storage.local.get(null);
    const key = Object.keys(all).find((k) => k.startsWith("notes:"));
    return all[key][1].screenshot;
  });
  expect(shot).toBeTruthy();

  // Either side of the number, which is white and would read as page. The
  // disc itself is near-black, and the card it sits on is not.
  const points = [
    { x: mark.x + mark.width / 2 - 8, y: mark.y + mark.height / 2 },
    { x: mark.x + mark.width / 2 + 8, y: mark.y + mark.height / 2 },
  ];
  // `decode()` rather than `onload`: a load event is not a promise that the
  // pixels are there, and a canvas drawn from an undecoded image reads back
  // as transparent — which is not a colour, and would look like a pass.
  const pixels = await page.evaluate(
    async ({ src, points }) => {
      const i = new Image();
      i.src = src;
      await i.decode();
      const c = document.createElement("canvas");
      c.width = i.naturalWidth;
      c.height = i.naturalHeight;
      const g = c.getContext("2d");
      g.drawImage(i, 0, 0);
      const s = i.naturalWidth / innerWidth;
      return points.map((p) => {
        const d = g.getImageData(Math.round(p.x * s), Math.round(p.y * s), 1, 1).data;
        return [d[0], d[1], d[2], d[3]];
      });
    },
    { src: shot, points },
  );
  // Every reading has to be of a pixel that was actually painted.
  expect(
    pixels.every((p) => p[3] === 255),
    `unpainted pixels: ${JSON.stringify(pixels)}`,
  ).toBe(true);
  const dark = pixels.filter((p) => p[0] < 90 && p[1] < 90 && p[2] < 90);
  expect(dark.length, `the first note's marker was photographed: ${JSON.stringify(pixels)}`).toBe(0);
});

test("the report's numbers and buttons can be read", async ({ demo, seed }) => {
  await seed();
  const page = await demo();
  await addNote(page, '[data-testid="hero-heading"]', "Headline is too long");

  const report = await openReport(page);
  // Ink on ink: the disc carrying each annotation's number, and the two
  // buttons, were painted the colour of what they stand on.
  const tone = (sel) =>
    report
      .locator(sel)
      .first()
      .evaluate((n) => {
        const s = getComputedStyle(n);
        return { fg: s.color, bg: s.backgroundColor };
      });
  for (const sel of ["section.note h2 span", "#printBtn"]) {
    const t = await tone(sel);
    expect(t.fg, sel).not.toBe(t.bg);
  }
  await expect(report.locator("section.note h2 span").first()).toHaveText("1");
  await report.close();
});

test("a note written on a phone is photographed at the phone's own size", async ({ demo, seed, worker }) => {
  await seed();
  const page = await demo();
  await page.setViewportSize({ width: 1440, height: 900 });
  await host(page).locator('.bar [data-act="mobile"]').click();
  await host(page).locator(".wall").waitFor();
  const frame = host(page).locator(".wall iframe").first();
  const inner = frame.contentFrame();
  await inner.locator('[data-testid="hero-heading"]').waitFor();

  // The wall fits ten phones on one screen, so it is drawn at about half size.
  const zoomOf = () =>
    page.evaluate(() =>
      getComputedStyle(document.getElementById("annot-host").shadowRoot.querySelector(".wall")).getPropertyValue("--z"),
    );
  const was = Number(await zoomOf());
  expect(was).toBeLessThan(0.9);

  await inner.locator('[data-testid="hero-heading"]').click();
  await host(page).locator(".card #t").fill("On a phone");
  await host(page).locator('.card [data-act="add"]').click();
  await expect(host(page).locator(".panel .note-row")).toHaveCount(1);

  // The wall is put back the moment the picture is taken.
  expect(Number(await zoomOf())).toBeCloseTo(was, 5);

  const note = await worker.evaluate(async () => {
    const all = await chrome.storage.local.get(null);
    const key = Object.keys(all).find((k) => k.startsWith("notes:"));
    const n = all[key][0];
    return { w: n.abs_w, shot: n.screenshot };
  });

  // The element is spotlit: everything else in the crop is dimmed, and a ring
  // of white sits around it. So where the dimming stops says how wide the
  // element was photographed — at the phone's own size, not at the wall's.
  const edge = await page.evaluate(
    (src) =>
      new Promise((res, rej) => {
        const i = new Image();
        i.onerror = rej;
        i.onload = () => {
          const c = document.createElement("canvas");
          c.width = i.width;
          c.height = i.height;
          const g = c.getContext("2d");
          g.drawImage(i, 0, 0);
          const row = g.getImageData(0, Math.round(i.height / 2), i.width, 1).data;
          const bright = (x) => row[x * 4] > 200 && row[x * 4 + 1] > 200 && row[x * 4 + 2] > 200;
          let first = -1;
          let last = -1;
          for (let x = 0; x < i.width; x += 1) if (bright(x)) ((first = first < 0 ? x : first), (last = x));
          return res({ span: first < 0 ? 0 : last - first + 1, width: i.width });
        };
        i.src = src;
      }),
    note.shot,
  );
  // Left halo to right halo is the element plus the ring, whatever the crop
  // was clamped to — so it is the element's photographed width, and at the
  // wall's own zoom it would be about half of it.
  const HALO = 10;
  const expected = note.w + HALO * 2;
  expect(
    edge.span,
    `the element was photographed ${edge.span}px wide; at the phone's own size it is ${expected}px`,
  ).toBeGreaterThan(expected * 0.85);
});

test("who wrote it, on what screen and when are one line", async ({ demo, seed }) => {
  await seed();
  const page = await demo();
  await addNote(page, '[data-testid="hero-heading"]', "Headline is too long");
  await host(page).locator(".marker").first().click();
  const card = host(page).locator(".card.detail");

  // The size of the screen it was written on belongs with who wrote it and
  // when, not tacked onto the end of what element it is on.
  const who = await card.locator(".d-who").innerText();
  expect(who).toContain("Test Reviewer");
  expect(who).toMatch(/\d+×\d+/);
  expect(who).toContain("just now");
  const on = card.locator(".fine", { hasText: /^On / }).first();
  await expect(on).toBeVisible();
  expect(await on.innerText()).not.toMatch(/\d+×\d+/);
});

test("the bar does not dissolve into the dark surfaces it stands on", async ({ demo, seed }) => {
  await seed();
  const page = await demo();
  await addNote(page, '[data-testid="hero-heading"]', "One");

  const tone = (sel) =>
    page.evaluate(
      (s) => getComputedStyle(document.getElementById("annot-host").shadowRoot.querySelector(s)).backgroundColor,
      sel,
    );
  const pill = await tone(".bar .pill");

  // The wall and the sheet are the two grounds the bar stands on. Both used
  // to be the bar's own colour, and the one piece of furniture that must
  // never be hard to find was the hardest.
  await host(page).locator('.bar [data-act="mobile"]').click();
  await host(page).locator(".wall").waitFor();
  expect(await tone(".wall")).not.toBe(pill);
  await host(page).locator('.wall [data-act="wall-close"]').click();

  await host(page).locator('.panel [data-act="preview"]').click();
  await host(page).locator(".preview-all").waitFor();
  expect(await tone(".preview-all")).not.toBe(pill);
});

test("the label tile is dark enough to be a tile", async ({ demo, seed }) => {
  await seed();
  const page = await demo();
  await addNote(page, '[data-testid="hero-heading"]', "One");

  // A white square on a white card is not a control. The thing you press to
  // file a note has to be visible against the row it sits beside.
  const tones = await page.evaluate(() => {
    const r = document.getElementById("annot-host").shadowRoot;
    const g = (s) => getComputedStyle(r.querySelector(s)).backgroundColor;
    return { tile: g(".note-row .tile"), body: g(".note-row .body") };
  });
  const lum = (c) => {
    const [r, g, b] = c.match(/\d+/g).map(Number);
    return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
  };
  expect(tones.tile).not.toBe(tones.body);
  expect(lum(tones.body) - lum(tones.tile)).toBeGreaterThan(0.04);
});

test("Summarize without a key says what is missing and where it goes", async ({ demo, seed }) => {
  // The switch is on and no key was ever pasted: the one way to press this
  // and be told off.
  await seed({ sync: { prefs: { writing: { mode: "key", provider: "openai", key: "" } } } });
  const page = await demo();
  await addNote(page, '[data-testid="hero-heading"]', "One");

  await host(page).locator('.panel [data-act="summary"]').click();
  const hint = host(page).locator(".panel #hint");
  await expect(hint).toContainText("OpenAI");
  await expect(hint).toContainText("key");
  // And a way out of it, rather than four words and a full stop.
  await hint.locator('[data-act="setkey"]').click();
  await expect(host(page).locator(".modal .tab[data-tab='writing']")).toHaveAttribute("aria-selected", "true");
  await expect(host(page).locator(".modal #setKey")).toBeVisible();
});

test("the settings tabs are marked by one thing that travels", async ({ demo, seed }) => {
  await seed();
  const page = await demo();
  const modal = await openSettings(page);

  const ink = modal.locator(".tabs .ink");
  // Both rects in one reading, and the answer is how far apart they are: the
  // card is still growing as it arrives and the mark is still travelling after
  // a press, so two rects taken either side of a frame are two different cards.
  const offBy = (tab) =>
    page.evaluate((t) => {
      const r = document.getElementById("annot-host").shadowRoot;
      const a = r.querySelector(".modal .tabs .ink").getBoundingClientRect();
      const b = r.querySelector(`.modal .tab[data-tab="${t}"]`).getBoundingClientRect();
      return Math.abs(a.x - b.x) + Math.abs(a.width - b.width);
    }, tab);

  await expect(ink).toBeVisible();
  await expect.poll(() => offBy("writing"), { timeout: 4000 }).toBeLessThan(2);

  await modal.locator('.tab[data-tab="connection"]').click();
  await expect.poll(() => offBy("connection"), { timeout: 4000 }).toBeLessThan(2);
  // One mark, not one per tab.
  await expect(modal.locator(".tabs .ink")).toHaveCount(1);
});

test("a multiple in the lightbox is of what was on screen, not of the pixels", async ({ demo, seed, worker }) => {
  await seed();
  const page = await demo();
  await addNote(page, '[data-testid="hero-heading"]', "Headline is too long");

  const note = await worker.evaluate(async () => {
    const all = await chrome.storage.local.get(null);
    const key = Object.keys(all).find((k) => k.startsWith("notes:"));
    const n = all[key][0];
    return { scale: n.shotScale };
  });
  // A capture holds this many of its own pixels to one of the screen's.
  expect(note.scale).toBeGreaterThan(0);

  await host(page).locator(".marker").first().click();
  await host(page).locator(".card.detail .d-open").click();
  const box = host(page).locator(".lightbox");
  const natural = await box.locator("img").evaluate((n) => n.naturalWidth);
  const wide = () => box.locator("img").evaluate((n) => Math.round(parseFloat(getComputedStyle(n).width)));

  // 2× means twice what the reviewer was looking at. On a capture that holds
  // two pixels to the screen's one, that is one image pixel to one device
  // pixel — nothing interpolated, which is the whole point of opening it.
  await expect(box.locator(".lb-lvl")).toHaveText("2×");
  await expect.poll(wide, { timeout: 4000 }).toBe(Math.round((natural / note.scale) * 2));
});

test("a note from before the scale was recorded opens the way it always did", async ({ demo, seed, worker }) => {
  await seed();
  const page = await demo();
  await addNote(page, '[data-testid="hero-heading"]', "Old one");
  // Take the scale off it, which is what every note written before 0.6.0 is.
  await worker.evaluate(async () => {
    const all = await chrome.storage.local.get(null);
    const key = Object.keys(all).find((k) => k.startsWith("notes:"));
    const [n, ...rest] = all[key];
    delete n.shotScale;
    await chrome.storage.local.set({ [key]: [n, ...rest] });
  });
  await page.reload();
  await host(page).locator(".bar").waitFor();
  await host(page).locator(".marker").first().click();
  await host(page).locator(".card.detail .d-open").click();
  const box = host(page).locator(".lightbox");
  const natural = await box.locator("img").evaluate((n) => n.naturalWidth);
  await expect
    .poll(() => box.locator("img").evaluate((n) => Math.round(parseFloat(getComputedStyle(n).width))), {
      timeout: 4000,
    })
    .toBe(natural * 2);
});

test("the picture sits in the middle of the window when it fits", async ({ demo, seed }) => {
  await seed();
  const page = await demo();
  await addNote(page, '[data-testid="hero-heading"]', "Headline is too long");
  await host(page).locator(".marker").first().click();
  await host(page).locator(".card.detail .d-open").click();
  const box = host(page).locator(".lightbox");

  // Down to 1× it fits, and a picture floating at the top of a dark window
  // with nothing under it is not a picture anybody framed.
  await box.locator('[data-act="out"]').click();
  await box.locator('[data-act="out"]').click();
  await expect(box.locator(".lb-lvl")).toHaveText("1×");
  await page.waitForTimeout(300);
  const img = await box.locator("img").boundingBox();
  const stage = await box.locator(".lb-stage").boundingBox();
  const above = img.y - stage.y;
  const below = stage.y + stage.height - (img.y + img.height);
  expect(Math.abs(above - below), `${above} above, ${below} below`).toBeLessThan(12);
});

test("the thread between two labels is the same piece as the labels", async ({ demo, seed }) => {
  await seed();
  const page = await demo();
  await addNote(page, '[data-testid="hero-heading"]', "One");
  await addNote(page, "#pricing-copy", "Two");

  // A list reads as one thread of annotations, so the connector is the tile
  // carried on rather than a line drawn between two of them. Two tones there
  // is a seam.
  const tones = await page.evaluate(() => {
    const r = document.getElementById("annot-host").shadowRoot;
    const rows = r.querySelectorAll(".panel .note-row");
    return {
      tile: getComputedStyle(rows[1].querySelector(".tile")).backgroundColor,
      thread: getComputedStyle(rows[1], "::before").backgroundColor,
    };
  });
  expect(tones.thread).toBe(tones.tile);
});

test("the pointer says what a press does, and the page gets its own back", async ({ demo, seed }) => {
  await seed();
  const page = await demo();
  const cursorRule = () => page.evaluate(() => document.getElementById("annot-cursor")?.textContent || "");

  // Annotating: Annot's cursor, written as the one rule it puts in the page —
  // a cursor cannot be set from inside a closed shadow root.
  await expect.poll(cursorRule).toContain("crosshair");

  const modal = await openSettings(page, "look");
  await choose(page, "setCursor", "point");
  await modal.locator('[data-act="close"]').click();
  await expect.poll(cursorRule).toContain("data:image/svg+xml");
  await expect.poll(cursorRule).toContain("!important");
  // The cursor is the icon drawn twice: a fat white stroke under the ink one,
  // because an outline icon is invisible over half the pages there are.
  const drawn = decodeURIComponent((await cursorRule()).match(/data:image\/svg\+xml,([^"]+)/)[1]);
  expect(drawn).toContain("#ffffff");
  expect(drawn).toContain("#292524");

  // Browse is the page on its own, and that includes its own cursors.
  await host(page).locator('.bar [data-act="browse"]').click();
  await expect.poll(cursorRule).toBe("");
  await host(page).locator('.bar [data-act="feedback"]').click();
  await expect.poll(cursorRule).toContain("data:image/svg+xml");

  // And nothing of it is left behind when Annot goes.
  await host(page).locator('.bar [data-act="off"]').click();
  await expect.poll(() => page.evaluate(() => !!document.getElementById("annot-cursor"))).toBe(false);
});

test("the section under the pointer breathes", async ({ demo, seed }) => {
  await seed();
  const page = await demo();
  await page.locator('[data-testid="hero-heading"]').hover();
  const hover = host(page).locator(".hover");
  await expect(hover).toBeVisible();

  // One loop, at the same rate as the only other one in the overlay.
  const breath = await hover.evaluate((n) => {
    const s = getComputedStyle(n);
    return { name: s.animationName, time: s.animationDuration, way: s.animationDirection };
  });
  expect(breath.name).toBe("annot-breathe");
  expect(breath.time).toBe("1.2s");
  expect(breath.way).toBe("alternate");
});

test("Connection is the destinations themselves, not a button that goes looking", async ({ demo, seed }) => {
  await seed({ replace: true, sync: { me: { name: "Rajin" } } });
  const page = await demo();
  const modal = await openSettings(page, "connection");

  // The list is here. There is no screen between the reviewer and it.
  await expect(modal.locator(".dests .dest")).not.toHaveCount(0);
  const names = await modal.locator(".dests .dest .nm").allTextContents();
  expect(names).toContain("Asana");
  expect(names).toContain("Notion");
  await expect(modal.locator('[data-act="connect"]')).toHaveCount(0);

  // Pressing one lands on that destination's own credential step, not on a
  // picker asking which one it was.
  await modal.locator('.dest[data-kind="clickup"]').click();
  await expect(host(page).locator(".modal h2")).toHaveText("Connect ClickUp");
  await expect(host(page).locator(".modal .dests")).toHaveCount(0);
});

test("the tick that takes them all stands with the selection, not over the list", async ({ demo, seed }) => {
  await seed();
  const page = await demo();
  await addNote(page, '[data-testid="hero-heading"]', "One");
  await addNote(page, "#pricing-copy", "Two");

  // Nothing selected: no bar, and no tick anywhere in the header.
  await expect(host(page).locator(".panel .ph .pick")).toHaveCount(0);
  await expect(host(page).locator(".panel .bulk")).toHaveCount(0);

  await host(page).locator(".panel .note-row").first().locator(".pick").click();
  const bulk = host(page).locator(".panel .bulk");
  await expect(bulk).toBeVisible();
  await expect(bulk.locator(".pick.all")).toHaveAttribute("aria-checked", "mixed");
  await expect(bulk.locator(".n")).toHaveText("1 selected");

  // It still takes them all, and lets them all go.
  await bulk.locator(".pick.all").click();
  await expect(bulk.locator(".n")).toHaveText("2 selected");
  await expect(bulk.locator(".pick.all")).toHaveAttribute("aria-checked", "true");
  await bulk.locator(".pick.all").click();
  await expect(host(page).locator(".panel .bulk")).toHaveCount(0);
});

test("the three words are three words, and Settings does not ask about them", async ({ demo, seed }) => {
  await seed({ sync: { prefs: { priorities: { must: "Blocker" } } } });
  const page = await demo();

  // Renaming them was offered for one build and taken out again. A build that
  // stored a name keeps storing it and nothing reads it.
  const modal = await openSettings(page, "annotations");
  await expect(modal.locator("#prio-must")).toHaveCount(0);
  await expect(modal.locator(".box")).not.toContainText("three levels");
  await expect(modal.locator('#setStartPrio .choice[data-v="must"]')).toContainText("Must");
  await modal.locator('[data-act="close"]').click();

  await page.locator('[data-testid="hero-heading"]').click();
  await host(page).locator('.card [data-act="priority"]').click();
  await expect(host(page).locator('.note-menu [data-p="must"]')).toContainText("Must");
});

test("a choice between things you can see is shown as those things", async ({ demo, seed }) => {
  await seed();
  const page = await demo();
  const modal = await openSettings(page, "look");

  // Every setting on this tab is a choice between things that have a shape.
  // A list of words in a box is the one control that cannot show any of it.
  await expect(modal.locator("select")).toHaveCount(0);
  for (const id of ["setMark", "setWide", "setCursor", "setText"]) {
    const row = modal.locator(`#${id}`);
    await expect(row).toHaveAttribute("role", "radiogroup");
    // A drawn diagram or one of the overlay's own icons, masked: both are
    // pictures, and which one depends on whether the choice is between sizes
    // or between things.
    await expect(row.locator(".choice .art svg, .choice .art .cart")).not.toHaveCount(0);
    await expect(row.locator('.choice[aria-checked="true"]')).toHaveCount(1);
  }

  // Nothing here moves under the pointer or under the press: the one thing
  // that changes is the border.
  const chosen = modal.locator("#setMark .choice").first();
  const before = await chosen.evaluate((n) => getComputedStyle(n).backgroundColor);
  await chosen.hover();
  expect(await chosen.evaluate((n) => getComputedStyle(n).backgroundColor)).toBe(before);
  expect(await chosen.evaluate((n) => getComputedStyle(n).borderTopColor)).toBe("rgb(231, 229, 228)");
  await chosen.click();
  await expect(chosen).toHaveAttribute("aria-checked", "true");
  // The border is the one thing that moves, so it is waited for.
  await expect
    .poll(() => chosen.evaluate((n) => getComputedStyle(n).borderTopColor), { timeout: 4000 })
    .toBe("rgb(41, 37, 36)");

  // The arrows walk it, the way a radio group is walked.
  await chosen.focus();
  await page.keyboard.press("ArrowRight");
  await expect(modal.locator('#setMark .choice[aria-checked="true"]')).toHaveAttribute("data-v", "medium");
});

test("a picture of a thing is that thing's own icon, and it is a file that is there", async ({ demo, seed }) => {
  await seed();
  const page = await demo();
  const modal = await openSettings(page, "look");

  // The four pointers are four things, so each wears its own icon — masked
  // out of icons/ui like every other icon in the overlay, not redrawn.
  const masks = await modal
    .locator("#setCursor .choice .cart")
    .evaluateAll((n) =>
      n.map(
        (i) => (getComputedStyle(i).maskImage || getComputedStyle(i).webkitMaskImage || "").match(/[^/"]+\.svg/)?.[0],
      ),
    );
  expect(masks).toEqual([
    "plus.svg",
    "hand-pointing-left-04.svg",
    "comment-add-01.svg",
    "cursor-magic-selection-02.svg",
  ]);

  // And every one of those files is really there.
  const missing = await page.evaluate(
    async (list) =>
      (await Promise.all(list.map(async (u) => ((await fetch(u).catch(() => null))?.ok ? null : u)))).filter(Boolean),
    await modal
      .locator("#setCursor .choice .cart")
      .evaluateAll((n) =>
        n.map(
          (i) => (getComputedStyle(i).maskImage || getComputedStyle(i).webkitMaskImage).match(/url\("([^"]+)"\)/)[1],
        ),
      ),
  );
  expect(missing).toEqual([]);

  // The three priorities are one icon in three tones: the tint is what tells
  // them apart, which is only possible because it is a mask.
  await host(page).locator('.modal .tab[data-tab="annotations"]').click();
  const flags = modal.locator('#setStartPrio .choice:not([data-v=""]) .cart');
  await expect(flags).toHaveCount(3);
  const tones = await flags.evaluateAll((n) => n.map((i) => getComputedStyle(i).backgroundColor));
  expect(new Set(tones).size).toBe(3);
});

test("the report reads as a document, not as a page that was printed", async ({ demo, seed }) => {
  await seed();
  const page = await demo();
  await addNote(page, '[data-testid="hero-heading"]', "Headline is too long");
  await addNote(page, "#pricing-copy", "Price is hard to find");

  const report = await openReport(page);
  // A cover at the top of the first page rather than one of its own: five
  // annotations do not earn a sheet of paper with a title on it.
  const cover = report.locator(".cover");
  await expect(cover.locator(".kicker")).toHaveText("Prototype review");
  await expect(cover.locator("h1")).toHaveText(new URL(page.url()).hostname);
  await expect(cover.locator(".sub")).toContainText("2 annotations");
  // What the reader is holding, before they read any of it.
  await expect(cover.locator(".tally")).toContainText("unprioritised");

  // No cards: paper has no cards. A rule and some space is what separates two
  // annotations, and the page is measured in the units a page is measured in.
  const note = report.locator("section.note").first();
  const drawn = await note.evaluate((n) => {
    const s = getComputedStyle(n);
    return { radius: s.borderTopLeftRadius, fill: s.backgroundColor, rule: s.borderTopStyle };
  });
  expect(drawn.radius).toBe("0px");
  expect(drawn.fill).toBe("rgba(0, 0, 0, 0)");
  await expect(report.locator(".end")).toContainText("Annot");

  // And a picture is evidence rather than a poster: it never owns a page.
  const capped = await report
    .locator("section.note img")
    .first()
    .evaluate((n) => getComputedStyle(n).maxHeight);
  expect(capped).not.toBe("none");
  await report.close();
});

test("a grouping that gathers nothing is not a grouping", async ({ demo, seed }) => {
  await seed();
  const page = await demo();

  // One annotation of each priority: four headings over four annotations is
  // four lines saying what the pill beside each of them already says.
  for (const [sel, title, prio] of [
    ['[data-testid="hero-heading"]', "One", "must"],
    ["#pricing-copy", "Two", "should"],
  ]) {
    await page.locator(sel).click();
    await host(page).locator(".card #t").fill(title);
    await host(page).locator('.card [data-act="priority"]').click();
    await host(page).locator(`.note-menu [data-p="${prio}"]`).click();
    await host(page).locator('.card [data-act="add"]').click();
  }
  await expect(host(page).locator(".panel .note-row")).toHaveCount(2);

  let report = await openReport(page);
  await expect(report.locator(".grp")).toHaveCount(0);
  await report.close();

  // A third that shares a priority with one of them is a group that gathers.
  await page.locator("#closing-copy").click();
  await host(page).locator(".card #t").fill("Three");
  await host(page).locator('.card [data-act="priority"]').click();
  await host(page).locator('.note-menu [data-p="must"]').click();
  await host(page).locator('.card [data-act="add"]').click();
  await expect(host(page).locator(".panel .note-row")).toHaveCount(3);

  report = await openReport(page);
  await expect(report.locator(".grp")).toHaveCount(2);
  await expect(report.locator(".grp").first()).toContainText("Must");
  await report.close();
});

test("each priority wears a picture of its own", async ({ demo, seed }) => {
  await seed();
  const page = await demo();
  const modal = await openSettings(page, "annotations");

  // A flag in three colours is one icon repeated, and a row of those says
  // only that something about them differs.
  const icons = await modal
    .locator('#setStartPrio .choice:not([data-v=""]) .cart')
    .evaluateAll((n) =>
      n.map((i) => (getComputedStyle(i).maskImage || getComputedStyle(i).webkitMaskImage).match(/[^/"]+\.svg/)[0]),
    );
  expect(new Set(icons).size).toBe(3);
  expect(icons).toEqual(["flame.svg", "flag-02.svg", "stars.svg"]);
});

test("the cursor and its picture are the same file", async ({ demo, seed }) => {
  await seed();
  const page = await demo();
  const modal = await openSettings(page, "look");

  // A shape copied into two places is a shape that will disagree with itself,
  // so the icon on the choice and the cursor on the page are read out of one
  // file. The proof is that every one of them is drawn from what is in it.
  for (const id of ["crosshair", "point", "comment", "select"]) {
    const name = await modal
      .locator(`#setCursor .choice[data-v="${id}"] .cart`)
      .evaluate((n) => (getComputedStyle(n).maskImage || getComputedStyle(n).webkitMaskImage).match(/[^/"]+\.svg/)[0]);
    await choose(page, "setCursor", id);
    const file = await page.evaluate(
      async (u) => (await fetch(u)).text(),
      await modal
        .locator(`#setCursor .choice[data-v="${id}"] .cart`)
        .evaluate(
          (n) => (getComputedStyle(n).maskImage || getComputedStyle(n).webkitMaskImage).match(/url\("([^"]+)"\)/)[1],
        ),
    );
    const first = file.match(/ d="([^"]{12,})"/)[1].slice(0, 24);
    await expect
      .poll(() => page.evaluate(() => document.getElementById("annot-cursor")?.textContent || ""), { timeout: 5000 })
      .toContain(encodeURIComponent(first).replace(/%20/g, "%20"));
    expect(name).toBeTruthy();
  }
});

test("the crop pictures grow, because what grows is the page around it", async ({ demo, seed }) => {
  await seed();
  const page = await demo();
  const modal = await openSettings(page, "reports");

  // The element is the same size in all three and the box around it grows.
  // They used to shrink the element instead, which read as "the whole screen"
  // holding the least of anything.
  const boxes = await modal.locator("#setCrop .choice .art svg").evaluateAll((n) =>
    n.map((svg) => {
      const [, kept] = svg.querySelectorAll("rect");
      const el = svg.querySelectorAll("rect")[2];
      return { kept: +kept.getAttribute("width"), el: +el.getAttribute("width") };
    }),
  );
  expect(boxes.map((b) => b.el)).toEqual([boxes[0].el, boxes[0].el, boxes[0].el]);
  expect(boxes[0].kept).toBeLessThan(boxes[1].kept);
  expect(boxes[1].kept).toBeLessThan(boxes[2].kept);
});
