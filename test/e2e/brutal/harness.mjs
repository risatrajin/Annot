// The brutal pass: pages, input, networks and lifecycles that fight back.
//
// Every test in this folder watches every console in the browser — the page,
// the service worker, the report tab, any extension page — and fails on an
// error or a warning from Annot. A release is the one moment nobody is standing
// beside the extension to explain a red line away.

import { test as base, expect } from "../../fixtures.mjs";

export { expect };

/**
 * Not Annot's, and not fixable from here: Chrome's own noise, and the fake
 * server's missing favicon. Everything else is a bug until it is explained.
 */
const NOT_OURS = [
  /Unchecked runtime\.lastError/,
  /favicon\.ico/,
  // A page under test that deliberately refuses to load something is being
  // hostile on purpose; each test that wants one says so by name instead.
];

/** Whatever the whole browser said, with the noise taken out. */
export function watchConsoles(context, { allow } = {}) {
  const said = [];
  // Playwright hands an option whose value is an array back as the tuple it
  // was declared with, so what arrives here is normalised rather than trusted.
  const extra = Array.isArray(allow) ? allow.filter((a) => a instanceof RegExp) : [];
  const ignore = [...NOT_OURS, ...extra];
  const ours = (line) => !ignore.some((re) => re.test(line));
  const listen = (where, target) => {
    target.on("console", (m) => {
      const type = m.type();
      if (type !== "error" && type !== "warning") return;
      const line = `${where} ${type}: ${m.text()}${m.location()?.url ? ` [${m.location().url}]` : ""}`;
      if (ours(line)) said.push(line);
    });
    target.on("pageerror", (e) => {
      const line = `${where} pageerror: ${e.message}`;
      if (ours(line)) said.push(line);
    });
  };
  for (const p of context.pages()) listen("page", p);
  for (const w of context.serviceWorkers()) listen("worker", w);
  context.on("page", (p) => listen("page", p));
  context.on("serviceworker", (w) => listen("worker", w));
  return said;
}

/**
 * `said` is armed for every test in this folder, and checked when it ends, so
 * no test can forget to. `open(path, opts)` puts a brutal fixture page on
 * screen with review already switched on for it.
 */
export const test = base.extend({
  /**
   * Lines a test has a reason to expect, as regexes. A spec that has one
   * overrides this fixture — `test.extend({ allowSaid: ... })` — rather than
   * declaring it an option, because Playwright reads an option whose value is
   * an array as the tuple an option is declared with.
   *
   * Reloading the extension under an open page is the case that needs it: the
   * old content script is talking to something that is gone, and saying so
   * once is correct. What those tests measure is that it is said once, and not
   * again on every mouse move.
   */
  allowSaid: async ({}, use) => {
    await use([]);
  },

  said: async ({ context, allowSaid }, use) => {
    const said = watchConsoles(context, { allow: allowSaid });
    await use(said);
    expect(said, "the browser said something").toEqual([]);
  },

  open: async ({ context, fake, seed, said }, use) => {
    void said; // arm the watcher before anything is loaded
    await use(async (file, { query = "", sync = {}, local = {} } = {}) => {
      await seed({ sync, local });
      const page = context.pages()[0] ?? (await context.newPage());
      // "../index.html" reaches the plain demo page, which several of these
      // tests want: what is hostile is the input, not the page.
      const path = file.startsWith("../") ? file.slice(3) : `brutal/${file}`;
      await page.goto(`${fake.url}/demo/${path}${query}`);
      await page.locator("#annot-host .bar").waitFor();
      return page;
    });
  },
});

// Storage written by every earlier shape of Annot is seeded and opened in
// migrate.spec.mjs, which owns loading old data. It is not repeated here.

export const host = (p) => p.locator("#annot-host");

/**
 * Writes a note on whatever is at `target`. Waiting for the composer to close
 * is not waiting for the note: the write is queued behind a re-read of
 * storage, so anything that then reads storage has to wait for the count.
 */
export async function write(page, target, title, { force = false } = {}) {
  await page.locator(target).click({ force });
  await expect(host(page).locator(".card #t")).toBeVisible();
  await host(page).locator(".card #t").fill(title);
  await host(page).locator('.card [data-act="add"]').click();
  await expect(host(page).locator(".card")).toHaveCount(0);
}

/** The notes as storage holds them, which is the only copy that matters. */
export const stored = (worker) =>
  worker.evaluate(async () => {
    const all = await chrome.storage.local.get(null);
    const list = all[Object.keys(all).find((k) => k.startsWith("notes:"))] || [];
    // The pictures live in `shot:<id>`; a test about a picture wants them back.
    return list.map((n) => ({ ...(all[`shot:${n.id}`] || {}), ...n }));
  });

/** The notes, once there are `n` of them. */
export async function settled(worker, n) {
  await expect.poll(async () => (await stored(worker)).length, { timeout: 10_000 }).toBe(n);
  return stored(worker);
}
