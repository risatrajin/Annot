// The first run's four steps. It teaches by asking: each step gets out of the
// way the moment the reviewer does the thing it is about, and Next is there
// for anyone who would rather read than try.

import { test, expect } from "../fixtures.mjs";

const host = (p) => p.locator("#annot-host");
const coach = (p) => host(p).locator(".coach");

/** A reviewer who has never been here: no name, no hints. */
async function firstRun(context, fake, seed, { hints = {} } = {}) {
  // Explicitly empty: the fixture marks the tour done for every other spec.
  await seed({ replace: true, sync: {}, local: { hints } });
  const page = context.pages()[0] ?? (await context.newPage());
  await page.goto(fake.demoUrl);
  return page;
}

async function sayWhoIAm(page) {
  await host(page).locator("#who").fill("Rajin");
  await host(page).locator('[data-act="start"]').click();
}

test("the four steps follow what the reviewer does", async ({ context, fake, seed, worker }) => {
  const page = await firstRun(context, fake, seed);

  // Nothing before the name: the tour has nothing to point at yet.
  await expect(coach(page)).toHaveCount(0);
  await sayWhoIAm(page);

  await expect(coach(page)).toContainText("Step 1 of 4");
  await expect(coach(page)).toContainText("Write one");

  // Writing one answers the first step, so it moves on by itself.
  await page.locator('[data-testid="hero-heading"]').click();
  await host(page).locator(".card #t").fill("Headline is too long");
  await host(page).locator('.card [data-act="add"]').click();
  await expect(coach(page)).toContainText("Step 2 of 4");

  // The note opened the list by itself, so an open panel is not the answer
  // here — pressing Feedback is.
  await expect(host(page).locator(".panel")).toBeVisible();
  await expect(coach(page)).toContainText("Step 2 of 4");
  await host(page).locator('.bar [data-act="feedback"]').click();
  await expect(coach(page)).toContainText("Step 3 of 4");

  // The last two are read rather than done, so Next carries them.
  await coach(page).locator('[data-act="tour-next"]').click();
  await expect(coach(page)).toContainText("Step 4 of 4");
  await coach(page).locator('[data-act="tour-next"]').click();
  await expect(coach(page)).toHaveCount(0);

  const { hints } = await worker.evaluate(() => chrome.storage.local.get("hints"));
  expect(hints.tour).toBeTruthy();
});

test("opening the devices answers its own step", async ({ context, fake, seed }) => {
  const page = await firstRun(context, fake, seed);
  await sayWhoIAm(page);

  // Straight to the third step, then do what it asks rather than reading it.
  await coach(page).locator('[data-act="tour-next"]').click();
  await coach(page).locator('[data-act="tour-next"]').click();
  await expect(coach(page)).toContainText("Step 3 of 4");

  await host(page).locator('.bar [data-act="mobile"]').click();
  await expect(host(page).locator(".wall")).toBeVisible();
  await expect(coach(page)).toContainText("Step 4 of 4");
});

test("it runs once, and Skip is the end of it", async ({ context, fake, seed, worker }) => {
  const page = await firstRun(context, fake, seed);
  await sayWhoIAm(page);
  await expect(coach(page)).toContainText("Step 1 of 4");

  await coach(page).locator('[data-act="tour-skip"]').click();
  await expect(coach(page)).toHaveCount(0);
  const { hints } = await worker.evaluate(() => chrome.storage.local.get("hints"));
  expect(hints.tour).toBeTruthy();

  // A reload is a second start, and it says nothing.
  await page.reload();
  await host(page).locator(".bar").waitFor();
  await page.waitForTimeout(400);
  await expect(coach(page)).toHaveCount(0);
});

test("a step answered on one page is not asked again on the next", async ({ context, fake, seed }) => {
  const page = await firstRun(context, fake, seed);
  await sayWhoIAm(page);
  await coach(page).locator('[data-act="tour-next"]').click();
  await expect(coach(page)).toContainText("Step 2 of 4");

  // A prototype is walked through, and the overlay is built again on each
  // page. It picks up where it was rather than starting over.
  await page.reload();
  await host(page).locator(".bar").waitFor();
  await expect(coach(page)).toContainText("Step 2 of 4");
});

test("someone who has reviewed here before is not taught again", async ({ context, fake, seed }) => {
  // `reviewOn` is what the one-line hint this replaces used to write, so an
  // install that has already been used gets no tour.
  const page = await firstRun(context, fake, seed, { hints: { reviewOn: Date.now() } });
  await sayWhoIAm(page);
  await page.waitForTimeout(400);
  await expect(coach(page)).toHaveCount(0);
});

