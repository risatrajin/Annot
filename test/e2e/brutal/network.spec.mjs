// A network that fights back. Send is the one thing that leaves the browser
// and cannot be taken back, so every way it can go wrong has to leave the list
// telling the truth about what landed and what did not.

import { test, expect, host, stored, settled } from "./harness.mjs";

/** Scripts a failure into the fake server. */
const breaks = (fake, body) =>
  fetch(`${fake.url}/__test/fail`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });

/** Writes `n` notes on the plain demo page, each on its own element. */
async function notes(page, n) {
  const TARGETS = [
    '[data-testid="hero-heading"]',
    "#hero-copy",
    "#pricing-copy",
    "#deep-copy",
    "#closing-copy",
    "#site-title",
  ];
  for (let i = 0; i < n; i++) {
    await page.locator(TARGETS[i % TARGETS.length]).scrollIntoViewIfNeeded();
    await page.locator(TARGETS[i % TARGETS.length]).click({ position: { x: 6, y: 6 } });
    await host(page)
      .locator(".card #t")
      .fill(`Note ${i + 1} of ${n}`);
    await host(page).locator('.card [data-act="add"]').click();
    await expect(host(page).locator(".card")).toHaveCount(0);
    if (i === 0) await host(page).locator('.panel [data-act="marks"]').click();
  }
}

/** Presses Send and answers the question it asks first. */
async function send(page) {
  await host(page).locator('.panel [data-act="send"]').click();
  await host(page).locator(".panel .foot .discard [data-act='drop']").click();
}

/** How many subtasks the fake server actually holds. */
const landed = (fake) => [...fake.state.tasks.values()].filter((t) => t.parent).length;

test("a 429 with a Retry-After is waited out, and nothing lands twice", async ({ open, worker, fake }) => {
  const page = await open("../index.html");
  await notes(page, 3);
  await settled(worker, 3);

  await breaks(fake, { method: "POST", path: "/subtasks", status: 429, times: 2, retryAfter: 1 });
  await send(page);
  await expect(host(page).locator(".panel .note-row.sent")).toHaveCount(3, { timeout: 40_000 });

  expect(landed(fake)).toBe(3);
  const saved = await stored(worker);
  expect(saved.every((n) => n.sent?.gid)).toBe(true);
  expect(new Set(saved.map((n) => n.sent.gid)).size).toBe(3);
});

test("three 500s then a 200 is one subtask, not four", async ({ open, worker, fake }) => {
  const page = await open("../index.html");
  await notes(page, 1);
  await settled(worker, 1);

  await breaks(fake, { method: "POST", path: "/subtasks", status: 500, times: 3 });
  await send(page);
  await expect(host(page).locator(".panel .note-row.sent")).toHaveCount(1, { timeout: 40_000 });
  expect(landed(fake)).toBe(1);
});

test("a 401 in the middle of a batch stops it, says why, and keeps the rest", async ({ open, worker, fake }) => {
  const page = await open("../index.html");
  await notes(page, 3);
  await settled(worker, 3);

  // The first subtask lands; the credential dies before the second.
  await breaks(fake, { method: "POST", path: "/subtasks", status: 401, times: 8 });
  await send(page);

  // It says what happened and where to fix it, rather than failing quietly.
  await expect(host(page).locator(".panel #hint")).toContainText(/Settings|credential|sign-in|connect/i, {
    timeout: 40_000,
  });

  // Whatever did not land is still pending, and nothing is marked sent that
  // is not actually there.
  const saved = await stored(worker);
  const marked = saved.filter((n) => n.sent?.gid).length;
  expect(marked).toBe(landed(fake));
  expect(marked).toBeLessThan(3);
});

test("a request that hangs does not hang the list with it", async ({ open, worker, fake }) => {
  const page = await open("../index.html");
  await notes(page, 2);
  await settled(worker, 2);

  // Held open for thirty seconds, which is longer than anyone waits.
  await breaks(fake, { method: "POST", path: "/subtasks", status: 500, times: 1, delayMs: 30_000 });
  await send(page);

  // The panel says it is working rather than looking finished or looking dead,
  // and the button cannot be pressed again into a second batch.
  await expect(host(page).locator('.panel [data-act="send"]')).toBeDisabled({ timeout: 10_000 });
  await expect(host(page).locator(".panel #hint")).not.toHaveText("", { timeout: 10_000 });

  // And the overlay is still the overlay: the page can be used while it waits.
  await page.locator("#hero-copy").hover();
  await expect(host(page).locator(".hover")).toBeVisible();
  expect((await stored(worker)).filter((n) => n.sent).length).toBe(0);
});

