// What a reviewer does, written once. The real-account run drives these
// against Asana, Notion, ClickUp and Google; `smoke.spec.mjs` in the ordinary
// suite drives the same ones against the fakes.
//
// That split is the point. The real run is the only thing that can say whether
// an API behaves the way an adapter believes, and it needs credentials nobody
// should have to hand out to find out that the *harness* is broken. So every
// part of it that is not the real API is covered by `npm test`, and what is
// left unproven is exactly the part that needs an account.

import { expect } from "@playwright/test";

export const host = (p) => p.locator("#annot-host");

/** Connect with a pasted credential: Notion, ClickUp, and Asana's token path. */
export async function connectWithToken(page, kind, token) {
  await host(page).locator('.bar [data-act="feedback"]').click();
  await host(page).locator('.panel [data-act="settings"]').click();
  await host(page).locator('.modal .tab[data-tab="connection"]').click();
  await host(page).locator(`.modal [data-kind="${kind}"]`).click();
  // The connect step is painted after the adapter has been asked which ways in
  // it has, so wait for the field to exist before deciding anything about it —
  // reading the DOM on the next line is reading the step before this one.
  await expect(host(page).locator(".modal #cToken")).toHaveCount(1);
  // Asana offers OAuth as well once a client id is configured, and the token
  // path is folded away behind "Use a token instead" when it does.
  const instead = host(page).locator('.modal [data-act="showPat"]');
  if (await instead.count()) await instead.click();
  await expect(host(page).locator(".modal #cToken")).toBeVisible();
  await host(page).locator(".modal #cToken").fill(token);
  await host(page).locator('.modal [data-act="pat"]').click();
  return pickContainer(page);
}

/** Connect through a real sign-in. The person at the keyboard does that part. */
export async function connectWithOAuth(page, kind) {
  await host(page).locator('.bar [data-act="feedback"]').click();
  await host(page).locator('.panel [data-act="settings"]').click();
  await host(page).locator('.modal .tab[data-tab="connection"]').click();
  await host(page).locator(`.modal [data-kind="${kind}"]`).click();
  await expect(host(page).locator('.modal [data-act="oauth"]')).toBeVisible();
  await host(page).locator('.modal [data-act="oauth"]').click();
  return pickContainer(page, 180_000);
}

/** Whichever of the reviewer's places the run was told to use, or the first. */
export async function pickContainer(page, timeout = 60_000) {
  const list = host(page).locator(".modal #cList .opt");
  await expect(list.first()).toBeVisible({ timeout });
  const want = process.env.SMOKE_CONTAINER;
  const row = want ? list.filter({ hasText: want }).first() : list.first();
  const name = (await row.innerText()).split("\n")[0].trim();
  await row.click();
  await host(page).locator('.modal [data-act="done"]').click();
  await expect(host(page).locator("#destWhere")).toContainText(name, { timeout: 30_000 });
  await host(page).locator('.modal [data-act="close"]').click();
  // A modal leaves the way it arrived, over a couple of hundred milliseconds,
  // and until it has gone its own backdrop is what a click on the prototype
  // lands on.
  await expect(host(page).locator(".modal")).toHaveCount(0);
  return name;
}

export async function writeNote(page, title, target = '[data-testid="hero-heading"]') {
  const rows = host(page).locator(".panel .note-row");
  const before = await rows.count();
  await page.locator(target).click();
  const card = host(page).locator(".card");
  await card.locator("#t").fill(title);
  // A label, because tagging is its own call at every destination and the one
  // most likely to be shaped differently from what the adapter believes.
  await card.locator('[data-act="labels"]').click();
  const bug = card.locator('.note-menu [data-l="Bug"]');
  if ((await bug.getAttribute("aria-checked")) !== "true") await bug.click();
  await card.locator('[data-act="labels"]').click();
  await card.locator('[data-act="add"]').click();
  await expect(rows).toHaveCount(before + 1);
}

export async function sendAndLand(page, n) {
  const panel = host(page).locator(".panel");
  await panel.locator('[data-act="send"]').click();
  await panel.locator('.discard [data-act="drop"]').click();
  // Real APIs are paced; the core waits between attachments on purpose.
  await expect(panel.locator(".note-row.sent")).toHaveCount(n, { timeout: 180_000 });
  const hint = await panel.locator("#hint").innerText();
  expect(hint.toLowerCase()).not.toContain("failed");
  return hint;
}

/**
 * Where the notes ended up, read back off the notes themselves — from the
 * service worker, not the page. A page's own world has no `chrome.storage`;
 * the content script's isolated world does, and Playwright cannot reach into
 * that one.
 */
export async function landedAt(worker) {
  return worker.evaluate(async () => {
    const all = await chrome.storage.local.get(null);
    const key = Object.keys(all).find((k) => k.startsWith("notes:"));
    return (all[key] || []).filter((n) => n.sent).map((n) => n.sent.url);
  });
}

/**
 * Two batches into the same place. The second one is what a fake cannot be
 * trusted on: `findOrCreateParent` has to find what it made a minute ago
 * rather than making a second parent beside it.
 */
export async function twoBatches(page, worker, mark) {
  await writeNote(page, `${mark} — first`);
  await sendAndLand(page, 1);
  const first = await landedAt(worker);
  expect(first[0]).toMatch(/^https?:\/\//);

  // A different element, because the first note's marker is sitting on the
  // last one — which is the marker doing its job, and a second click there is
  // a click on it rather than on the page.
  await writeNote(page, `${mark} — second`, "#pricing-copy");
  await sendAndLand(page, 2);
  const both = await landedAt(worker);
  expect(both).toHaveLength(2);
  expect(new Set(both).size).toBe(2);
  return both;
}
