// The report: which notes go in it, what it leads with, and the one file it
// can be saved as.

import { test, expect, storedNotes } from "../fixtures.mjs";

const host = (p) => p.locator("#annot-host");

async function write(page, target, title) {
  const rows = host(page).locator(".panel .note-row");
  const before = await rows.count();
  await page.locator(target).click();
  await host(page).locator(".card #t").fill(title);
  await host(page).locator('.card [data-act="add"]').click();
  await expect(rows).toHaveCount(before + 1);
}

test("the report is of what the panel is showing", async ({ demo, seed, context }) => {
  await seed();
  const page = await demo();
  await write(page, '[data-testid="hero-heading"]', "Headline is too long");
  await write(page, "#pricing-copy", "Middle tier is wrong");
  await write(page, "#hero-copy", "The intro repeats it");

  const button = host(page).locator('.panel [data-act="report"]');
  await expect(button).toHaveText("Make the PDF");

  await host(page).locator(".panel #q").fill("tier");
  await expect(button).toHaveText("PDF these 1");

  const tab = context.waitForEvent("page");
  await button.click();
  const report = await tab;
  await report.waitForLoadState();

  await expect(report.locator("li.entry")).toHaveCount(1);
  await expect(report.locator(".entry h3")).toContainText("Middle tier is wrong");
  // The cover says it is a part of the list, and what was asked for.
  await expect(report.locator(".cover .facts")).toContainText("1 of 3");
  await expect(report.locator(".cover .facts")).toContainText("“tier”");
});

test("a report can be saved as one file that opens anywhere", async ({ demo, seed, context }) => {
  await seed();
  const page = await demo();
  await write(page, '[data-testid="hero-heading"]', "Headline is too long");

  const tab = context.waitForEvent("page");
  await host(page).locator('.panel [data-act="report"]').click();
  const report = await tab;
  await report.waitForLoadState();

  const download = report.waitForEvent("download");
  await report.locator("#saveBtn").click();
  const file = await download;
  expect(file.suggestedFilename()).toMatch(/^prototype-review-.*-\d{4}-\d{2}-\d{2}\.html$/);

  const html = await import("node:fs/promises").then(async (fs) => fs.readFile(await file.path(), "utf8"));
  // Self-contained: the note and its picture are in the file itself.
  expect(html).toContain("Headline is too long");
  expect(html).toContain("data:image/jpeg;base64,");
  // What cannot travel does not go in it: the bundled font it could not
  // reach, and two buttons that would do nothing.
  expect(html).not.toContain("@font-face");
  expect(html).not.toContain("printBtn");
  expect(html).not.toContain("saveBtn");
});

test("the report is one run of notes, in the order the panel is showing", async ({ demo, seed, context }) => {
  await seed();
  const page = await demo();
  await write(page, '[data-testid="hero-heading"]', "First");
  await write(page, "#pricing-copy", "Second");
  await write(page, "#hero-copy", "Third");

  const tab = context.waitForEvent("page");
  await host(page).locator('.panel [data-act="report"]').click();
  const report = await tab;
  await report.waitForLoadState();

  // Nothing is held back into a section of its own: resolving is gone, and
  // with it the only reason the report ever had two runs.
  await expect(report.locator(".entry h3")).toHaveText([/First/, /Second/, /Third/]);
  await expect(report.locator("h2.done-of")).toHaveCount(0);
  await expect(report.locator(".entry .tick")).toHaveCount(0);
});

