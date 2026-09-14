// The end-to-end path from docs/TESTING.md: connect, choose a project,
// add two notes, send them, open the report.

import { test, expect, callPaths, sendNow } from "../fixtures.mjs";

async function addNote(page, { target, title, desc, label }) {
  const host = page.locator("#annot-host");
  await page.locator(target).hover();
  await expect(host.locator(".hover .tag")).toContainText("click to add a note");
  await page.locator(target).click();

  const card = host.locator(".card");
  await expect(card).toBeVisible();
  await card.locator("#t").fill(desc ? `${title}\n${desc}` : title);
  if (label) {
    await card.locator('[data-act="labels"]').click();
    await card.locator(`.note-menu [data-l="${label}"]`).click();
  }
  await card.locator('[data-act="add"]').click();
  await expect(card).toBeHidden();
}

test("add two notes, send them to Asana, then export the report", async ({ demo, seed, fake }) => {
  await seed();
  const page = await demo();
  const host = page.locator("#annot-host");

  await addNote(page, {
    target: '[data-testid="hero-heading"]',
    title: "Headline is too long",
    desc: "Cut it to six words.",
    label: "Copy",
  });
  await addNote(page, { target: "#pricing-copy", title: "Middle tier is wrong", label: "Bug" });

  // Both notes show as markers on the page and rows in the panel.
  await expect(host.locator(".marker")).toHaveCount(2);
  await expect(host.locator(".panel .note-row")).toHaveCount(2);
  await expect(host.locator('.panel [data-act="send"]')).toHaveText("Send 2 to Asana");

  await sendNow(host.locator(".panel"));
  await expect(host.locator(".panel .note-row.sent")).toHaveCount(2, { timeout: 20_000 });

  // Asana saw a parent task, then a subtask + tag + attachment per note.
  const paths = callPaths(fake);
  expect(paths.filter((p) => p === "POST /tasks")).toHaveLength(1);
  expect(paths.filter((p) => /^POST \/tasks\/\d+\/subtasks$/.test(p))).toHaveLength(2);
  expect(paths.filter((p) => /^POST \/tasks\/\d+\/addTag$/.test(p))).toHaveLength(2);
  expect(paths.filter((p) => p === "POST /attachments")).toHaveLength(2);

  const parentIndex = paths.indexOf("POST /tasks");
  const firstSubtask = paths.findIndex((p) => /subtasks$/.test(p));
  expect(parentIndex).toBeLessThan(firstSubtask);

  // The attachment really was a multipart upload with a jpeg in it.
  const upload = fake.state.calls.find((c) => c.path.startsWith("/attachments"));
  const file = upload.parts.find((p) => p.name === "file");
  expect(upload.parts.find((p) => p.name === "parent").text).toBeTruthy();
  expect(file.filename).toMatch(/\.jpg$/);
  expect(file.size).toBeGreaterThan(1000);

  // Tags were created once and reused.
  expect(fake.state.tags.size).toBe(2);

  // Report opens in its own tab with a section per note.
  const [report] = await Promise.all([
    page.context().waitForEvent("page"),
    host.locator('.panel [data-act="report"]').click(),
  ]);
  await report.waitForLoadState();
  await expect(report).toHaveURL(/report\.html$/);
  await expect(report.locator("section.note")).toHaveCount(2);
  // The prototype's address is the title; what kind of document it is, is
  // the line above it.
  await expect(report.locator(".kicker")).toHaveText("Prototype review");
  await expect(report.locator("h1")).toContainText("127.0.0.1");
});

test("notes stay in the browser until Send is pressed", async ({ demo, seed, fake }) => {
  await seed();
  const page = await demo();
  await addNote(page, { target: "#hero-copy", title: "Nothing should leave yet" });

  // Only the settings read happened; no task was created.
  expect(callPaths(fake).filter((p) => p.startsWith("POST"))).toHaveLength(0);
  expect(fake.state.tasks.size).toBe(0);
});

test("the composer and the detail card both close from their ✕", async ({ demo, seed }) => {
  await seed();
  const page = await demo();
  const host = page.locator("#annot-host");

  // ✕ on the composer.
  await page.locator('[data-testid="hero-heading"]').click();
  await expect(host.locator(".card")).toBeVisible();
  await host.locator(".card .note-x").click();
  await expect(host.locator(".card")).toHaveCount(0);
  // The pending marker goes with it, rather than being left on the page.
  await expect(host.locator(".marker")).toHaveCount(0);

  // Escape does the same — the design has one way out, not two.
  await page.locator("#hero-copy").click();
  await host.locator(".card #t").press("Escape");
  await expect(host.locator(".card")).toHaveCount(0);
  await expect(host.locator(".marker")).toHaveCount(0);

  // ✕ on the detail card of a saved note.
  await page.locator("#pricing-copy").click();
  await host.locator(".card #t").fill("A note to reopen");
  await host.locator('.card [data-act="add"]').click();
  await expect(host.locator(".panel .note-row")).toHaveCount(1);

  await host.locator(".marker").first().click();
  await expect(host.locator(".card")).toBeVisible();
  await host.locator('.card [data-act="close"]').click();
  await expect(host.locator(".card")).toHaveCount(0);
  // Closing a detail card must not delete the note it was showing.
  await expect(host.locator(".panel .note-row")).toHaveCount(1);
  await expect(host.locator(".marker")).toHaveCount(1);
});
