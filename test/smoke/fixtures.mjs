// The real-account run. Everything else in this repo runs against fakes, and a
// fake written from the same reading as the adapter agrees with the adapter —
// so the one thing no amount of test writing can settle is whether Asana,
// Google, Notion and ClickUp actually behave the way `destinations/*.js`
// believes. This is the harness that settles it, with the reviewer's own
// credentials, against the real APIs.
//
// It is not part of `npm test`: it needs accounts, it writes into them, and it
// costs real API calls. `npm run smoke`, and `docs/SMOKE.md` says how.

import { test as base } from "@playwright/test";
import { chromium } from "playwright";
import { mkdtemp, rm, readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join, normalize, extname } from "node:path";
import { fileURLToPath } from "node:url";
import { buildExtension } from "../build.mjs";

const DEMO = fileURLToPath(new URL("../demo", import.meta.url));
const TYPES = { ".html": "text/html", ".css": "text/css", ".js": "text/javascript", ".svg": "image/svg+xml" };

/** The prototype under review — this repo's own demo page, and nothing else. */
async function servePrototype() {
  const server = createServer(async (req, res) => {
    const path = new URL(req.url, "http://x").pathname;
    const rel =
      path === "/" || path === "/demo" || path === "/demo/" ? "index.html" : normalize(path.replace(/^\/demo\/?/, ""));
    try {
      const body = await readFile(join(DEMO, rel));
      res.writeHead(200, { "content-type": TYPES[extname(rel)] || "application/octet-stream" });
      res.end(body);
    } catch {
      res.writeHead(404).end("no");
    }
  });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  const port = server.address().port;
  return {
    url: `http://127.0.0.1:${port}`,
    demoUrl: `http://127.0.0.1:${port}/demo/index.html`,
    close: () => new Promise((r) => server.close(r)),
  };
}

export const test = base.extend({
  site: [
    async ({}, use) => {
      const site = await servePrototype();
      await use(site);
      await site.close();
    },
    { scope: "worker" },
  ],

  // The shipped configuration, with nothing pointed anywhere else. The only
  // thing that comes from the environment is the OAuth client id, which is a
  // registration rather than a secret and is empty in the repo.
  build: [
    async ({}, use) => {
      const built = await buildExtension({
        destinations: {
          asana: { oauthClientId: process.env.ASANA_OAUTH_CLIENT_ID || "" },
          gdocs: {
            oauthClientId: process.env.GOOGLE_OAUTH_CLIENT_ID || "",
            oauthClientSecret: process.env.GOOGLE_OAUTH_CLIENT_SECRET || "",
          },
        },
      });
      await use(built.dir);
      await built.cleanup();
    },
    { scope: "worker" },
  ],

  context: async ({ build }, use) => {
    const profile = await mkdtemp(join(tmpdir(), "annot-smoke-"));
    const context = await chromium.launchPersistentContext(profile, {
      ...(process.env.ANNOT_CHROMIUM ? { executablePath: process.env.ANNOT_CHROMIUM } : { channel: "chromium" }),
      // A real sign-in needs a window a person can type in. Only the
      // token paths can run headless, and those pass HEADLESS=1.
      headless: process.env.HEADLESS === "1",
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

  // Who is reviewing, and the shadow root opened so the run can drive it.
  // Nothing about a destination is seeded: connecting is what is being tested.
  ready: async ({ worker, site }, use) => {
    await use(async () => {
      await worker.evaluate(async (origin) => {
        await chrome.storage.sync.clear();
        await chrome.storage.local.clear();
        await chrome.storage.sync.set({ me: { name: "Annot smoke test" } });
        await chrome.storage.local.set({ activeOrigins: [origin], annotDebug: true, hints: { tour: 1 } });
      }, site.url);
    });
  },

  demo: async ({ context, site }, use) => {
    await use(async () => {
      const page = context.pages()[0] ?? (await context.newPage());
      await page.goto(site.demoUrl);
      await page.locator("#annot-host .bar").waitFor();
      return page;
    });
  },
});

export { expect } from "@playwright/test";

/**
 * What this run is allowed to touch. Every destination gets the same
 * recognisable name, so anything it leaves behind is one search away —
 * nothing here deletes, because an adapter that could delete is an adapter
 * that could delete the wrong thing.
 */
export const MARK = `Annot smoke ${new Date().toISOString().slice(0, 16).replace("T", " ")}`;
