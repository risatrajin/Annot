// Google Docs as a destination.
//
// A review lands as one document per prototype, in a Drive folder the reviewer
// picks: a heading per annotation, what was written under it, and a link to
// the picture beside it. Everything here is driven against test/fake-google.mjs,
// which models the document the way the real API does — paragraphs addressed by
// running character index — so the index arithmetic is actually checked.

import { test, expect, choose } from "../fixtures.mjs";

const host = (p) => p.locator("#annot-host");

/** Connects Google Docs through Settings, the way a reviewer does. */
async function connectDocs(page, folder = "Prototype reviews") {
  await host(page).locator('.bar [data-act="feedback"]').click();
  await host(page).locator('.panel [data-act="settings"]').click();
  await host(page).locator('.modal .tab[data-tab="connection"]').click();
  await host(page).locator('.modal [data-kind="gdocs"]').click();
  await host(page).locator('.modal [data-act="oauth"]').click();
  await expect(host(page).locator(".modal #cList .opt").first()).toBeVisible({ timeout: 20_000 });
  await host(page).locator(`.modal #cList .opt`, { hasText: folder }).first().click();
  await host(page).locator('.modal [data-act="done"]').click();
  // Done lands back in Settings; the page is what is being reviewed.
  await host(page).locator('.modal [data-act="close"]').click();
  await expect(host(page).locator(".modal")).toHaveCount(0);
}

async function addNote(page, target, title) {
  const before = await host(page).locator(".panel .note-row").count();
  await page.locator(target).click();
  await host(page).locator(".card #t").fill(title);
  await host(page).locator('.card [data-act="add"]').click();
  await expect(host(page).locator(".panel .note-row")).toHaveCount(before + 1);
}

/** Every paragraph of the one document the fake is holding, as plain lines. */
const docLines = (fake) => {
  const doc = [...fake.state.google.docs.values()][0];
  return doc.paras.map((p) => ({ text: p.text, style: p.style }));
};

test("Google Docs is offered, and connecting it names the folder", async ({ demo, seed, worker }) => {
  await seed({ replace: true, sync: { me: { name: "Rajin" } } });
  const page = await demo();

  await host(page).locator('.bar [data-act="feedback"]').click();
  await host(page).locator('.panel [data-act="settings"]').click();
  await host(page).locator('.modal .tab[data-tab="connection"]').click();
  // Ready, not "coming soon".
  const tile = host(page).locator('.modal [data-kind="gdocs"]');
  await expect(tile).toBeEnabled();
  await expect(tile.locator(".soon")).toHaveCount(0);

  await tile.click();
  // There is no such thing as a Google personal access token, so there is one
  // way in and no link offering a second.
  await expect(host(page).locator('.modal [data-act="oauth"]')).toBeVisible();
  await expect(host(page).locator('.modal [data-act="showPat"]')).toHaveCount(0);

  await host(page).locator('.modal [data-act="oauth"]').click();
  await expect(host(page).locator(".modal #cList .opt").first()).toBeVisible({ timeout: 20_000 });
  await host(page).locator(".modal #cList .opt").first().click();
  await host(page).locator('.modal [data-act="done"]').click();

  await expect(host(page).locator("#destWhere")).toContainText("Google Docs");
  await expect(host(page).locator("#destWhere")).toContainText("Prototype reviews");

  const sync = await worker.evaluate(() => chrome.storage.sync.get(null));
  expect(sync.destination.kind).toBe("gdocs");
  expect(sync.destination.auth.method).toBe("oauth");
  // A refresh token, or the connection dies an hour later without saying so.
  expect(sync.destination.auth.refresh_token).toBeTruthy();
});

test("a review lands in one document, one heading per annotation", async ({ demo, seed, fake }) => {
  await seed({ replace: true, sync: { me: { name: "Rajin" } } });
  const page = await demo();
  await connectDocs(page);

  await addNote(page, '[data-testid="hero-heading"]', "Headline is too long");
  await addNote(page, "#pricing-copy", "Price is hard to find");

  const panel = host(page).locator(".panel");
  await expect(panel.locator('[data-act="send"]')).toHaveText("Send 2 to Google Docs");
  await panel.locator('[data-act="send"]').click();
  await panel.locator('.discard [data-act="drop"]').click();
  await expect(panel.locator(".note-row.sent")).toHaveCount(2, { timeout: 20_000 });

  // One document, named for the prototype and filed in the chosen folder.
  expect(fake.state.google.docs.size).toBe(1);
  const doc = [...fake.state.google.docs.values()][0];
  expect(doc.title).toBe(`Prototype review: ${new URL(page.url()).hostname}`);
  expect(fake.state.google.files.get(doc.documentId).parents).toEqual(["folder-1"]);

  // Two headings, and what was written under each of them.
  const lines = docLines(fake);
  const headings = lines.filter((l) => l.style.startsWith("HEADING_"));
  expect(headings.map((h) => h.text)).toEqual(["Headline is too long", "Price is hard to find"]);
  const text = lines.map((l) => l.text).join("\n");
  expect(text).toContain("Annot ref:");
  // Connecting takes the name from the Google account, as every destination does.
  expect(text).toContain("Reported by: Test Reviewer");
  // The picture is a link into the reviewer's own Drive, never published.
  expect(text).toMatch(/Picture: .*\/file\/g\d+/);
  const uploaded = [...fake.state.google.files.values()].filter((f) => f.uploaded);
  expect(uploaded).toHaveLength(2);
  expect(uploaded.every((f) => f.size > 0)).toBe(true);
  expect(uploaded.every((f) => f.parents.includes("folder-1"))).toBe(true);
});

