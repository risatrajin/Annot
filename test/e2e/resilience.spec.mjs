// Send has to survive Asana being rate limited, briefly broken, or broken for
// one note only — without ever creating the same subtask twice.

import { test, expect, sendNow, PAT } from "../fixtures.mjs";

const host = (page) => page.locator("#annot-host");

let added = 0;
async function addNote(page, target, title) {
  await page.locator(target).click();
  const card = host(page).locator(".card");
  await expect(card).toBeVisible();
  await card.locator("#t").fill(title);
  await card.locator('[data-act="add"]').click();
  // Wait for the note to actually be in the list, not just for the composer to
  // start hiding itself: the screenshot is still being captured at that point.
  await expect(host(page).locator(".panel .note-row")).toHaveCount(++added);
}

test.beforeEach(() => {
  added = 0;
});

const subtasks = (fake) => [...fake.state.tasks.values()].filter((t) => t.parent);

test("a 429 is waited out and the note still lands once", async ({ demo, seed, fake }) => {
  await seed();
  const page = await demo();
  await addNote(page, '[data-testid="hero-heading"]', "Rate limited on the way in");

  // Asana pushes back on the first subtask attempt, with a Retry-After.
  fake.state.failures.push({ method: "POST", path: "/subtasks", status: 429, times: 1, retryAfter: 1 });

  await sendNow(host(page).locator(".panel"));
  await expect(host(page).locator(".panel .note-row.sent")).toHaveCount(1, { timeout: 20_000 });

  const tries = fake.state.calls.filter((c) => c.method === "POST" && /\/subtasks$/.test(c.path));
  expect(tries).toHaveLength(2); // the 429, then the retry
  // Retry-After: 1 was obeyed rather than the extension's own shorter backoff.
  expect(tries[1].at - tries[0].at).toBeGreaterThanOrEqual(1000);
  expect(subtasks(fake)).toHaveLength(1);
});

test("a 5xx is retried with backoff", async ({ demo, seed, fake }) => {
  await seed();
  const page = await demo();
  await addNote(page, "#hero-copy", "Server had a moment");

  fake.state.failures.push({ method: "POST", path: "/subtasks", status: 503, times: 2 });

  await sendNow(host(page).locator(".panel"));
  await expect(host(page).locator(".panel .note-row.sent")).toHaveCount(1, { timeout: 20_000 });

  const tries = fake.state.calls.filter((c) => c.method === "POST" && /\/subtasks$/.test(c.path));
  expect(tries).toHaveLength(3);
  // No Retry-After here, so the waits are the extension's own and they grow.
  const gaps = [tries[1].at - tries[0].at, tries[2].at - tries[1].at];
  expect(gaps[0]).toBeGreaterThan(0);
  expect(gaps[1]).toBeGreaterThan(gaps[0]);
  expect(subtasks(fake)).toHaveLength(1);
});

test("one failing note does not strand the rest of the batch", async ({ demo, seed, fake }) => {
  await seed();
  const page = await demo();
  await addNote(page, '[data-testid="hero-heading"]', "First note");
  await addNote(page, "#pricing-copy", "Second note");
  await addNote(page, "#deep-copy", "Third note");

  // Enough failures to exhaust the retry budget for exactly one subtask.
  fake.state.failures.push({ method: "POST", path: "/subtasks", status: 500, times: 5 });

  await sendNow(host(page).locator(".panel"));

  const panel = host(page).locator(".panel");
  await expect(panel.locator(".note-row.sent")).toHaveCount(2, { timeout: 25_000 });
  await expect(panel.locator(".pill.failed")).toHaveCount(1);
  await expect(panel.locator("#hint")).toContainText("1 still waiting");
  await expect(panel.locator(".why")).toContainText("server error");

  // Two subtasks in Asana, and the failed one is still pending locally.
  expect(subtasks(fake)).toHaveLength(2);
  await expect(panel.locator('[data-act="send"]')).toHaveText("Send 1 to Asana");
});

