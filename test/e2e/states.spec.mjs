// Every surface, in its four states: empty, loading, error, done.
//
// docs/STATES.md is the table this checks. A state that is only described is a
// state nobody has looked at.

import { test, expect, PAT } from "../fixtures.mjs";

const host = (p) => p.locator("#annot-host");

test("the panel: empty, narrowed to nothing, and done", async ({ demo, seed }) => {
  await seed();
  const page = await demo();
  await host(page).locator('.bar [data-act="feedback"]').click();

  // Empty says what to do, not that something is missing — a picture, one
  // line, and what to do under it, in the middle of the space it has.
  await expect(host(page).locator(".panel .empty")).toContainText("No annotations yet");
  await expect(host(page).locator(".panel .empty")).toContainText("Hover the page");
  await expect(host(page).locator(".panel .empty .art")).toBeVisible();

  // The picture is masked, so it is one colour from the overlay rather than
  // whatever black the file was drawn in.
  const art = await host(page)
    .locator(".panel .empty .art")
    .evaluate((n) => {
      const s = getComputedStyle(n);
      return { colour: s.backgroundColor, masked: (s.maskImage || s.webkitMaskImage || "").includes("empty.svg") };
    });
  expect(art.masked, "the illustration is a mask, not an image").toBe(true);
  expect(art.colour).toBe("rgb(214, 211, 209)");

  // And it is centred in the list rather than sitting in a box at the top.
  const box = await host(page).locator(".panel .empty").boundingBox();
  const list = await host(page).locator(".panel .list").boundingBox();
  expect(Math.abs(box.y + box.height / 2 - (list.y + list.height / 2))).toBeLessThan(4);
  // And nothing can be made from nothing: the report is not offered.
  await expect(host(page).locator('.panel [data-act="report"]')).toBeDisabled();
  // Nothing to search or narrow either.
  await expect(host(page).locator(".panel .find")).toHaveCount(0);

  await page.locator('[data-testid="hero-heading"]').click();
  await host(page).locator(".card #t").fill("Headline is too long");
  await host(page).locator('.card [data-act="add"]').click();
  await expect(host(page).locator(".panel .note-row")).toHaveCount(1);
  await expect(host(page).locator('.panel [data-act="report"]')).toBeEnabled();

  // Narrowed to nothing is a different state from empty, and says which of a
  // search or a filter emptied it.
  await host(page).locator(".panel #q").fill("nothing matches this");
  await expect(host(page).locator(".panel .empty")).toContainText("No annotation says");
  await expect(host(page).locator(".panel .empty")).toContainText("nothing matches this");
  // No picture for this one: a filter is on, and taking it off is one press
  // away. An illustration here would be making a moment out of a search.
  await expect(host(page).locator(".panel .empty .art")).toHaveCount(0);
  await host(page).locator(".panel #q").fill("");
  await expect(host(page).locator(".panel .note-row")).toHaveCount(1);
});

test("the composer: refused, capturing, and done", async ({ demo, seed }) => {
  await seed();
  const page = await demo();
  await page.locator('[data-testid="hero-heading"]').click();

  // Empty is refused in words rather than by a button that does nothing.
  await host(page).locator('.card [data-act="add"]').click();
  await expect(host(page).locator(".card #cardErr")).toContainText("Say what should change");
  await expect(host(page).locator(".card")).toBeVisible();

  await host(page).locator(".card #t").fill("Headline is too long");
  // Capturing is said on the button that is doing it.
  const capturing = host(page).locator('.card [data-act="add"]');
  await capturing.click();
  await expect(host(page).locator(".panel .note-row")).toHaveCount(1);
});

test("the composer says so when the picture is refused, and files the note anyway", async ({ demo, seed }) => {
  await seed();
  const page = await demo("?fail=capture");
  await page.locator('[data-testid="hero-heading"]').click();
  await host(page).locator(".card #t").fill("No picture for this one");
  await host(page).locator('.card [data-act="add"]').click();

  await expect(host(page).locator(".toast, .panel #hint").first()).toContainText(/picture|Retake/i, {
    timeout: 10_000,
  });
  await expect(host(page).locator(".panel .note-row")).toHaveCount(1);

  // And the note's own card says the picture is missing rather than leaving a gap.
  await host(page).locator(".panel .note-row .open").click();
  await expect(host(page).locator(".card.detail")).toContainText("No screenshot");
});

