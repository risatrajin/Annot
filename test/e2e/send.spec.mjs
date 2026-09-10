// Sending — the one thing that leaves the browser — and which build a note
// was written against.

import { test, expect, sendNow } from "../fixtures.mjs";

const host = (p) => p.locator("#bmq-host");

async function write(page, target, title) {
  const rows = host(page).locator(".panel .item");
  const before = await rows.count();
  await page.locator(target).click();
  await host(page).locator(".card #t").fill(title);
  await host(page).locator('.card [data-act="add"]').click();
  await expect(rows).toHaveCount(before + 1);
}

const stored = (worker) =>
  worker.evaluate(() => chrome.storage.local.get(null).then((all) => all[Object.keys(all).find((k) => k.startsWith("notes:"))]));

test("Send says what it is about to do, and can be called off", async ({ demo, seed, fake }) => {
  await seed();
  const page = await demo();
  await write(page, '[data-testid="hero-heading"]', "Headline is too long");
  const panel = host(page).locator(".panel");

  await panel.locator('[data-act="send"]').click();
  const ask = panel.locator(".foot .discard");
  await expect(ask).toContainText("Send 1 note to “Prototype review: 127.0.0.1”");
  await expect(ask).toContainText("in Prototype feedback on Asana?");

  await ask.locator('[data-act="stay"]').click();
  await expect(ask).toHaveCount(0);
  // Nothing left the browser.
  expect(fake.state.calls.filter((c) => c.method === "POST")).toHaveLength(0);
  await expect(panel.locator(".item.sent")).toHaveCount(0);

  await sendNow(panel);
  await expect(panel.locator(".item.sent")).toHaveCount(1, { timeout: 20_000 });
});

test("a batch that half failed offers to try the rest again", async ({ demo, seed, fake }) => {
  await seed();
  const page = await demo();
  await write(page, '[data-testid="hero-heading"]', "This one lands");
  await write(page, "#pricing-copy", "This one does not");

  // Enough failures to exhaust the retry budget for exactly one subtask.
  fake.state.failures.push({ method: "POST", path: "/subtasks", status: 500, times: 5 });
  await sendNow(host(page).locator(".panel"));
  await expect(host(page).locator(".panel .pill.failed")).toHaveCount(1, { timeout: 25_000 });

  const hint = host(page).locator(".panel #hint");
  await expect(hint).toContainText("1 sent, 1 still waiting");
  // A button, rather than an instruction to press something else.
  await expect(hint.locator('[data-act="retry"]')).toHaveText("Try it again");

  await hint.locator('[data-act="retry"]').click();
  const ask = host(page).locator(".panel .foot .discard");
  await expect(ask).toContainText("Try 1 again");
  await ask.locator('[data-act="drop"]').click();
  await expect(host(page).locator(".panel .item.sent")).toHaveCount(2, { timeout: 25_000 });
});

test("a note remembers which build it was written against", async ({ demo, seed, worker }) => {
  await seed();
  const page = await demo();

  const setVersion = async (v) => {
    await host(page).locator('.bar [data-act="settings"]').click();
    await host(page).locator("#setVersion").fill(v);
    await host(page).locator("#setVersion").blur();
    await host(page).locator('.modal [data-act="close"]').click();
  };

  await setVersion("v1");
  await write(page, '[data-testid="hero-heading"]', "Found in the first build");
  await setVersion("v2");
  await write(page, "#pricing-copy", "Found in the second");

  const saved = await stored(worker);
  expect(saved.map((n) => n.version)).toEqual(["v1", "v2"]);

  // The row says so when a note is not from the build being looked at.
  const rows = host(page).locator(".panel .item");
  await expect(rows.nth(0).locator(".pill.where")).toHaveText("v1");
  await expect(rows.nth(1).locator(".pill.where")).toHaveCount(0);

  // And the list can be put in build order, which only appears once there is
  // more than one build to put it in.
  await expect(host(page).locator('.panel #order option[value="version"]')).toHaveCount(1);
  await host(page).locator(".panel #order").selectOption("version");
  await expect(host(page).locator(".panel .grp")).toHaveText(["v11", "v21"]);

  // A build is searchable like anything else the row shows.
  await host(page).locator(".panel #q").fill("v1");
  await expect(host(page).locator(".panel .item .t")).toHaveText(["Found in the first build"]);
});