test("pressing Send again finishes the batch without duplicating anything", async ({ demo, seed, fake }) => {
  await seed();
  const page = await demo();
  await addNote(page, '[data-testid="hero-heading"]', "First note");
  await addNote(page, "#pricing-copy", "Second note");

  fake.state.failures.push({ method: "POST", path: "/subtasks", status: 500, times: 5 });
  await sendNow(host(page).locator(".panel"));
  await expect(host(page).locator(".panel .pill.failed")).toHaveCount(1, { timeout: 25_000 });
  expect(subtasks(fake)).toHaveLength(1);

  // Second press: only the pending note goes, and no second parent task appears.
  await sendNow(host(page).locator(".panel"));
  await expect(host(page).locator(".panel .note-row.sent")).toHaveCount(2, { timeout: 25_000 });

  expect(subtasks(fake)).toHaveLength(2);
  expect([...fake.state.tasks.values()].filter((t) => !t.parent)).toHaveLength(1);
  const titles = subtasks(fake)
    .map((t) => t.name)
    .sort();
  expect(titles).toEqual(["First note", "Second note"]);
});

test("a subtask created before the tab lost the answer is not created twice", async ({ demo, seed, fake, worker }) => {
  await seed();
  const page = await demo();
  await addNote(page, '[data-testid="hero-heading"]', "Only one of me");
  await sendNow(host(page).locator(".panel"));
  await expect(host(page).locator(".panel .note-row.sent")).toHaveCount(1, { timeout: 20_000 });
  expect(subtasks(fake)).toHaveLength(1);

  // Simulate the batch result never reaching the page: clear the sent marker
  // locally, exactly as if the tab had been closed mid-send.
  await worker.evaluate(async (origin) => {
    const key = "notes:" + origin;
    const { [key]: notes } = await chrome.storage.local.get(key);
    notes.forEach((n) => {
      n.sent = null;
      n.lastError = null;
    });
    await chrome.storage.local.set({ [key]: notes });
  }, fake.url);
  await page.reload();
  await page.locator("#annot-host .bar").waitFor();
  await host(page).locator('.bar [data-act="feedback"]').click();
  await expect(host(page).locator('.panel [data-act="send"]')).toHaveText("Send 1 to Asana");

  await sendNow(host(page).locator(".panel"));
  await expect(host(page).locator(".panel .note-row.sent")).toHaveCount(1, { timeout: 20_000 });

  // Asana still has exactly one subtask: the ref line matched the old one.
  expect(subtasks(fake)).toHaveLength(1);
});

test("a note is marked sent even when its screenshot will not upload", async ({ demo, seed, fake }) => {
  await seed();
  const page = await demo();
  await addNote(page, '[data-testid="hero-heading"]', "Subtask fine, attachment not");

  fake.state.failures.push({ method: "POST", path: "/attachments", status: 500, times: 9 });

  await sendNow(host(page).locator(".panel"));
  await expect(host(page).locator(".panel .note-row.sent")).toHaveCount(1, { timeout: 25_000 });
  await expect(host(page).locator(".panel .why")).toContainText("could not attach screenshot");

  expect(subtasks(fake)).toHaveLength(1);
  expect(fake.state.attachments).toHaveLength(0);
});

test("attachments are paced apart", async ({ demo, seed, fake }) => {
  await seed();
  const page = await demo();
  await addNote(page, '[data-testid="hero-heading"]', "One");
  await addNote(page, "#pricing-copy", "Two");
  await addNote(page, "#deep-copy", "Three");

  await sendNow(host(page).locator(".panel"));
  await expect(host(page).locator(".panel .note-row.sent")).toHaveCount(3, { timeout: 25_000 });

  const uploads = fake.state.calls.filter((c) => c.path.startsWith("/attachments")).map((c) => c.at);
  expect(uploads).toHaveLength(3);
  for (let i = 1; i < uploads.length; i++) expect(uploads[i] - uploads[i - 1]).toBeGreaterThanOrEqual(300);
});