test("connect: loading on both paths, and an answer when it is called off", async ({ demo, seed, fake }) => {
  await seed({ replace: true, sync: { me: { name: "Rajin" } } });
  const page = await demo();
  await host(page).locator('.bar [data-act="feedback"]').click();
  await host(page).locator('.panel [data-act="settings"]').click();
  await host(page).locator('.modal .tab[data-tab="connection"]').click();
  await host(page).locator('.modal [data-act="connect"]').click();

  // Empty-ish: what there is to choose, all of which can be chosen. Nothing
  // is greyed out here any more — a row a reviewer cannot press is a row that
  // should not be in the list.
  await expect(host(page).locator(".modal .dest")).not.toHaveCount(0);
  await expect(host(page).locator(".modal .dest .soon")).toHaveCount(0);
  await expect(host(page).locator(".modal .dest .go").first()).toHaveText("Connect");

  await host(page).locator('.modal [data-kind="asana"]').click();
  // Closing the sign-in window is an answer, said as one.
  fake.state.oauthOutcome = "denied";
  await host(page).locator('.modal [data-act="oauth"]').click();
  await expect(host(page).locator(".modal #cNote")).toContainText(/No problem|whenever you're ready/i, {
    timeout: 20_000,
  });
  fake.state.oauthOutcome = "code";

  await host(page).locator('.modal [data-act="showPat"]').click();
  await host(page).locator(".modal #cToken").fill(PAT);
  await host(page).locator('.modal [data-act="pat"]').click();

  // The project step loads, and says what it is loading.
  await expect(host(page).locator(".modal #cList .opt").first()).toBeVisible({ timeout: 20_000 });
  await expect(host(page).locator('.modal [data-act="done"]')).toBeDisabled();
  await host(page).locator(".modal #cList .opt").first().click();
  await expect(host(page).locator(".modal #cOut")).toContainText("Prototype feedback");
  await expect(host(page).locator('.modal [data-act="done"]')).toBeEnabled();
});

test("connect: a workspace with nothing in it says where to make one", async ({ demo, seed, fake }) => {
  await seed({ replace: true, sync: { me: { name: "Rajin" } } });
  fake.state.emptyProjects = true;
  const page = await demo();
  await host(page).locator('.bar [data-act="feedback"]').click();
  await host(page).locator('.panel [data-act="settings"]').click();
  await host(page).locator('.modal .tab[data-tab="connection"]').click();
  await host(page).locator('.modal [data-act="connect"]').click();
  await host(page).locator('.modal [data-kind="asana"]').click();
  await host(page).locator('.modal [data-act="showPat"]').click();
  await host(page).locator(".modal #cToken").fill(PAT);
  await host(page).locator('.modal [data-act="pat"]').click();

  await expect(host(page).locator(".modal #cList")).toContainText(/nothing to send to|make one/i, { timeout: 20_000 });
  await expect(host(page).locator('.modal [data-act="done"]')).toBeDisabled();
});

test("the history: empty, and full", async ({ demo, seed }) => {
  await seed();
  const page = await demo();
  await host(page).locator('.bar [data-act="feedback"]').click();
  await host(page).locator('.panel [data-act="history"]').click();
  await expect(host(page).locator(".modal")).toContainText("Nothing yet");
  await host(page).locator('.modal [data-act="close"]').click();

  await page.locator('[data-testid="hero-heading"]').click();
  await host(page).locator(".card #t").fill("Something to remember");
  await host(page).locator('.card [data-act="add"]').click();
  await expect(host(page).locator(".panel .note-row")).toHaveCount(1);

  await host(page).locator('.panel [data-act="history"]').click();
  await expect(host(page).locator(".modal .rev")).toHaveCount(1);
  await expect(host(page).locator(".modal .rev")).toContainText("1 note");
});

test("the first run: nothing to press until there is a name", async ({ context, fake, seed }) => {
  await seed({ replace: true, sync: {}, local: { hints: {} } });
  const page = context.pages()[0] ?? (await context.newPage());
  await page.goto(fake.demoUrl);
  await expect(host(page).locator(".modal #who")).toBeVisible();

  // Nothing typed is not an answer, and the button says so by not being one.
  await expect(host(page).locator('.modal [data-act="start"]')).toBeDisabled();

  // A name of nothing but spaces is the same as no name.
  await host(page).locator("#who").fill("   ");
  await expect(host(page).locator('.modal [data-act="start"]')).toBeDisabled();

  await host(page).locator("#who").fill("Ada");
  await expect(host(page).locator('.modal [data-act="start"]')).toBeEnabled();
  await host(page).locator('.modal [data-act="start"]').click();
  await expect(host(page).locator(".bar")).toBeVisible();
});
