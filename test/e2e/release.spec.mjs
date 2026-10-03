// The walk a first user takes, on a profile that has never seen Annot, with
// every console in the browser being watched. A warning here is a bug: this is
// the run a Chrome Web Store reviewer makes, and the one nobody is standing
// beside to explain away a red line.

import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { test, expect, PAT, sendNow } from "../fixtures.mjs";
import { asana } from "../../extension/destinations/asana.js";
import { gdocs } from "../../extension/destinations/gdocs.js";

const inExtension = (name) => fileURLToPath(new URL(`../../extension/${name}`, import.meta.url));

// These two are read in Node, where there is no `chrome` for `t` to ask — so
// it falls back to the key, and an assertion against a key proves only that
// somebody typed the same key twice. The real messages stand in for it, which
// also makes a key nobody translated fail here rather than pass quietly.
const EN = JSON.parse(await readFile(inExtension("_locales/en/messages.json"), "utf8"));
globalThis.chrome = {
  ...globalThis.chrome,
  i18n: { getMessage: (key, subs = []) => (EN[key]?.message ?? "").replace(/\$(\d)/g, (_, i) => subs[i - 1] ?? "") },
};

const host = (p) => p.locator("#annot-host");

/**
 * Everything any page, worker or extension document says. Chrome's own noise
 * is not Annot's to fix, so the few lines it always prints on a fresh profile
 * are named here rather than lowering the bar to "errors only".
 */
const NOT_OURS = [
  /Unchecked runtime\.lastError/, // a message sent to a tab that has gone
  /favicon\.ico/, // the fake server serves the demo page, and no icon for it
];
const ours = (line) => !NOT_OURS.some((re) => re.test(line));

function watch(context) {
  const said = [];
  const listen = (where, target) => {
    target.on("console", (m) => {
      const type = m.type();
      if (type !== "error" && type !== "warning") return;
      // The message's own text often says only "failed to load"; where it was
      // said is what names the file.
      const line = `${where} ${type}: ${m.text()}${m.location()?.url ? ` [${m.location().url}]` : ""}`;
      if (ours(line)) said.push(line);
    });
    target.on("pageerror", (e) => said.push(`${where} pageerror: ${e.message}`));
    target.on?.("response", (r) => {
      if (r.status() >= 400 && ours(r.url())) said.push(`${where} http ${r.status()} ${r.url()}`);
    });
  };
  context.on("page", (p) => listen(`page(${new URL(p.url() || "about:blank").pathname})`, p));
  for (const p of context.pages()) listen("page", p);
  for (const w of context.serviceWorkers()) listen("worker", w);
  context.on("serviceworker", (w) => listen("worker", w));
  return said;
}

