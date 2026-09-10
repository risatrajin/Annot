// Two tabs on the same prototype. Neither may lose what the other wrote.

import { test, expect } from "../fixtures.mjs";

const host = (p) => p.locator("#bmq-host");

async function write(page, target, title) {
  await page.locator(target).click();
  await host(page).locator(".card #t").fill(title);
  await host(page).locator('.card [data-act="add"]').click();
}

test("a note written in one tab shows up in the other", async ({ demo, seed, context, fake }) => {
  await seed();
  const a = await demo();
  const b = await context.newPage();
  await b.goto(fake.demoUrl);
  await host(b).locator(".bar").waitFor();
  await host(b).locator('[data-act="feedback"]').click();

  await write(a, '[data-testid="hero-heading"]', "Written in tab A");
  await expect(host(a).locator(".panel .item")).toHaveCount(1);

  // No reload: the other tab hears the change and repaints.
  await expect(host(b).locator(".panel .item")).toHaveCount(1);
  await expect(host(b).locator(".panel .item .t")).toHaveText("Written in tab A");
  await expect(host(b).locator("#feedbackLabel")).toHaveText("Feedback (1)");
  await expect(host(b).locator(".marker")).toHaveCount(1);
});

test("the second tab does not save over the first tab's notes", async ({ demo, seed, context, fake, worker }) => {
  await seed();
  const a = await demo();
  const b = await context.newPage();
  await b.goto(fake.demoUrl);
  await host(b).locator(".bar").waitFor();

  await write(a, '[data-testid="hero-heading"]', "Written in tab A");
  await expect(host(a).locator(".panel .item")).toHaveCount(1);
  await write(b, "#pricing-copy", "Written in tab B");
  await expect(host(b).locator(".panel .item")).toHaveCount(2);

  // Both notes are on disk, and both tabs agree about them.
  const saved = await worker.evaluate(() => chrome.storage.local.get(null).then((all) => all[Object.keys(all).find((k) => k.startsWith("notes:"))]));
  expect(saved.map((n) => n.title)).toEqual(["Written in tab A", "Written in tab B"]);
  await expect(host(a).locator(".panel .item")).toHaveCount(2);

  await a.reload();
  await host(a).locator(".bar").waitFor();
  await expect(host(a).locator("#feedbackLabel")).toHaveText("Feedback (2)");
});

test("resolving, editing and removing all reach the other tab", async ({ demo, seed, context, fake }) => {
  await seed();
  const a = await demo();
  const b = await context.newPage();
  await b.goto(fake.demoUrl);
  await host(b).locator(".bar").waitFor();
  await host(b).locator('[data-act="feedback"]').click();

  await write(a, '[data-testid="hero-heading"]', "Headline is too long");
  await expect(host(b).locator(".panel .item")).toHaveCount(1);

  await host(a).locator(".panel .item .tick").click();
  await expect(host(b).locator(".panel .item")).toHaveClass(/done/);

  await host(b).locator(".marker").first().click();
  await host(b).locator('.card [data-act="edit"]').click();
  await host(b).locator(".card #t").fill("Headline is three words too long");
  await host(b).locator('.card [data-act="save"]').click();
  await expect(host(a).locator(".panel .item .t")).toHaveText("Headline is three words too long");

  // A note the other tab removes takes its open card with it.
  await expect(host(b).locator(".card")).toBeVisible();
  await host(a).locator(".panel .item .tick").click(); // un-resolve, to prove it is still live
  await expect(host(b).locator(".panel .item")).not.toHaveClass(/done/);

  await host(a).locator(".marker").first().click();
  await host(a).locator('.card [data-act="del"]').click();
  await expect(host(b).locator(".panel .item")).toHaveCount(0);
  await expect(host(b).locator(".card")).toHaveCount(0);
});

test("an undo in one tab keeps what the other wrote meanwhile", async ({ demo, seed, context, fake }) => {
  await seed();
  const a = await demo();
  const b = await context.newPage();
  await b.goto(fake.demoUrl);
  await host(b).locator(".bar").waitFor();

  await write(a, '[data-testid="hero-heading"]', "First");
  await expect(host(a).locator(".panel .item")).toHaveCount(1);

  await host(a).locator('.panel [data-act="clear"]').click();
  await expect(host(a).locator(".panel .item")).toHaveCount(0);

  // Tab B writes while the offer to undo is still standing.
  await write(b, "#pricing-copy", "Second");
  await expect(host(b).locator(".panel .item")).toHaveCount(1);

  await host(a).locator('.panel #hint [data-act="undo"]').click();
  await expect(host(a).locator(".panel .item")).toHaveCount(2);
  await expect(host(b).locator(".panel .item")).toHaveCount(2);
});
