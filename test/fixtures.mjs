// Playwright fixtures: one fake Asana per worker, a fresh Chrome profile with the
// extension loaded per test, plus helpers for seeding chrome.storage and for
// opening the popup while a real page stays the active tab.

import { test as base, expect, chromium } from "@playwright/test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { createFakeAsana, PAT, SHIM_KEY, AI_KEY, ECHO_KEY, OAUTH_CLIENT_ID } from "./fake-asana.mjs";
import { buildExtension } from "./build.mjs";
import { googleState, seedGoogle } from "./fake-google.mjs";
import { toolsState, seedTools } from "./fake-tools.mjs";

export { expect, PAT, SHIM_KEY, AI_KEY, ECHO_KEY, OAUTH_CLIENT_ID };

/**
 * The annotations as the overlay holds them.
 *
 * `notes:<origin>` stores the list without its pictures — they live in
 * `shot:<id>`, so that ticking a label does not rewrite forty megabytes — and
 * a test that is about a picture wants the two put back together.
 */
export const storedNotes = (worker) =>
  worker.evaluate(async () => {
    const all = await chrome.storage.local.get(null);
    const key = Object.keys(all).find((k) => k.startsWith("notes:"));
    const list = all[key] || [];
    return list.map((n) => ({ ...(all[`shot:${n.id}`] || {}), ...n }));
  });

/**
 * Narrow or reorder the list. Both used to be controls of their own in the
 * panel — a row of chips and a select — and both are behind the sift button
 * beside the search now, so a test says which one it wants rather than where
 * it happens to sit.
 */
export async function sift(page, id) {
  const host = page.locator("#annot-host");
  await host.locator('.panel [data-act="sift"]').click();
  await host.locator(`.pmenu [data-f="${id}"], .pmenu [data-o="${id}"]`).click();
  await expect(host.locator(".pmenu")).toHaveCount(0);
}

/**
 * What the sift button is offering, as `["Show", "All", "Not sent 3", …]`.
 * Read off the rows rather than from their text: every row carries a tick box
 * whose ✓ is there whether it is ticked or not, and a count with no space in
 * front of it, so `textContent` alone says "✓Not sent3".
 */
export async function siftMenu(page) {
  const host = page.locator("#annot-host");
  await host.locator('.panel [data-act="sift"]').click();
  // The headings and the options in the order they are read. Show and Order
  // are radiogroups, so their options are a level down from the menu.
  const out = await host.locator(".pmenu .pmenu-t, .pmenu .opt").evaluateAll((ns) =>
    ns.map((n) =>
      n.classList.contains("pmenu-t")
        ? n.textContent.trim()
        : [...n.querySelectorAll("span")]
            .filter((s) => !s.classList.contains("box"))
            .map((s) => s.textContent.trim())
            .join(" "),
    ),
  );
  await host.locator('.panel [data-act="sift"]').click();
  await expect(host.locator(".pmenu")).toHaveCount(0);
  return out;
}

const SHIM_SOURCE = fileURLToPath(new URL("./shim/shim.js", import.meta.url));
const FAULT_SOURCE = fileURLToPath(new URL("./fault-shim.js", import.meta.url));
const VOICE_SOURCE = fileURLToPath(new URL("./voice-shim.js", import.meta.url));
const VOICE_SCENARIO = fileURLToPath(new URL("./voice-scenario.js", import.meta.url));