test("a fresh profile walks the whole flow without a word in the console", async ({
  context,
  fake,
  seed,
  worker,
  extensionId,
}) => {
  const said = watch(context);
  // A profile that has never seen Annot: no name, no destination, no site
  // switched on, and no hint or tour step already marked as seen.
  await seed({ replace: true, sync: {}, local: { activeOrigins: [], hints: {} } });

  const page = context.pages()[0] ?? (await context.newPage());
  await page.goto(fake.demoUrl);
  await expect(page.locator("#annot-host")).toHaveCount(0);

  // 1. The toolbar button switches review on, and the first run asks who it is.
  await worker.evaluate(async () => {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    await self.Annot.toggleReview(tab);
  });
  await expect(host(page).locator(".modal #who")).toBeVisible();
  await host(page).locator("#who").fill("Ada Lovelace");
  await host(page).locator('.modal [data-act="start"]').click();
  await expect(host(page).locator(".bar")).toBeVisible();

  // 2. The four-step tour runs, and can be walked out of.
  await expect(host(page).locator(".coach")).toBeVisible();
  await host(page).locator('.coach [data-act="tour-skip"]').click();
  await expect(host(page).locator(".coach")).toHaveCount(0);

  // 3. A note on a real element.
  await page.locator('[data-testid="hero-heading"]').click();
  await host(page).locator(".card #t").fill("Headline is too long\nTwo lines at most, please.");
  await host(page).locator('.card [data-act="labels"]').click();
  await host(page).locator('.card .note-menu [data-l="Copy"]').click();
  await host(page).locator('.card [data-act="labels"]').click();
  await host(page).locator('.card [data-act="add"]').click();
  await expect(host(page).locator(".panel .note-row")).toHaveCount(1);

  // 4. Edit it, and the edit sticks.
  await host(page).locator(".panel .note-row .open").click();
  await host(page).locator('.card [data-act="edit"]').click();
  await host(page).locator(".card #t").fill("Headline is three words too long\nTwo lines at most, please.");
  await host(page).locator('.card [data-act="save"]').click();
  await expect(host(page).locator(".panel .note-row .t")).toHaveText("Headline is three words too long");

  // 5. The report opens in its own tab and renders.
  const reportTab = context.waitForEvent("page");
  await host(page).locator('.panel [data-act="report"]').click();
  const report = await reportTab;
  await report.waitForLoadState();
  await expect(report.locator(".entry h3")).toContainText("Headline is three words too long");
  await expect(report.locator("#printBtn")).toBeVisible(); // "Save as PDF" is window.print()
  await report.close();

  // 6. Connect Asana with a token, through the fake server.
  await host(page).locator('.bar [data-act="settings"]').click();
  await host(page).locator('.modal .tab[data-tab="connection"]').click();
  await host(page).locator('.modal [data-kind="asana"]').click();
  // This build has a client id, so both paths are offered; the token one is
  // behind the link. (What an empty client id says is covered below, at the
  // adapter — no build ships with one set until the app is registered.)
  await expect(host(page).locator('.modal [data-act="oauth"]')).toBeVisible();
  await host(page).locator('.modal [data-act="showPat"]').click();
  await host(page).locator(".modal #cToken").fill(PAT);
  await host(page).locator('.modal [data-act="pat"]').click();

  // The token is checked, and the next step asks which project. Nobody has to
  // be told which account they connected as — the step says so.
  await expect(host(page).locator(".modal #cList .opt")).not.toHaveCount(0);
  await expect(host(page).locator(".modal .lede")).toContainText("Connected as");
  await host(page).locator(".modal #cList .opt").first().click();
  await expect(host(page).locator(".modal #cOut")).toContainText("Prototype feedback");
  await host(page).locator('.modal [data-act="done"]').click();
  // Connecting was opened from Settings, so Done hands back to Settings —
  // which now names the tool and the project rather than offering to connect.
  await expect(host(page).locator(".modal")).toContainText("Asana");
  await host(page).locator('.modal [data-act="close"]').click();
  await expect(host(page).locator(".modal")).toHaveCount(0);

  // 7. Send, which asks first, and the note lands.
  await sendNow(host(page).locator(".panel"));
  await expect(host(page).locator(".panel .note-row.sent")).toHaveCount(1, { timeout: 20_000 });
  // One task for the site and one subtask under it, with the screenshot.
  expect(fake.state.tasks.size).toBeGreaterThan(0);
  expect(fake.state.calls.some((c) => c.path.startsWith("/attachments"))).toBe(true);
  // The credential never went into a URL, only into a header.
  expect(fake.state.calls.every((c) => !c.path.includes(PAT))).toBe(true);

  // 8. Disconnect, and the copy stops naming a tool that has gone.
  await host(page).locator('.bar [data-act="settings"]').click();
  await host(page).locator('.modal .tab[data-tab="connection"]').click();
  await host(page).locator('.modal [data-act="disconnect"]').click();
  // It asks first: a credential is not thrown away on one press.
  await host(page).locator('.modal .discard [data-act="drop"]').click();
  await expect(host(page).locator("#destWhere")).toHaveText("Reports only — nothing is connected yet.");
  await host(page).locator('.modal [data-act="close"]').click();
  await expect(host(page).locator('.panel [data-act="send"]')).toHaveCount(0);
  // The report is the primary again. The status line still carries the link to
  // what was sent a moment ago, which is a record of what happened rather than
  // copy assuming a connection, so it is left alone.
  await expect(host(page).locator(".panel .foot .btn-p")).toContainText("PDF");

  // The extension's own pages, opened the way a reviewer would.
  const options = await context.newPage();
  await options.goto(`chrome-extension://${extensionId}/report.html`);
  await options.waitForLoadState();
  await options.close();

  await page.waitForTimeout(500);
  expect(said).toEqual([]);
});

