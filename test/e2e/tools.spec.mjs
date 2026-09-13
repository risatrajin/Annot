// Notion and ClickUp, driven the way a reviewer drives them: pick it out of
// the list, paste the credential it asks for, choose where notes land, send.
//
// The adapter contract is checked in destinations.spec.mjs; this is the path
// through the overlay — the picker, the token step, the container step, and a
// batch arriving at the other end.

import { test, expect } from "../fixtures.mjs";
import { NOTION_SECRET, CLICKUP_TOKEN } from "../fake-tools.mjs";

const host = (p) => p.locator("#annot-host");

async function connect(page, kind, token, name) {
  await host(page).locator('.bar [data-act="feedback"]').click();
  await host(page).locator('.panel [data-act="settings"]').click();
  await host(page).locator('.modal .tab[data-tab="connection"]').click();
  await host(page).locator('.modal [data-act="connect"]').click();
  await host(page).locator(`.modal [data-kind="${kind}"]`).click();
  // Neither of these has OAuth, so the credential step is the only one.
  await expect(host(page).locator(".modal #cToken")).toBeVisible();
  await host(page).locator(".modal #cToken").fill(token);
  await host(page).locator('.modal [data-act="pat"]').click();
  await expect(host(page).locator(".modal #cList .opt").first()).toBeVisible({ timeout: 20_000 });
  await host(page).locator(".modal #cList .opt").first().click();
  await host(page).locator('.modal [data-act="done"]').click();
  // Done lands back in Settings, which is where the connection is named.
  await expect(host(page).locator("#destWhere")).toContainText(name, { timeout: 20_000 });
  await host(page).locator('.modal [data-act="close"]').click();
  await expect(host(page).locator(".modal")).toHaveCount(0);
}

async function addNote(page, target, title, label) {
  const before = await host(page).locator(".panel .note-row").count();
  await page.locator(target).click();
  const card = host(page).locator(".card");
  await card.locator("#t").fill(title);
  if (label) {
    await card.locator('[data-act="labels"]').click();
    const row = card.locator(`.note-menu [data-l="${label}"]`);
    if ((await row.getAttribute("aria-checked")) !== "true") await row.click();
    await card.locator('[data-act="labels"]').click();
  }
  await card.locator('[data-act="add"]').click();
  await expect(host(page).locator(".panel .note-row")).toHaveCount(before + 1);
}

const sendAll = async (page) => {
  const panel = host(page).locator(".panel");
  await panel.locator('[data-act="send"]').click();
  await panel.locator('.discard [data-act="drop"]').click();
};

test("every destination in the list can be pressed, and wears its own mark", async ({ demo, seed }) => {
  await seed({ replace: true, sync: { me: { name: "Rajin" } } });
  const page = await demo();
  await host(page).locator('.bar [data-act="feedback"]').click();
  await host(page).locator('.panel [data-act="settings"]').click();
  await host(page).locator('.modal .tab[data-tab="connection"]').click();
  await host(page).locator('.modal [data-act="connect"]').click();

  // No "coming soon" and nothing disabled: a row a reviewer cannot press is a
  // row that should not be in the list.
  await expect(host(page).locator(".modal .dest .soon")).toHaveCount(0);
  const rows = host(page).locator(".modal .dest");
  for (let i = 0; i < (await rows.count()); i += 1) await expect(rows.nth(i)).toBeEnabled();
  await expect(host(page).locator('.modal .dest[data-kind="notion"] .go')).toHaveText("Connect");

  // Each of the four wears its own, and none of them wears another's.
  const marks = await host(page)
    .locator(".modal .dest .mark img")
    .evaluateAll((n) => n.map((i) => i.src.split("/").pop()));
  expect(marks.slice(0, 4)).toEqual(["asana.svg", "gdocs.svg", "notion.svg", "clickup.svg"]);

  // And every one of those files is really there.
  const missing = await page.evaluate(
    async (list) =>
      (
        await Promise.all(
          list.map(async (u) => {
            try {
              return (await fetch(u)).ok ? null : u;
            } catch {
              return u;
            }
          }),
        )
      ).filter(Boolean),
    await host(page)
      .locator(".modal .dest .mark img")
      .evaluateAll((n) => n.map((i) => i.src)),
  );
  expect(missing).toEqual([]);
});

