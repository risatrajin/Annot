// The prototype under review is the attacker.
//
// `input.spec.mjs` is about what a reviewer types, which a reviewer chose to
// type. This is about what the *page* supplies — its title, the words an
// element says, the address it is at — all of which Annot copies into the
// annotation without being asked, and then prints in a tab at the extension's
// own origin. Markup that ran there would run with the extension's
// privileges, and the destination credential is in chrome.storage.
//
// Nothing on the fixture page is exotic. A CMS field, a display name in a
// mock, a product title out of a fixture: any of them can hold a quote and a
// less-than.

import { test as brutal, expect, host, settled } from "./harness.mjs";

const test = brutal;

/** Whatever the page counted, plus whatever the report tab counted. */
const ran = (page) => page.evaluate(() => window.__ran ?? 0);

test("a page cannot get its own markup into the report", async ({ open, worker, context }) => {
  const page = await open("poisoned.html", { query: "?q=%22%3E%3Cimg%20src%3Dx%20onerror%3Dalert(1)%3E" });

  // A note on the heading, which is the payload, on a page whose title is one
  // too, at an address carrying a third.
  await page.locator('[data-testid="p-heading"]').click();
  await host(page).locator(".card #t").fill("The heading is wrong");
  await host(page).locator('.card [data-act="add"]').click();
  await expect(host(page).locator(".card")).toHaveCount(0);
  const [note] = await settled(worker, 1);

  // Annot did copy it: the test is worth nothing if the payload never arrived.
  const carried = `${note.page_title} ${note.anchorText} ${note.page_url} ${note.element}`;
  expect(carried, "the page's markup never reached the annotation").toContain("<img");

  const tab = context.waitForEvent("page");
  await host(page).locator('.panel [data-act="report"]').click();
  const report = await tab;
  await report.waitForLoadState();

  // Nothing of the page's is an element in the report — it is words.
  await expect(report.locator("img[src='x']")).toHaveCount(0);
  await expect(report.locator("script")).toHaveCount(0);
  // The element's own words are printed, and they are the payload: this is the
  // line that would have been the hole.
  const meta = await report.locator(".entry .where").first().innerText();
  expect(meta, "the page's markup was rendered rather than printed").toContain("<img");

  // And the report's own title is the site, not the page's <title>.
  expect(await report.title()).not.toContain("<img");

  await report.close();
  expect(await ran(page), "something the page wrote ran").toBe(0);
});

test("a link the page wrote is one Annot will not follow", async ({ open, worker }) => {
  const page = await open("poisoned.html");

  // The link's href is `javascript:`. A note on it records the element, and
  // nothing Annot draws may offer that address as somewhere to go.
  await page.locator('[data-testid="p-link"]').click({ force: true });
  await host(page).locator(".card #t").fill("This link goes nowhere");
  await host(page).locator('.card [data-act="add"]').click();
  await settled(worker, 1);

  const hrefs = await host(page)
    .locator("a")
    .evaluateAll((all) => all.map((a) => a.getAttribute("href") || ""));
  for (const href of hrefs) expect(href.toLowerCase().startsWith("javascript:"), href).toBe(false);
  expect(await ran(page)).toBe(0);
});

// Chrome says so itself when it refuses the load, on the page's console. That
// line is the proof rather than a fault, and it is the only one allowed here.
const blocked = brutal.extend({
  allowSaid: async ({}, use) => {
    await use([/Denying load of chrome-extension:/, /chrome-extension:\/\/invalid\//]);
  },
});

blocked("a page cannot open the report tab, or read anything of Annot's", async ({ open }) => {
  const page = await open("poisoned.html");

  // report.html is opened by the extension with chrome.tabs.create and is not
  // web-accessible, so a page asking for it by URL gets nothing. It was in
  // `web_accessible_resources` for no reason, which let any site both frame it
  // and prove Annot was installed.
  const reached = await page.evaluate(async () => {
    const url = "chrome-extension://mjgclalbennkjlhhcdnjpgaiodepapag/report.html";
    try {
      const r = await fetch(url);
      return `fetched ${r.status}`;
    } catch {
      return "blocked";
    }
  });
  expect(reached, "the page reached an extension page it should not have").toBe("blocked");

  // The overlay is a closed shadow root in the shipped build; the suite opens
  // it with `annotDebug`, which is storage only the extension can write. What
  // a page can see either way is one empty div.
  const seen = await page.evaluate(() => {
    const el = document.getElementById("annot-host");
    return { children: el.children.length, open: !!el.shadowRoot };
  });
  expect(seen.children, "the overlay hung its markup in the page").toBe(0);
});

test("a page cannot stand Annot down by shouting the claim", async ({ open }) => {
  const page = await open("poisoned.html");

  // The page shares the document, so it can dispatch the event an overlay
  // claims a page with. The token it would need is in extension storage.
  await page.evaluate(() => {
    for (const detail of [undefined, "", "guessed", 1]) {
      document.dispatchEvent(new CustomEvent("annot:claim", { detail }));
    }
  });
  await page.waitForTimeout(400);
  await expect(host(page).locator(".bar")).toBeVisible();
});
