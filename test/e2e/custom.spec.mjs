// What the reviewer can make their own.
//
// Four things: which lines an annotation carries, what a new one starts as,
// the words for the labels and the priorities, and the overlay's own size.
// Every one of them is checked where it lands — in the report, in what is
// sent, on the page — rather than in the switch that sets it.

import { test, expect, openSettings, sendNow } from "../fixtures.mjs";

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

  // All of them, to start with.
  let report = await openReport(page);
  const meta = report.locator("section.note .meta");
  await expect(meta).toContainText("On ");
  await expect(meta).toContainText("Test Reviewer");
  await expect(meta).toContainText(new URL(page.url()).pathname.split("/").pop() || "demo");
  await expect(report.locator("section.note img")).toHaveCount(1);
  await report.close();

  // Three of them off, and the report says three fewer things.
  const modal = await openSettings(page, "annotations");
  for (const id of ["field-author", "field-page", "field-screenshot"]) await modal.locator(`#${id}`).click();
  await modal.locator('[data-act="close"]').click();

  report = await openReport(page);
  await expect(report.locator("section.note .meta")).not.toContainText("Test Reviewer");
  await expect(report.locator("section.note img")).toHaveCount(0);
  // The cover line drops the reporter with it: it is the same preference.
  await expect(report.locator(".sub")).not.toContainText("exported by");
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
  await modal.locator("#setStartPrio").selectOption("should");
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

test("the three words for how badly it is wanted are the reviewer's own", async ({ demo, seed, worker }) => {
  await seed();
  const page = await demo();
  await addNote(page, '[data-testid="hero-heading"]', "Headline is too long");

  const modal = await openSettings(page, "annotations");
  await modal.locator("#prio-must").fill("Blocker");
  await modal.locator("#prio-must").blur();
  await modal.locator("#prio-nice").fill("Someday");
  await modal.locator("#prio-nice").blur();
  await modal.locator('[data-act="close"]').click();

  // The composer offers them, the filter offers them, the report groups by
  // them. The id a note stores never changed.
  await page.locator("#pricing-copy").click();
  await host(page).locator('.card [data-act="priority"]').click();
  await expect(host(page).locator('.note-menu [data-p="must"]')).toContainText("Blocker");
  await host(page).locator('.note-menu [data-p="must"]').click();
  await host(page).locator(".card #t").fill("Cannot ship");
  await host(page).locator('.card [data-act="add"]').click();
  await expect(host(page).locator(".panel .note-row")).toHaveCount(2);

  const stored = await worker.evaluate(async () => {
    const all = await chrome.storage.local.get(null);
    const key = Object.keys(all).find((k) => k.startsWith("notes:"));
    return all[key].map((n) => n.priority);
  });
  expect(stored).toContain("must");

  const report = await openReport(page);
  await expect(report.locator(".grp").first()).toContainText("Blocker");
  await report.close();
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
  await modal.locator("#setMark").selectOption("large");
  await modal.locator("#setWide").selectOption("wide");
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
  await modal.locator("#setText").selectOption("large");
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
  const pixels = await page.evaluate(
    ({ src, points }) =>
      new Promise((res, rej) => {
        const i = new Image();
        i.onerror = rej;
        i.onload = () => {
          const c = document.createElement("canvas");
          c.width = i.width;
          c.height = i.height;
          const g = c.getContext("2d");
          g.drawImage(i, 0, 0);
          const s = i.width / innerWidth;
          res(
            points.map((p) => {
              const d = g.getImageData(Math.round(p.x * s), Math.round(p.y * s), 1, 1).data;
              return [d[0], d[1], d[2]];
            }),
          );
        };
        i.src = src;
      }),
    { src: shot, points },
  );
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
