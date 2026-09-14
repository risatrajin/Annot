// The report: which notes go in it, what it leads with, and the one file it
// can be saved as.

import { test, expect } from "../fixtures.mjs";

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
  await expect(button).toHaveText("Report with screenshots (PDF)");

  await host(page).locator(".panel #q").fill("tier");
  await expect(button).toHaveText("Report these 1 (PDF)");

  const tab = context.waitForEvent("page");
  await button.click();
  const report = await tab;
  await report.waitForLoadState();

  await expect(report.locator("section.note")).toHaveCount(1);
  await expect(report.locator("section.note h2")).toContainText("Middle tier is wrong");
  // The cover says it is a part of the list, and what was asked for.
  await expect(report.locator(".sub")).toContainText("1 of 3 annotations");
  await expect(report.locator(".sub")).toContainText("“tier”");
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
  await expect(report.locator("section.note h2")).toHaveText([/First/, /Second/, /Third/]);
  await expect(report.locator("h2.done-of")).toHaveCount(0);
  await expect(report.locator("section.note .tick")).toHaveCount(0);
});
