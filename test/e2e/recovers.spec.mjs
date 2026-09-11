// What Annot does when the browser will not do what it asked. Every one of these
// used to be a silence: a toolbar press with no overlay, a hint that could not
// be written down taking the whole first run with it, or Chrome's own wording
// handed to a reviewer who cannot act on it.

import { test, expect } from "../fixtures.mjs";

const host = (p) => p.locator("#annot-host");

test("notes that cannot be read still give a working overlay, and say why", async ({ demo, seed }) => {
  await seed();
  // The build's fault shim refuses every read of this origin's notes.
  const page = await demo("?fail=read-notes");

  // The overlay is here. It used to not be: the failed read rejected the whole
  // mount, so the toolbar press did nothing and said nothing.
  await expect(host(page).locator(".bar")).toBeVisible();
  await expect(host(page).locator(".toast, .panel #hint.err").first()).toContainText("would not read the annotations", {
    timeout: 10_000,
  });

  // And it is usable: an empty list is a list.
  await host(page).locator('.bar [data-act="feedback"]').click();
  await expect(host(page).locator(".panel")).toBeVisible();
  await expect(host(page).locator(".panel .empty")).toContainText("No annotations yet");
});

test("a hint that cannot be written down is shown again rather than swallowing the run", async ({ demo, seed }) => {
  await seed({ replace: true, sync: {}, local: { hints: {} } });
  // Every write of `hints` is refused. The first run has to survive it.
  const page = await demo("?fail=hints");

  await expect(host(page).locator(".modal #who")).toBeVisible();
  await host(page).locator("#who").fill("Ada");
  await host(page).locator('.modal [data-act="start"]').click();

  // The tour still runs, and still gets out of the way when asked.
  await expect(host(page).locator(".coach")).toBeVisible();
  await host(page).locator('.coach [data-act="tour-skip"]').click();
  await expect(host(page).locator(".coach")).toHaveCount(0);

  // A note can still be written, which is the thing the run exists for.
  await page.locator('[data-testid="hero-heading"]').click();
  await host(page).locator(".card #t").fill("Written while nothing could be remembered");
  await host(page).locator('.card [data-act="add"]').click();
  await expect(host(page).locator(".panel .note-row")).toHaveCount(1);
});

test("a recorder that was never started is answered, not left to Chrome", async ({ bg }) => {
  // Nothing is recording, so there is no offscreen document to ask. That is a
  // state with a name — `idle` — rather than a message sent into nothing and
  // Chrome's "Could not establish connection" handed back as the explanation.
  const r = await bg({ type: "voice-stop" });
  expect(r.ok).toBe(false);
  expect(r.code).toBe("idle");
  expect(r.error || "").not.toMatch(/Could not establish connection|receiving end/i);
});
