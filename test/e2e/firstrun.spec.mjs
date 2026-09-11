// The whole first run: one modal on the page the reviewer is already looking at.

import { test, expect } from "../fixtures.mjs";

const host = (p) => p.locator("#annot-host");

test("the first review asks who is reviewing, and saves it", async ({ context, fake, seed, worker }) => {
  await seed({ replace: true, sync: {} });
  const page = context.pages()[0] ?? (await context.newPage());
  await page.goto(fake.demoUrl);
  await page.locator("#annot-host .modal").waitFor();

  const modal = host(page).locator(".modal");
  await expect(modal.locator("h2")).toHaveText("Who is reviewing?");
  await expect(modal.locator(".fine")).toHaveText("Annotations stay in this browser until you make a report.");

  // Nothing to press until there is a name to save.
  const start = modal.locator('[data-act="start"]');
  await expect(start).toHaveText("Start reviewing");
  await expect(start).toBeDisabled();

  await modal.locator("#who").fill("Ada");
  await expect(start).toBeEnabled();
  await start.click();

  await expect(modal).toHaveCount(0);
  await expect(host(page).locator(".bar")).toBeVisible();

  const { me } = await worker.evaluate(() => chrome.storage.sync.get("me"));
  expect(me).toEqual({ name: "Ada" });
});

test("Enter submits the name", async ({ context, fake, seed, worker }) => {
  await seed({ replace: true, sync: {} });
  const page = context.pages()[0] ?? (await context.newPage());
  await page.goto(fake.demoUrl);

  await host(page).locator("#who").fill("Grace");
  await host(page).locator("#who").press("Enter");

  await expect(host(page).locator(".modal")).toHaveCount(0);
  const { me } = await worker.evaluate(() => chrome.storage.sync.get("me"));
  expect(me).toEqual({ name: "Grace" });
});

test("the name is asked for once, ever", async ({ context, fake, seed }) => {
  await seed({ replace: true, sync: {} });
  const page = context.pages()[0] ?? (await context.newPage());
  await page.goto(fake.demoUrl);
  await host(page).locator("#who").fill("Ada");
  await host(page).locator("#who").press("Enter");
  await expect(host(page).locator(".modal")).toHaveCount(0);

  // Same site again, and a different one: no modal either time.
  await page.reload();
  await expect(host(page).locator(".bar")).toBeVisible();
  await expect(host(page).locator(".modal")).toHaveCount(0);

  await page.goto(`${fake.url}/demo/index.html?second=1`);
  await expect(host(page).locator(".bar")).toBeVisible();
  await expect(host(page).locator(".modal")).toHaveCount(0);
});

test("notes carry the name that was typed", async ({ context, fake, seed }) => {
  await seed({ replace: true, sync: {} });
  const page = context.pages()[0] ?? (await context.newPage());
  await page.goto(fake.demoUrl);
  await host(page).locator("#who").fill("Ada");
  await host(page).locator("#who").press("Enter");
  await expect(host(page).locator(".bar")).toBeVisible();

  await page.locator('[data-testid="hero-heading"]').click();
  await host(page).locator(".card #t").fill("Headline is too long");
  await host(page).locator('.card [data-act="add"]').click();
  await expect(host(page).locator(".panel .note-row")).toHaveCount(1);
  // The row carries the note's number, its device and its day; who wrote it
  // is on the note itself.
  await host(page).locator(".marker").first().click();
  await expect(host(page).locator(".card .d-who")).toContainText("Ada");
});