test("a half-sent batch resumes into the same document rather than writing it twice", async ({
  demo,
  seed,
  fake,
  worker,
}) => {
  await seed({ replace: true, sync: { me: { name: "Rajin" } } });
  const page = await demo();
  await connectDocs(page);

  await addNote(page, '[data-testid="hero-heading"]', "One");
  await addNote(page, "#pricing-copy", "Two");

  const panel = host(page).locator(".panel");
  await panel.locator('[data-act="send"]').click();
  await panel.locator('.discard [data-act="drop"]').click();
  await expect(panel.locator(".note-row.sent")).toHaveCount(2, { timeout: 20_000 });

  const was = docLines(fake).length;

  // Forget that they were sent and send again: the entries are already in the
  // document, so the second run writes nothing.
  await worker.evaluate(async () => {
    const all = await chrome.storage.local.get(null);
    const key = Object.keys(all).find((k) => k.startsWith("notes:"));
    await chrome.storage.local.set({ [key]: all[key].map((n) => ({ ...n, sent: null })) });
  });
  await page.reload();
  await host(page).locator(".bar").waitFor();
  await host(page).locator('.bar [data-act="feedback"]').click();
  const again = host(page).locator(".panel");
  await again.locator('[data-act="send"]').click();
  await again.locator('.discard [data-act="drop"]').click();
  await expect(again.locator(".note-row.sent")).toHaveCount(2, { timeout: 20_000 });

  expect(fake.state.google.docs.size).toBe(1);
  const headings = docLines(fake).filter((l) => l.style.startsWith("HEADING_"));
  expect(headings.map((h) => h.text)).toEqual(["One", "Two"]);
  expect(docLines(fake).length).toBe(was);
});

test("the document's name and the heading level are the reviewer's own", async ({ demo, seed, fake }) => {
  await seed({
    replace: true,
    sync: {
      me: { name: "Rajin" },
      prefs: { destinations: { gdocs: { title: "Review of {site}", heading: "HEADING_1" } } },
    },
  });
  const page = await demo();
  await connectDocs(page);
  await addNote(page, '[data-testid="hero-heading"]', "Headline is too long");

  const panel = host(page).locator(".panel");
  await panel.locator('[data-act="send"]').click();
  await panel.locator('.discard [data-act="drop"]').click();
  await expect(panel.locator(".note-row.sent")).toHaveCount(1, { timeout: 20_000 });

  const doc = [...fake.state.google.docs.values()][0];
  expect(doc.title).toBe(`Review of ${new URL(page.url()).hostname}`);
  expect(docLines(fake).find((l) => l.text === "Headline is too long").style).toBe("HEADING_1");
});

test("the doc's shape is set where the connection is, and only when it is Google's", async ({ demo, seed, worker }) => {
  await seed();
  const page = await demo();

  // Asana is connected here, and a doc title is not a thing Asana has.
  const modal = await (async () => {
    await host(page).locator('.bar [data-act="feedback"]').click();
    await host(page).locator('.panel [data-act="settings"]').click();
    await host(page).locator('.modal .tab[data-tab="connection"]').click();
    return host(page).locator(".modal");
  })();
  await expect(modal.locator("#docTitle")).toHaveCount(0);

  // Disconnect first: Connect on a live destination is a change of project,
  // not a change of tool.
  await modal.locator('[data-act="disconnect"]').click();
  await modal.locator('.discard [data-act="drop"]').click();
  await expect(host(page).locator("#destWhere")).toHaveText("Reports only. Nothing is connected.");
  await host(page).locator('.modal [data-act="close"]').click();
  await connectDocs(page);

  await host(page).locator('.panel [data-act="settings"]').click();
  await host(page).locator('.modal .tab[data-tab="connection"]').click();
  const docs = host(page).locator(".modal");
  await expect(docs.locator("#docTitle")).toHaveValue("Prototype review: {site}");
  await docs.locator("#docTitle").fill("Review of {site} — {date}");
  await docs.locator("#docTitle").blur();
  await choose(page, "docHeading", "HEADING_3");
  await docs.locator('[data-act="close"]').click();

  const prefs = await worker.evaluate(() => chrome.storage.sync.get("prefs"));
  expect(prefs.prefs.destinations.gdocs.title).toBe("Review of {site} — {date}");
  expect(prefs.prefs.destinations.gdocs.heading).toBe("HEADING_3");
});

test("a Drive with more folders than one page still lists the one you want", async ({ demo, seed, fake }) => {
  // Drive answers a hundred at a time and expects to be asked for the rest.
  // An adapter that reads the first page only is not missing a row for its own
  // sake: the folder the reviewer keeps their reviews in is simply not offered,
  // and there is nothing on screen to say why.
  const g = fake.state.google;
  g.pageSize = 2;
  for (let i = 0; i < 5; i++) {
    g.files.set(`older-${i}`, {
      id: `older-${i}`,
      name: `Older folder ${i}`,
      mimeType: "application/vnd.google-apps.folder",
      parents: ["root"],
    });
  }

  await seed({ replace: true, sync: { me: { name: "Rajin" } } });
  const page = await demo();
  await host(page).locator('.bar [data-act="feedback"]').click();
  await host(page).locator('.panel [data-act="settings"]').click();
  await host(page).locator('.modal .tab[data-tab="connection"]').click();
  await host(page).locator('.modal [data-kind="gdocs"]').click();
  await host(page).locator('.modal [data-act="oauth"]').click();

  const rows = host(page).locator(".modal #cList .opt");
  await expect(rows.first()).toBeVisible({ timeout: 20_000 });
  // Six folders, and the seeded one is on the last page.
  await expect(rows).toHaveCount(6);
  await expect(host(page).locator(".modal #cList")).toContainText("Prototype reviews");
});