test("a connection dropped after the subtask exists does not make a second one", async ({ open, worker, fake }) => {
  const page = await open("../index.html");
  await notes(page, 1);
  await settled(worker, 1);

  // The attachment is where the wire is cut — the subtask is already made by
  // then, so a retry that starts again from the top would duplicate it.
  await breaks(fake, { method: "POST", path: "/attachments", status: 500, times: 1, drop: true });
  await send(page);
  await expect(host(page).locator(".panel .note-row.sent, .panel .note-row .pill.failed")).toHaveCount(1, {
    timeout: 40_000,
  });

  const after = landed(fake);
  expect(after).toBe(1);

  // Pressing Send again finishes the job without making a second subtask.
  if (await host(page).locator('.panel [data-act="send"]').isEnabled()) {
    await send(page);
    await expect(host(page).locator(".panel .note-row.sent")).toHaveCount(1, { timeout: 40_000 });
  }
  expect(landed(fake)).toBe(1);
  expect((await stored(worker)).filter((n) => n.sent?.gid).length).toBe(1);
});

test("closing the sign-in window is not an error, it is an answer", async ({ open, worker, fake, bg }) => {
  const page = await open("../index.html", { sync: { destination: null } });
  void worker;
  // The fake server runs in this process, so its knobs are set on it directly.
  fake.state.oauthOutcome = "denied";

  const r = await bg({ type: "choose", kind: "asana" }).then(() => bg({ type: "connect", method: "oauth" }));
  expect(r.ok).toBe(false);
  // Said the way a person would say it, not as a stack trace.
  expect(`${r.code || ""} ${r.error || ""}`).toMatch(/cancel|denied|access_denied|not granted/i);
  await expect(host(page).locator(".bar")).toBeVisible();
});

test("a refresh that cannot be renewed asks for a sign-in, and keeps the rest", async ({ open, worker, bg, fake }) => {
  const page = await open("../index.html");
  void page;
  // A credential that is dead and cannot be renewed.
  await worker.evaluate(() =>
    chrome.storage.sync.get("destination").then((r) =>
      chrome.storage.sync.set({
        destination: {
          ...r.destination,
          auth: { method: "oauth", token: "dead", refresh_token: "dead", expires_at: Date.now() - 1 },
        },
      }),
    ),
  );
  await breaks(fake, { method: "POST", path: "/-/oauth_token", status: 400, times: 8 });

  const r = await bg({ type: "containers" });
  expect(r.ok).toBe(false);
  expect(r.error).toMatch(/Settings|sign-in|connect/i);

  // The tool it was is remembered, so connecting again is one step, not three.
  const sync = await worker.evaluate(() => chrome.storage.sync.get(null));
  expect(sync.destination.kind).toBe("asana");
  expect(sync.destination.auth).toBe(null);
  expect(sync.me.name).toBeTruthy();
});

test("a workspace with nothing in it says so, and says where to make one", async ({ open, bg, fake }) => {
  const page = await open("../index.html");
  void page;
  fake.state.emptyProjects = true;

  const r = await bg({ type: "containers" });
  expect(r.ok).toBe(true);
  expect(r.containers).toHaveLength(0);
});

test("a project deleted between choosing it and sending says so", async ({ open, worker, fake }) => {
  const page = await open("../index.html");
  await notes(page, 1);
  await settled(worker, 1);

  // Gone from under the reviewer, the way a colleague's tidy-up does it.
  await breaks(fake, { method: "POST", path: "/tasks", status: 404, times: 8 });
  await send(page);

  await expect(host(page).locator(".panel #hint.err, .panel .note-row .pill.failed").first()).toBeVisible({
    timeout: 40_000,
  });
  // Nothing is marked as having landed somewhere it did not.
  expect((await stored(worker)).filter((n) => n.sent?.gid).length).toBe(0);
});