test("what ships is reports-first: no Connection tab, and no Send", async ({ demo, seed }) => {
  // The four destinations are built and driven end to end by the suite, and
  // two of them cannot be registered from this repo — so a Connection tab in
  // this build is a list where half the rows could only explain themselves.
  // Nothing has to be connected to use Annot, which is the product rule
  // already; this is that rule with the tab taken off until the OAuth apps
  // exist. Every other test turns it back on with `annotDestinations`.
  await seed({ replace: true, sync: { me: { name: "Rajin" } }, local: { annotDestinations: false } });
  const page = await demo();
  await host(page).locator('.bar [data-act="feedback"]').click();
  await host(page).locator('.bar [data-act="settings"]').click();

  // Writing help, Annotations, On a note, Appearance, Remove Data.
  await expect(host(page).locator(".modal .tab")).toHaveCount(5);
  await expect(host(page).locator('.modal .tab[data-tab="connection"]')).toHaveCount(0);
  // The five that are left are the five, in order.
  await expect(host(page).locator(".modal .tab")).toHaveText([
    "Writing help",
    "Annotations",
    "On a note",
    "Appearance",
    "Remove Data",
  ]);
  await host(page).locator('.modal [data-act="close"]').click();

  // And the panel's primary is the report, because nothing names a tool.
  await page.locator('[data-testid="hero-heading"]').click();
  await host(page).locator(".card #t").fill("One");
  await host(page).locator('.card [data-act="add"]').click();
  await expect(host(page).locator(".panel .note-row")).toHaveCount(1);
  await expect(host(page).locator('.panel [data-act="send"]')).toHaveCount(0);
  await expect(host(page).locator(".panel .foot .btn-p")).toContainText("PDF");
});

test("a reviewer who is already connected keeps the tab", async ({ demo, seed }) => {
  // A connection nobody can change or disconnect is worse than one nobody can
  // make, so the tab follows the connection rather than the flag.
  await seed({ local: { annotDestinations: false } });
  const page = await demo();
  await host(page).locator('.bar [data-act="feedback"]').click();
  await host(page).locator('.bar [data-act="settings"]').click();
  await expect(host(page).locator('.modal .tab[data-tab="connection"]')).toHaveCount(1);
  await host(page).locator('.modal .tab[data-tab="connection"]').click();
  await expect(host(page).locator('.modal [data-act="disconnect"]')).toBeVisible();
});

test("with no Google app registered, Connect offers nothing to press", () => {
  // Google has no personal access token, so an unregistered build has no way
  // in at all — and the button was live, taking the reviewer to Google with an
  // empty client id and back with an error nobody could act on.
  const unset = gdocs.authMethods({ oauthClientId: "" });
  expect(unset.map((m) => m.id)).toEqual(["oauth"]);
  expect(unset[0].ready).toBe(false);
  expect(unset[0].note).toBe(EN.authGoogleNoApp.message);
  expect(unset[0].note).toMatch(/no Google app registered/);

  const set = gdocs.authMethods({ oauthClientId: "1234567890" });
  expect(set.map((m) => m.id)).toEqual(["oauth"]);
  expect(set[0].ready).not.toBe(false);
});

test("with no Asana app registered, Connect says so instead of failing", () => {
  // The shipping config has an empty client id until the app is registered,
  // and every build reads it from the same place: CONFIG.destinations.asana.
  const unset = asana.authMethods({ oauthClientId: "" });
  expect(unset.map((m) => m.id)).toEqual(["pat"]);
  expect(unset[0].note).toBe(EN.authAsanaNoOauth.message);

  // With one, the OAuth path is offered and there is nothing to explain.
  const set = asana.authMethods({ oauthClientId: "1234567890" });
  expect(set.map((m) => m.id)).toEqual(["oauth", "pat"]);
  expect(set.find((m) => m.id === "pat").note).toBe("");
});

