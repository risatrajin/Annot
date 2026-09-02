// Playwright fixtures: one fake Asana per worker, a fresh Chrome profile with the
// extension loaded per test, plus helpers for seeding chrome.storage and for
// opening the popup while a real page stays the active tab.

import { test as base, expect, chromium } from "@playwright/test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createFakeAsana, PAT, OAUTH_CLIENT_ID } from "./fake-asana.mjs";
import { buildExtension } from "./build.mjs";

export { expect, PAT, OAUTH_CLIENT_ID };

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
      const built = await buildExtension({
        apiBase: fake.apiBase,
        oauthAuthorizeUrl: `${fake.url}/-/oauth_authorize`,
        oauthTokenUrl: `${fake.url}/-/oauth_token`,
        oauthRevokeUrl: `${fake.url}/-/oauth_revoke`,
        oauthClientId: OAUTH_CLIENT_ID,
        // Same retry budget as production, on a clock the suite can afford.
        // Retry-After is honored as sent, so the 429 test still waits a real
        // second; only the self-chosen backoff is scaled down.
        backoffMs: 60,
        maxBackoffMs: 240,
      });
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

    const profile = await mkdtemp(join(tmpdir(), "bmq-profile-"));
    const context = await chromium.launchPersistentContext(profile, {
      channel: "chromium", // new headless mode; the old one cannot load extensions
      headless: true,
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

  // Seeds storage as if the reviewer had already connected and picked a project.
  seed: async ({ worker, fake }, use) => {
    await use(async ({ sync = {}, local = {}, replace = false } = {}) => {
      const payload = {
        sync: replace ? sync : {
          auth: { kind: "pat", token: PAT },
          me: { gid: "42", name: "Test Reviewer", email: "reviewer@example.com" },
          workspaces: [{ gid: "900", name: "Test Workspace" }],
          workspace: "900",
          project: "700",
          projectName: "Prototype feedback",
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
