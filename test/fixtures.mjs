// Playwright fixtures: one fake Asana per worker, a fresh Chrome profile with the
// extension loaded per test, plus helpers for seeding chrome.storage and for
// opening the popup while a real page stays the active tab.

import { test as base, expect, chromium } from "@playwright/test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { createFakeAsana, PAT, SHIM_KEY, OAUTH_CLIENT_ID } from "./fake-asana.mjs";
import { buildExtension } from "./build.mjs";

export { expect, PAT, SHIM_KEY, OAUTH_CLIENT_ID };

const SHIM_SOURCE = fileURLToPath(new URL("./shim/shim.js", import.meta.url));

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
            shim: { apiBase: `${fake.url}/shim/v1` },
          },
        },
        // The second adapter exists only in the test build. It is what proves
        // background.js is destination-neutral.
        { adapters: [{ id: "shim", source: SHIM_SOURCE }] },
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

    const profile = await mkdtemp(join(tmpdir(), "bmq-profile-"));
    const context = await chromium.launchPersistentContext(profile, {
      // New headless mode; the old one cannot load extensions. BMQ_CHROMIUM
      // points at a binary on machines without the Playwright-managed one.
      ...(process.env.BMQ_CHROMIUM ? { executablePath: process.env.BMQ_CHROMIUM } : { channel: "chromium" }),
      headless: true,
      args: [`--disable-extensions-except=${build}`, `--load-extension=${build}`],
    });
    // Loading into a fresh profile is an install, so the extension opens
    // onboarding.html by itself. Capture it and close it, so specs start from a
    // known set of tabs; the install fixture below is how a spec observes it.
    let sw = context.serviceWorkers()[0];
    if (!sw) sw = await context.waitForEvent("serviceworker");
    let opened = null;
    for (let i = 0; i < 30 && !opened; i++) {
      opened = context.pages().find((p) => p.url().endsWith("onboarding.html")) || null;
      if (!opened) await new Promise((r) => setTimeout(r, 100));
    }
    context.bmqInstall = { url: opened?.url() || null };
    await opened?.close();

    await use(context);
    await context.close();
    await rm(profile, { recursive: true, force: true });
  },

  /** What the extension did to this profile on install. */
  install: async ({ context }, use) => {
    await use(context.bmqInstall);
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
        sync: replace ? sync : {
          destination: {
            kind: "asana",
            auth: { method: "pat", token: PAT },
            container: { id: "700", name: "Prototype feedback", group: { id: "900", name: "Test Workspace" } },
          },
          me: { id: "42", name: "Test Reviewer", email: "reviewer@example.com", groups: [{ id: "900", name: "Test Workspace" }] },
          // Most specs run as an already-set-up reviewer. onboarding.spec seeds
          // its own value to start part-way through the flow.
          onboarding: { flow: "start", step: 2, done: true },
          ...sync,
        },
        // bmqDebug opens the shadow root so Playwright selectors can reach inside.
        local: { activeOrigins: [fake.url], bmqDebug: true, ...local },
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

  // The prototype under review, with the overlay mounted.
  demo: async ({ context, fake }, use) => {
    await use(async () => {
      const page = context.pages()[0] ?? (await context.newPage());
      await page.goto(fake.demoUrl);
      await page.locator("#bmq-host .fab").waitFor();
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

  // Opens onboarding.html in a background tab, at whatever step storage says.
  openOnboarding: async ({ context, worker, extensionId }, use) => {
    await use(async () => {
      const url = `chrome-extension://${extensionId}/onboarding.html`;
      const [page] = await Promise.all([
        context.waitForEvent("page"),
        worker.evaluate((u) => chrome.tabs.create({ url: u, active: false }), url),
      ]);
      await page.waitForLoadState();
      await page.locator("#steps .s").first().waitFor();
      return page;
    });
  },

  // Opens popup.html in a background tab so the demo page stays the active tab,
  // which is what chrome.tabs.query sees when the real popup is open.
  openPopup: async ({ context, worker, extensionId }, use) => {
    await use(async () => {
      const url = `chrome-extension://${extensionId}/popup.html`;
      const [page] = await Promise.all([
        context.waitForEvent("page"),
        worker.evaluate((u) => chrome.tabs.create({ url: u, active: false }), url),
      ]);
      await page.waitForLoadState();
      return page;
    });
  },
});

/** All calls the fake Asana has seen, in order. */
export const calls = (fake) => fake.state.calls;
/** Just the REST paths, handy for asserting call order. */
export const callPaths = (fake) => fake.state.calls.map((c) => `${c.method} ${c.path.split("?")[0]}`);