test("a subtask the destination already has is not created a second time", async ({ demo, seed, fake, worker }) => {
  await seed();
  const page = await demo();
  await addNote(page, '[data-testid="hero-heading"]', "Sent by a batch that died halfway");
  const saved = await worker.evaluate(() =>
    chrome.storage.local.get(null).then((a) => a[Object.keys(a).find((k) => k.startsWith("notes:"))] || []),
  );

  // The parent and its subtask already exist in the destination, carrying the
  // marker Send writes. Nothing in storage says the note was sent —
  // which is what a batch that died between creating the item and writing that
  // down looks like — so pressing Send is the resume path.
  // Shaped the way the server shapes them: a parent carries `projects`, and a
  // subtask's `parent` is the gid, not an object.
  const gid = String(Date.now());
  const site = new URL(page.url()).hostname;
  fake.state.tasks.set(gid, {
    gid,
    name: `Prototype review: ${site}`,
    notes: "",
    projects: ["700"],
    completed: false,
    parent: null,
    permalink_url: `https://app.asana.com/0/0/${gid}`,
    tags: [],
  });
  fake.state.tasks.set(`${gid}1`, {
    gid: `${gid}1`,
    name: saved[0].title,
    parent: gid,
    completed: false,
    notes: `Something\n\nAnnot ref: ${saved[0].id}`,
    permalink_url: `https://app.asana.com/0/0/${gid}1`,
    tags: [],
  });
  expect([...fake.state.tasks.values()].filter((t) => t.parent).length).toBe(1);

  await sendNow(host(page).locator(".panel"));
  await expect(host(page).locator(".panel .note-row.sent")).toHaveCount(1, { timeout: 20_000 });

  // Still one. Sending without reading the marker would have made a second.
  expect([...fake.state.tasks.values()].filter((t) => t.parent).length).toBe(1);
});

// Some services quote the credential they refused. writing.js has `hideKey`
// for the AI provider's half of that; this is the other half, and the thing it
// is protecting is a personal access token with the run of the account.
test("a destination that quotes the token back does not get to print it", async ({ demo, seed, fake }) => {
  await seed();
  const page = await demo();
  await addNote(page, '[data-testid="hero-heading"]', "Refused, loudly");

  fake.state.failures.push({
    method: "POST",
    path: "/subtasks",
    status: 403,
    times: 1,
    message: `Token ${PAT} is not authorised for this project`,
  });

  await sendNow(host(page).locator(".panel"));
  const row = host(page).locator(".panel .note-row").first();
  await expect(row).toContainText(/not authorised/i, { timeout: 20_000 });

  // The service's own words, with the credential taken out of them — and not
  // the first twelve characters of it either.
  const shown = await host(page).locator(".panel").innerText();
  expect(shown).not.toContain(PAT);
  expect(shown).not.toContain(PAT.slice(0, 12));
  expect(shown).toContain("…");
});

// The one failure a retry cannot tell from any other: the destination made the
// thing and only the answer was lost. None of these APIs takes an idempotency
// key to settle it, so a create is not repeated on a guess — the send loop asks
// the destination what it has instead.
test("a create whose answer was lost is not made a second time", async ({ demo, seed, fake }) => {
  await seed();
  const page = await demo();
  await addNote(page, '[data-testid="hero-heading"]', "Only one of me, still");

  fake.state.failures.push({ method: "POST", path: "/subtasks", status: 503, times: 1, lost: true });

  await sendNow(host(page).locator(".panel"));
  await expect(host(page).locator(".panel .note-row.sent")).toHaveCount(1, { timeout: 20_000 });

  // One attempt, because a create is not retried blind — and one subtask,
  // because the loop found the one that had landed rather than writing another.
  const tries = fake.state.calls.filter((c) => c.method === "POST" && /\/subtasks$/.test(c.path));
  expect(tries).toHaveLength(1);
  expect(subtasks(fake)).toHaveLength(1);
  expect(subtasks(fake)[0].name).toBe("Only one of me, still");
});

// A 429 is the other half of that rule: the destination is saying it did not
// take the request, so repeating it cannot duplicate anything.
test("a create is still waited out on a 429", async ({ demo, seed, fake }) => {
  await seed();
  const page = await demo();
  await addNote(page, "#hero-copy", "Rate limited, not lost");

  fake.state.failures.push({ method: "POST", path: "/subtasks", status: 429, times: 1, retryAfter: 1 });

  await sendNow(host(page).locator(".panel"));
  await expect(host(page).locator(".panel .note-row.sent")).toHaveCount(1, { timeout: 20_000 });
  expect(fake.state.calls.filter((c) => c.method === "POST" && /\/subtasks$/.test(c.path))).toHaveLength(2);
  expect(subtasks(fake)).toHaveLength(1);
});
