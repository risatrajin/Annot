// Sending — the one thing that leaves the browser — and which build a note
// was written against.

import { test, expect, sendNow, openSettings, sift, siftMenu, callPaths } from "../fixtures.mjs";

const host = (p) => p.locator("#annot-host");

async function write(page, target, title) {
  const rows = host(page).locator(".panel .note-row");
  const before = await rows.count();
  await page.locator(target).click();
  await host(page).locator(".card #t").fill(title);
  await host(page).locator('.card [data-act="add"]').click();
  await expect(rows).toHaveCount(before + 1);
}

const stored = (worker) =>
  worker.evaluate(() =>
    chrome.storage.local.get(null).then((all) => all[Object.keys(all).find((k) => k.startsWith("notes:"))]),
  );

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
  await expect(panel.locator(".note-row.sent")).toHaveCount(0);

  await sendNow(panel);
  await expect(panel.locator(".note-row.sent")).toHaveCount(1, { timeout: 20_000 });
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
  await expect(host(page).locator(".panel .note-row.sent")).toHaveCount(2, { timeout: 25_000 });
});

test("a note remembers which build it was written against", async ({ demo, seed, worker }) => {
  await seed();
  const page = await demo();

  const setVersion = async (v) => {
    await openSettings(page, "reports");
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
  const rows = host(page).locator(".panel .note-row");
  await expect(rows.nth(0).locator(".pill.where")).toHaveText("v1");
  await expect(rows.nth(1).locator(".pill.where")).toHaveCount(0);

  // And the list can be put in build order, which only appears once there is
  // more than one build to put it in.
  expect(await siftMenu(page)).toContain("By version");
  await sift(page, "version");
  await expect(host(page).locator(".panel .grp")).toHaveText(["v11", "v21"]);

  // A build is searchable like anything else the row shows.
  await host(page).locator(".panel #q").fill("v1");
  await expect(host(page).locator(".panel .note-row .t")).toHaveText(["Found in the first build"]);
});

test("Send is of what the list is showing, the way the report is", async ({ demo, seed, fake, worker }) => {
  await seed();
  const page = await demo();
  await write(page, '[data-testid="hero-heading"]', "Headline is too long");
  await write(page, "#pricing-copy", "Middle tier is wrong");
  await write(page, "#deep-copy", "Buried too far down");
  const panel = host(page).locator(".panel");
  const send = panel.locator('[data-act="send"]');

  // Everything showing: the whole of it, and no "these".
  await expect(send).toHaveText("Send 3 to Asana");

  // Narrowed to one. The report has always said how many it means; Send counted
  // the whole list instead, which made the one action that cannot be taken back
  // the only one that ignored the filter.
  await panel.locator("#q").fill("Middle tier");
  await expect(panel.locator(".note-row")).toHaveCount(1);
  await expect(send).toHaveText("Send these 1 to Asana");
  await expect(panel.locator('[data-act="report"]')).toHaveText("Report these 1 (PDF)");

  // Nothing showing is nothing to send.
  await panel.locator("#q").fill("zzzzz");
  await expect(panel.locator(".note-row")).toHaveCount(0);
  await expect(send).toBeDisabled();

  // And the question it asks is about the same one.
  await panel.locator("#q").fill("Middle tier");
  await expect(panel.locator(".note-row")).toHaveCount(1);
  await send.click();
  await expect(panel.locator(".foot .discard")).toContainText("Send 1 note");
  await panel.locator('.foot .discard [data-act="drop"]').click();

  await expect(panel.locator(".note-row.sent")).toHaveCount(1, { timeout: 20_000 });
  // One subtask, for the one that was showing.
  expect(callPaths(fake).filter((p) => /^POST \/tasks\/\d+\/subtasks$/.test(p))).toHaveLength(1);
  const kept = await stored(worker);
  expect(kept.filter((n) => n.sent).map((n) => n.title)).toEqual(["Middle tier is wrong"]);
});