export const test = base.extend({
  // One server + one built copy of the extension per worker.
  fake: [
    async ({}, use) => {
      const fake = createFakeAsana();
      const info = await fake.listen(0);
      await use(Object.assign(fake, info));
      await fake.close();
    },
    { scope: "worker" },
  ],

  build: [
    async ({ fake }, use) => {
      const built = await buildExtension(
        {
          // Same retry budget as production, on a clock the suite can afford.
          // Retry-After is honored as sent, so the 429 test still waits a real
          // second; only the self-chosen backoff is scaled down.
          backoffMs: 60,
          maxBackoffMs: 240,
          destinations: {
            asana: {
              apiBase: fake.apiBase,
              oauthAuthorizeUrl: `${fake.url}/-/oauth_authorize`,
              oauthTokenUrl: `${fake.url}/-/oauth_token`,
              oauthRevokeUrl: `${fake.url}/-/oauth_revoke`,
              oauthClientId: OAUTH_CLIENT_ID,
            },
            gdocs: {
              docBase: `${fake.url}/gapi/docs/v1`,
              driveBase: `${fake.url}/gapi/drive/v3`,
              uploadBase: `${fake.url}/gapi/upload/drive/v3`,
              userinfoUrl: `${fake.url}/gapi/userinfo`,
              docUrl: `${fake.url}/doc/`,
              fileUrl: `${fake.url}/file/`,
              oauthAuthorizeUrl: `${fake.url}/-/google_authorize`,
              oauthTokenUrl: `${fake.url}/-/google_token`,
              oauthRevokeUrl: `${fake.url}/-/google_revoke`,
              oauthClientId: OAUTH_CLIENT_ID,
            },
            notion: { apiBase: `${fake.url}/notion/v1` },
            clickup: { apiBase: `${fake.url}/clickup/v2` },
            shim: { apiBase: `${fake.url}/shim/v1` },
          },
          // Writing help points at the fake too, so no test ever calls a real
          // provider or needs a real key.
          // Every provider, not only the ones a test names: an override that
          // misses one would let that one reach the real API.
          writing: Object.fromEntries(
            ["anthropic", "openai", "google", "groq", "mistral", "kimi", "deepseek"].map((id) => [
              id,
              { apiBase: `${fake.url}/ai/v1`, model: "test-model", hearModel: "test-hear-model" },
            ]),
          ),
        },
        // The second adapter exists only in the test build. It is what proves
        // background.js is destination-neutral. The microphone lives in the
        // offscreen document, so its stand-in goes there; the page only says
        // which scenario the test asked for.
        {
          adapters: [{ id: "shim", source: SHIM_SOURCE }],
          shims: [FAULT_SOURCE, VOICE_SCENARIO],
          offscreen: [VOICE_SOURCE],
        },
      );
      await use(built.dir);
      await built.cleanup();
    },
    { scope: "worker" },
  ],

  // Fresh profile per test so chrome.storage never leaks between tests.
  context: async ({ build, fake }, use) => {
    fake.state.calls = [];
    fake.state.tasks.clear();
    fake.state.tags.clear();
    fake.state.attachments = [];
    fake.state.failures = [];
    fake.state.accessTokenTtl = 3600;
    fake.state.emptyProjects = false;
    fake.state.oauthOutcome = "code";
    // Google's documents and files are per test too: the doc a review lands in
    // is found again by its name, so one test's would be the next test's.
    fake.state.google = googleState();
    seedGoogle(fake.state.google);
    fake.state.tools = toolsState();
    seedTools(fake.state.tools);

    const profile = await mkdtemp(join(tmpdir(), "annot-profile-"));
    const context = await chromium.launchPersistentContext(profile, {
      // New headless mode; the old one cannot load extensions. ANNOT_CHROMIUM
      // points at a binary on machines without the Playwright-managed one.
      ...(process.env.ANNOT_CHROMIUM ? { executablePath: process.env.ANNOT_CHROMIUM } : { channel: "chromium" }),
      headless: true,
      // Retina, like the machines this is actually used on. Rendering faults
      // that only show at 2x — soft edges, seams — are invisible at 1x.
      deviceScaleFactor: 2,
      args: [`--disable-extensions-except=${build}`, `--load-extension=${build}`],
    });
    await use(context);
    await context.close();
    await rm(profile, { recursive: true, force: true });
  },

  worker: async ({ context }, use) => {
    let [sw] = context.serviceWorkers();
    if (!sw) sw = await context.waitForEvent("serviceworker");
    await use(sw);
  },

  extensionId: async ({ worker }, use) => {
    await use(new URL(worker.url()).host);
  },

  // Seeds storage as if the reviewer had already connected and picked a place
  // for notes to land.
  seed: async ({ worker, fake }, use) => {
    await use(async ({ sync = {}, local = {}, replace = false } = {}) => {
      const payload = {
        sync: replace
          ? sync
          : {
              destination: {
                kind: "asana",
                auth: { method: "pat", token: PAT },
                container: { id: "700", name: "Prototype feedback", group: { id: "900", name: "Test Workspace" } },
              },
              me: {
                id: "42",
                name: "Test Reviewer",
                email: "reviewer@example.com",
                groups: [{ id: "900", name: "Test Workspace" }],
              },
              ...sync,
            },
        // annotDebug opens the shadow root so Playwright selectors can reach inside.
        // The first run's four steps are marked done: a coach card over every
        // test is noise, and a step that repaints while a test is typing is a
        // flake. The tour's own spec passes `hints: {}` to get them back.
        // annotDestinations offers the Connection tab, which 0.2.0 does not:
        // the adapters are all here and all driven through the flow a reviewer
        // uses, and what ships is reports-first until the two OAuth apps are
        // registered. See `settingsTabs` in content.js.
        local: {
          activeOrigins: [fake.url],
          annotDebug: true,
          annotDestinations: true,
          hints: { tour: 1 },
          ...local,
        },
      };
      await worker.evaluate(async ({ sync, local }) => {
        await chrome.storage.sync.clear();
        await chrome.storage.local.clear();
        await chrome.storage.sync.set(sync);
        await chrome.storage.local.set(local);
      }, payload);
    });
  },

  // The same, but pointed at the generic shim destination.
  seedShim: async ({ seed }, use) => {
    await use(() =>
      seed({
        sync: {
          destination: {
            kind: "shim",
            auth: { method: "pat", token: SHIM_KEY },
            container: { id: "700", name: "Prototype feedback", group: { id: "900", name: "Test Workspace" } },
          },
        },
      }),
    );
  },

  // The prototype under review, with the overlay mounted. A query string is
  // passed through, for the specs that need one.
  demo: async ({ context, fake }, use) => {
    await use(async (search = "") => {
      const page = context.pages()[0] ?? (await context.newPage());
      await page.goto(fake.demoUrl + search);
      await page.locator("#annot-host .bar").waitFor();
      return page;
    });
  },

  // A message to background.js, sent the way a real extension page sends it.
  // The service worker cannot sendMessage to itself, so an extension page does
  // it. report.html is the quietest one: it makes no Asana calls of its own.
  bg: async ({ context, extensionId }, use) => {
    let page;
    await use(async (message) => {
      if (!page) {
        page = await context.newPage();
        await page.goto(`chrome-extension://${extensionId}/report.html`);
      }
      return page.evaluate((m) => chrome.runtime.sendMessage(m), message);
    });
    await page?.close();
  },
});