test("a review reaches Notion as one page, one heading per annotation", async ({ demo, seed, fake }) => {
  await seed({ replace: true, sync: { me: { name: "Rajin" } } });
  const page = await demo();
  await connect(page, "notion", NOTION_SECRET, "Notion");

  await addNote(page, '[data-testid="hero-heading"]', "Headline is too long", "Copy");
  await addNote(page, "#pricing-copy", "Price is hard to find");

  await expect(host(page).locator('.panel [data-act="send"]')).toHaveText("Send 2 to Notion");
  await sendAll(page);
  await expect(host(page).locator(".panel .note-row.sent")).toHaveCount(2, { timeout: 25_000 });

  const review = [...fake.state.tools.notion.pages.values()].find((p) => p.title.startsWith("Prototype review"));
  expect(review.title).toBe(`Prototype review: ${new URL(page.url()).hostname}`);
  const headings = review.children.filter((b) => b.type === "heading_2");
  expect(headings.map((h) => h.rich.map((r) => r.plain_text).join(""))).toEqual([
    "Headline is too long",
    "Price is hard to find",
  ]);
  const said = review.children.map((b) => (b.rich || []).map((r) => r.plain_text).join("")).join("\n");
  expect(said).toContain("Annot ref:");
  // Connecting takes the name from the account, as every destination does.
  expect(said).toContain("Reported by: Test Reviewer");
  expect(said).toContain("#Copy");
  // The picture goes into the workspace, not onto the open internet.
  expect(review.children.filter((b) => b.type === "image")).toHaveLength(2);
  expect([...fake.state.tools.notion.uploads.values()].every((u) => u.bytes > 1000)).toBe(true);
});

test("a review reaches ClickUp as one task with a subtask each", async ({ demo, seed, fake }) => {
  await seed({ replace: true, sync: { me: { name: "Rajin" } } });
  const page = await demo();
  await connect(page, "clickup", CLICKUP_TOKEN, "ClickUp");

  await addNote(page, '[data-testid="hero-heading"]', "Headline is too long", "Bug");
  await addNote(page, "#pricing-copy", "Price is hard to find");

  await expect(host(page).locator('.panel [data-act="send"]')).toHaveText("Send 2 to ClickUp");
  await sendAll(page);
  await expect(host(page).locator(".panel .note-row.sent")).toHaveCount(2, { timeout: 25_000 });

  const tasks = [...fake.state.tools.clickup.tasks.values()];
  const parent = tasks.find((t) => !t.parent);
  expect(parent.name).toBe(`Prototype review: ${new URL(page.url()).hostname}`);
  const subs = tasks.filter((t) => t.parent === parent.id);
  expect(subs.map((t) => t.name)).toEqual(["Headline is too long", "Price is hard to find"]);
  expect(subs[0].description).toContain("Annot ref:");
  expect(subs[0].tags).toEqual(["Bug"]);
  expect(fake.state.tools.clickup.attachments).toHaveLength(2);

  // And the panel links each one back to where it landed.
  await host(page).locator(".panel .note-row .open").first().click();
  await expect(host(page).locator(".card.detail .out")).toHaveText("In ClickUp ↗");
});

test("a credential either tool refuses is said in words, and nothing is stored", async ({ demo, seed, worker }) => {
  await seed({ replace: true, sync: { me: { name: "Rajin" } } });
  const page = await demo();
  await host(page).locator('.bar [data-act="feedback"]').click();
  await host(page).locator('.panel [data-act="settings"]').click();
  await host(page).locator('.modal .tab[data-tab="connection"]').click();
  await host(page).locator('.modal [data-act="connect"]').click();
  await host(page).locator('.modal [data-kind="notion"]').click();
  await host(page).locator(".modal #cToken").fill("ntn_not-a-real-secret");
  await host(page).locator('.modal [data-act="pat"]').click();

  await expect(host(page).locator(".modal #cNote")).toContainText(/did not accept that/i, {
    timeout: 20_000,
  });
  await expect(host(page).locator(".modal #cNote")).toContainText("Notion");
  const sync = await worker.evaluate(() => chrome.storage.sync.get(null));
  expect(sync.destination?.auth).toBeFalsy();
});