test("a step is one voice: the old one-line hints wait for it to finish", async ({ context, fake, seed }) => {
  const page = await firstRun(context, fake, seed);
  await sayWhoIAm(page);

  // "That is one" would otherwise land on top of step 2.
  await page.locator('[data-testid="hero-heading"]').click();
  await host(page).locator(".card #t").fill("Headline is too long");
  await host(page).locator('.card [data-act="add"]').click();
  await expect(coach(page)).toHaveCount(1);
  await expect(coach(page)).toContainText("Step 2 of 4");
});

test("a step never touches what is being written", async ({ context, fake, seed, worker }) => {
  const page = await firstRun(context, fake, seed);
  await sayWhoIAm(page);
  await expect(coach(page)).toContainText("Step 1 of 4");

  // The card covers the step while it is being written in, and finishing the
  // note ends step one and paints step two. Whatever was typed has to survive
  // both of those.
  await page.locator('[data-testid="hero-heading"]').click();
  const card = host(page).locator(".card");
  await card.locator("#t").fill("Headline is too long\nAnd the button under it");
  await expect(coach(page)).toHaveCount(0);
  await expect(card.locator("#t")).toHaveValue("Headline is too long\nAnd the button under it");
  await card.locator('[data-act="add"]').click();
  await expect(coach(page)).toContainText("Step 2 of 4");

  const saved = await worker.evaluate(() =>
    chrome.storage.local.get(null).then((a) => a[Object.keys(a).find((k) => k.startsWith("notes:"))]),
  );
  expect(saved[0].title).toBe("Headline is too long");
  expect(saved[0].desc).toBe("And the button under it");

  // Editing over a step is the same bargain: the card is the reviewer's, and
  // a coach card is only ever something to read beside it.
  await host(page).locator(".marker").first().click();
  await host(page).locator('.card [data-act="edit"]').click();
  await card.locator("#t").fill("Rewritten while a step was up");
  await expect(card.locator("#t")).toHaveValue("Rewritten while a step was up");
  await card.locator('[data-act="save"]').click();

  const after = await worker.evaluate(() =>
    chrome.storage.local.get(null).then((a) => a[Object.keys(a).find((k) => k.startsWith("notes:"))]),
  );
  expect(after[0].title).toBe("Rewritten while a step was up");
});

test("a step waits behind a dialog rather than being lost to it", async ({ context, fake, seed }) => {
  const page = await firstRun(context, fake, seed);
  await sayWhoIAm(page);
  await expect(coach(page)).toContainText("Step 1 of 4");

  // Settings, opened in the middle of the tour. A bubble floating over a
  // dialog is two things asking at once, so the step is put away —
  await host(page).locator('.bar [data-act="feedback"]').click();
  await host(page).locator('.bar [data-act="settings"]').click();
  await expect(host(page).locator(".modal h2")).toHaveText("Settings");
  await expect(coach(page)).toHaveCount(0);

  // — and comes back when the dialog goes. It used to stay gone, which left
  // no tour at all and no way back to it short of reloading the page.
  await host(page).locator('.modal [data-act="close"]').click();
  await expect(host(page).locator(".modal")).toHaveCount(0);
  await expect(coach(page)).toContainText("Step 1 of 4");
});

test("a step waits behind the card it asked the reviewer to open", async ({ context, fake, seed }) => {
  const page = await firstRun(context, fake, seed);
  await sayWhoIAm(page);
  await expect(coach(page)).toContainText("Step 1 of 4");

  // Step one asks for a click on the page, and that opens a composer over it.
  await page.locator('[data-testid="hero-heading"]').click();
  await expect(host(page).locator(".card #t")).toBeVisible();
  await expect(coach(page)).toHaveCount(0);

  // Thought better of it: the step is still the one to answer.
  await host(page).locator('.card [data-act="cancel"]').first().click();
  await expect(host(page).locator(".card")).toHaveCount(0);
  await expect(coach(page)).toContainText("Step 1 of 4");
});

// The step about the wall said "ten devices" while there were fourteen. A
// count in copy is a count nobody updates when the list grows, so there is
// none — the product's own word for the wall is "every screen".
test("the step about the wall does not count the devices", async ({ demo, seed, worker }) => {
  await seed({ local: { hints: {} } });
  const page = await demo();
  const text = await worker.evaluate(() => chrome.i18n.getMessage("tourSizesText"));
  expect(text).toBeTruthy();
  expect(text).not.toMatch(/\b\d+\b/);
  expect(text).not.toMatch(/\b(two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen)\b/i);
  void page;
});