/**
 * Presses Send and answers the question it asks. Sending is the one thing that
 * leaves the browser and cannot be taken back, so the panel says what is about
 * to go where before it goes.
 */
export async function sendNow(scope) {
  await scope.locator('[data-act="send"]').click();
  const ask = scope.locator(".foot .discard");
  await expect(ask).toContainText("Prototype review:");
  await ask.locator('[data-act="drop"]').click();
}

/**
 * Opens Settings. The bar has no gear any more — Settings is the panel
 * header's, and the panel is what pressing Feedback brings up. Settings is
 * four tabs over one pane, so everything but Writing help has to be asked for.
 */
export async function openSettings(page, tab) {
  const host = page.locator("#annot-host");
  if (!(await host.locator(".panel").count())) await host.locator('.bar [data-act="feedback"]').click();
  await host.locator('.bar [data-act="settings"]').click();
  await expect(host.locator(".modal h2")).toHaveText("Settings");
  if (tab) await settingsTab(page, tab);
  return host.locator(".modal");
}

/**
 * Picks one of a choice row's options. These were dropdowns and are pictures
 * now — every one of them is a choice between things you can see.
 */
export async function choose(page, id, value) {
  const host = page.locator("#annot-host");
  await host.locator(`.modal #${id} .choice[data-v="${value}"]`).click();
  await expect(host.locator(`.modal #${id} .choice[data-v="${value}"]`)).toHaveAttribute("aria-checked", "true");
}

/** Moves an open Settings to one of its tabs. */
export async function settingsTab(page, tab) {
  const host = page.locator("#annot-host");
  await host.locator(`.modal .tab[data-tab="${tab}"]`).click();
  await expect(host.locator(`.modal .tab[data-tab="${tab}"]`)).toHaveAttribute("aria-selected", "true");
}

/** All calls the fake Asana has seen, in order. */
export const calls = (fake) => fake.state.calls;
/** Just the REST paths, handy for asserting call order. */
export const callPaths = (fake) => fake.state.calls.map((c) => `${c.method} ${c.path.split("?")[0]}`);