test("a report carries the picture the page needs, not the one the note kept", async ({
  demo,
  seed,
  fake,
  context,
  worker,
}) => {
  await seed();
  const page = await demo();

  // What a capture of a wide screen actually comes out as: 2400 across,
  // JPEG 0.9, with enough going on in it that it does not compress away.
  const big = await page.evaluate(() => {
    const c = document.createElement("canvas");
    c.width = 2400;
    c.height = 1400;
    const g = c.getContext("2d");
    g.fillStyle = "#fff";
    g.fillRect(0, 0, c.width, c.height);
    for (let i = 0; i < 900; i++) {
      g.fillStyle = `hsl(${(i * 37) % 360} 60% ${40 + (i % 40)}%)`;
      g.fillRect((i * 97) % 2300, (i * 53) % 1300, 60 + (i % 90), 20 + (i % 60));
      g.fillStyle = "#111";
      g.font = "16px sans-serif";
      g.fillText("A paragraph a reviewer would complain about", (i * 61) % 2000, (i * 71) % 1380);
    }
    return c.toDataURL("image/jpeg", 0.9);
  });

  await worker.evaluate(
    async ([origin, shot]) => {
      await chrome.storage.local.set({
        [`notes:${origin}`]: [
          {
            id: "n-1",
            title: "Headline is too long",
            desc: "",
            labels: [],
            priority: null,
            element: "Heading",
            selector: "h1",
            version: null,
            rel_x: 0.5,
            rel_y: 0.5,
            abs_x: 40,
            abs_y: 40,
            abs_w: 100,
            abs_h: 20,
            screenshot: shot,
            meta: { browser: "Chrome", viewport: "1280x720" },
            page_url: origin,
            page_title: "x",
            author_name: "Rajin",
            created: Date.now(),
            sent: null,
          },
        ],
      });
    },
    [fake.url, big],
  );
  await page.reload();
  await host(page).locator(".panel .note-row").waitFor();

  const tab = context.waitForEvent("page");
  await host(page).locator('.panel [data-act="report"]').click();
  const report = await tab;
  await report.waitForLoadState();

  // The markup names its pictures rather than carrying them, so the page
  // fetches and sizes them itself. Wait for that rather than racing it.
  await report.waitForFunction(() => [...document.querySelectorAll("img[data-pic]")].every((i) => i.src && i.complete));

  // The report draws it 145mm wide and at most 80mm tall. Everything past
  // 1700×960 is pixels no printer will use and no screen will show — and
  // sizing it here rather than in the overlay is what keeps the document
  // that goes through storage to its markup.
  const shot = await report
    .locator(".entry img")
    .first()
    .evaluate(async (n) => {
      await n.decode();
      return { w: n.naturalWidth, h: n.naturalHeight, chars: n.src.length };
    });
  expect(shot.w).toBeLessThanOrEqual(1700);
  expect(shot.h).toBeLessThanOrEqual(960);
  // Drawn at the size the page asks for, so the reader sees the same picture:
  // the point is the file, not the picture.
  expect(shot.w / shot.h).toBeCloseTo(2400 / 1400, 1);
  expect(shot.chars).toBeLessThan(big.length * 0.6);

  // And the annotation keeps its own, untouched: this was a copy for the
  // document, not a change to the evidence.
  const kept = await storedNotes(worker);
  expect(kept[0].screenshot.length).toBe(big.length);
  await report.close();
});

// The cover says the browser and the screen once when every annotation agrees,
// and says nothing when they do not. `only` drops empty values so that one
// annotation missing a browser does not stop the rest agreeing — and the
// screen of a note written on a device is empty, because the device has
// already said it on the annotation itself. An empty screen is not a missing
// fact there, it is a *different* screen, so a review of one desktop note and
// one written on a phone had the cover telling the reader that every
// annotation was written at the desktop's size.
test("the cover does not claim one screen when the annotations were on two", async ({ demo, seed, context }) => {
  await seed();
  const page = await demo();
  await write(page, '[data-testid="hero-heading"]', "On the desktop");

  await host(page).locator('.bar [data-act="mobile"]').click();
  await expect(host(page).locator(".wall")).toBeVisible();
  await page.waitForTimeout(900);
  const inner = host(page).locator('.wall .dev[data-id="ip15"] iframe').contentFrame();
  await inner.locator("#pricing-copy").first().click();
  await host(page).locator(".card #t").fill("On the phone");
  await host(page).locator('.card [data-act="add"]').click();
  await expect(host(page).locator(".panel .note-row")).toHaveCount(2);
  await host(page).locator('.bar [data-act="desktop"]').click();

  const [report] = await Promise.all([
    context.waitForEvent("page"),
    host(page).locator('.panel [data-act="report"]').click(),
  ]);
  await report.waitForLoadState();

  const on = await report.locator(".cover .facts").innerText();
  expect(on).toContain("Chrome");
  // The desktop's size is not everybody's.
  expect(on).not.toMatch(/\d{3,4}×\d{3,4}/);
  // And each annotation still carries its own, which is where it belongs.
  await expect(report.locator(".entry").first()).toContainText("Desktop (");
  await expect(report.locator(".entry").nth(1)).toContainText("iPhone 15");
});