test("the manifest asks for what the code uses and nothing else", async () => {
  // "Requesting but not using a permission" is one of the store's own reasons
  // for sending an item back, and the justification a reviewer is handed has
  // to match the manifest line for line — `activeTab` and `tabs` were still
  // being explained in the publishing notes long after both were dropped.
  const manifest = JSON.parse(await readFile(inExtension("manifest.json"), "utf8"));
  const source = (
    await Promise.all(
      ["background.js", "content.js", "offscreen.js", "permission.js", "report.js", "writing.js"].map((f) =>
        readFile(inExtension(f), "utf8"),
      ),
    )
  ).join("\n");
  const adapters = (
    await Promise.all(
      ["index.js", "oauth.js", "asana.js", "gdocs.js", "notion.js", "clickup.js"].map((f) =>
        readFile(inExtension(`destinations/${f}`), "utf8"),
      ),
    )
  ).join("\n");

  expect(manifest.permissions).toEqual(["storage", "unlimitedStorage", "scripting", "offscreen"]);
  // Each of them is asked for because something calls it.
  expect(source).toContain("chrome.storage.local.set");
  expect(source).toContain("chrome.scripting.executeScript");
  expect(source).toContain("chrome.offscreen.createDocument");
  // And neither of the two that were dropped has come back: both only ever
  // granted what `<all_urls>` already grants.
  expect(manifest.permissions).not.toContain("activeTab");
  expect(manifest.permissions).not.toContain("tabs");
  expect(manifest.host_permissions).toEqual(["<all_urls>"]);

  // `identity` is the one that has to arrive and leave with OAuth. Nothing in
  // this build reaches `launchWebAuthFlow` — there is no Connection tab and no
  // client id — so asking for it would be asking for a permission that cannot
  // be exercised. The day a client id is filled in, it has to come back.
  const config = JSON.parse(
    (await readFile(inExtension("background.js"), "utf8")).match(
      /--- annot:config:start ---\s*\nconst CONFIG = ([\s\S]*?);\n\/\/ --- annot:config:end ---/,
    )?.[1] ?? "null",
  );
  const anyOAuth = Object.values(config?.destinations ?? {}).some((d) => d.oauthClientId);
  expect(adapters).toContain("chrome.identity.launchWebAuthFlow");
  expect(manifest.permissions.includes("identity")).toBe(anyOAuth);

  // The microphone lives in an offscreen document, and chrome.offscreen landed
  // in 109. Without a floor the store offers Annot to a browser where the mic
  // cannot exist, which is a broken install rather than a missing feature.
  expect(manifest.minimum_chrome_version).toBe("109");

  // Everything a page can reach is reachable by a *dynamic* URL, so probing a
  // fixed path is not how a site proves Annot is installed. report.html was
  // taken off this list for the same reason; the icons and the font stayed on
  // it because the overlay needs them on every page it mounts on.
  for (const entry of manifest.web_accessible_resources) {
    expect(entry.use_dynamic_url, entry.resources.join(", ")).toBe(true);
  }
  expect(manifest.web_accessible_resources.flatMap((e) => e.resources)).not.toContain("report.html");
});

test("the store's own description does not promise what this build cannot do", async () => {
  // The manifest's description *is* the listing's, and it said "send the whole
  // list to your tracker" — in Bengali, "to Asana" outright — while the build
  // has no way to connect one. A reviewer installs it, looks for that, and
  // does not find it.
  for (const lang of ["en", "bn"]) {
    const messages = JSON.parse(await readFile(inExtension(`_locales/${lang}/messages.json`), "utf8"));
    const said = messages.extDescription.message;
    expect(said.length, lang).toBeLessThanOrEqual(132);
    expect(said, lang).not.toMatch(/asana|notion|clickup|google docs|tracker|ট্র্যাকার/i);
  }
});
