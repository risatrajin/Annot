// The destination adapter contract.
//
// Every adapter is driven through the same six calls, by the same driver, with
// no knowledge of which one it is. Asana is the adapter that ships; "shim"
// exists only in the test build (test/shim/shim.js) and speaks a deliberately
// different protocol — a "Token" auth scheme, its own URL shapes, its own
// nouns. If background.js grew an Asana assumption, the shim run would fail.

import { test, expect, PAT, SHIM_KEY, sendNow } from "../fixtures.mjs";
import { NOTION_SECRET, CLICKUP_TOKEN } from "../fake-tools.mjs";

const host = (p) => p.locator("#annot-host");

/** Adds a note and waits for it to be in the list, not just for the composer
 *  to start hiding: the screenshot is still being captured at that point. */
async function addNote(page, target, title, count, label) {
  await page.locator(target).click();
  const card = host(page).locator(".card");
  await expect(card).toBeVisible();
  await card.locator("#t").fill(title);
  if (label) {
    await card.locator('[data-act="labels"]').click();
    // The row is a checkbox, and a new note starts on the last one's labels:
    // a note already filed this way needs no press, and pressing it would
    // take the label off.
    const row = card.locator(`.note-menu [data-l="${label}"]`);
    if ((await row.getAttribute("aria-checked")) !== "true") await row.click();
  }
  await card.locator('[data-act="add"]').click();
  await expect(host(page).locator(".panel .note-row")).toHaveCount(count);
}

/**
 * Runs the whole interface inside the service worker and reports what came
 * back. Nothing here is destination-specific except the credential.
 */
async function runContract(worker, kind, token, method = "pat") {
  return worker.evaluate(
    async ({ kind, token, method }) => {
      const { ADAPTERS, makeCtx, refOf } = self.Annot;
      const adapter = ADAPTERS[kind];
      const report = { kind, shape: {}, steps: {} };

      for (const fn of [
        "connect",
        "authorize",
        "authMethods",
        "listContainers",
        "findOrCreateParent",
        "listItems",
        "createItem",
        "tag",
        "attach",
      ]) {
        report.shape[fn] = typeof adapter[fn];
      }
      report.shape.id = adapter.id;
      report.shape.name = typeof adapter.name;
      report.shape.words = Object.keys(adapter.words || {}).sort();
      report.methodIds = adapter.authMethods({}).map((m) => m.id);

      // 1. connect
      const bare = makeCtx(adapter);
      const { auth, identity } = await adapter.connect(bare, { method, token });
      report.steps.connect = { hasAuth: !!auth?.token, identity };

      // 2. listContainers
      let ctx = makeCtx(adapter, { auth, identity });
      const containers = await adapter.listContainers(ctx);
      report.steps.listContainers = containers;

      // 3. findOrCreateParent — and again, to prove it does not make a second one
      ctx = makeCtx(adapter, { auth, identity, container: containers[0] });
      const parent = await adapter.findOrCreateParent(ctx, {
        host: "example.test",
        origin: "https://example.test",
        reporter: identity.name,
      });
      const parentAgain = await adapter.findOrCreateParent(ctx, {
        host: "example.test",
        origin: "https://example.test",
        reporter: identity.name,
      });
      report.steps.findOrCreateParent = { parent, sameOnSecondCall: parent.id === parentAgain.id };
      // What the core does before it starts filling the parent: an adapter
      // whose items are rows in one document has to know which document.
      ctx = ctx.with({ parent });

      // 4. createItem, carrying the ref line the core uses to resume
      const body = `Something to fix\n\nAnnot ref: note-1`;
      const item = await adapter.createItem(ctx, { parent, title: "Contract note", body, ref: "note-1" });
      report.steps.createItem = item;

      // 5. listItems — the core must be able to find that ref again
      const items = await adapter.listItems(ctx, parent.id);
      const found = items.find((i) => i.id === item.id);
      report.steps.listItems = { count: items.length, ref: refOf(found?.body), hasUrl: !!found?.url };

      // 6. tag and attach
      await adapter.tag(ctx, { itemId: item.id, label: "Copy" });
      const blob = new Blob([new Uint8Array([0xff, 0xd8, 0xff, 0xdb, 1, 2, 3, 4])], { type: "image/jpeg" });
      await adapter.attach(ctx, { itemId: item.id, blob, filename: "note-1.jpg" });
      report.steps.tagged = true;
      report.steps.attached = true;

      return report;
    },
    { kind, token, method },
  );
}

for (const [kind, token, words, method] of [
  ["asana", PAT, ["container", "item", "parent"], "pat"],
  ["shim", SHIM_KEY, ["container", "item", "parent"], "pat"],
  // Google Docs is the third shape: no personal access token, no tasks, and
  // an item that is a run of paragraphs in one file rather than a record with
  // an id of its own. Notion is that shape again with a different envelope;
  // ClickUp is Asana's shape with a different one.
  ["gdocs", null, ["container", "item", "parent"], "oauth"],
  ["notion", NOTION_SECRET, ["container", "item", "parent"], "pat"],
  ["clickup", CLICKUP_TOKEN, ["container", "item", "parent"], "pat"],
]) {
  test(`${kind} satisfies the destination adapter contract`, async ({ seed, worker, fake }) => {
    await seed({ replace: true, sync: {} });
    const r = await runContract(worker, kind, token, method);

    // The interface is all there.
    for (const fn of [
      "connect",
      "authorize",
      "authMethods",
      "listContainers",
      "findOrCreateParent",
      "listItems",
      "createItem",
      "tag",
      "attach",
    ]) {
      expect(r.shape[fn], `${kind}.${fn}`).toBe("function");
    }
    expect(r.shape.id).toBe(kind);
    expect(r.shape.name).toBe("string");
    expect(r.shape.words).toEqual(words);
    expect(r.methodIds).toContain(method);

    // connect returns a credential and an identity the popup can render.
    expect(r.steps.connect.hasAuth).toBe(true);
    expect(r.steps.connect.identity).toMatchObject({ name: "Test Reviewer" });
    expect(r.steps.connect.identity.groups.length).toBeGreaterThan(0);

    // Containers are { id, name, group }.
    expect(r.steps.listContainers.length).toBeGreaterThan(0);
    for (const c of r.steps.listContainers) {
      expect(c).toMatchObject({ id: expect.any(String), name: expect.any(String) });
      expect(c.group).toMatchObject({ id: expect.any(String) });
    }

    // The parent is found the second time, not created again.
    expect(r.steps.findOrCreateParent.parent).toMatchObject({
      id: expect.any(String),
      name: "Prototype review: example.test",
    });
    expect(r.steps.findOrCreateParent.parent.url).toBeTruthy();
    expect(r.steps.findOrCreateParent.sameOnSecondCall).toBe(true);
    if (kind === "gdocs") expect(fake.state.google.docs.size).toBe(1);
    else if (kind === "notion")
      expect(fake.state.tools.notion.pages.size).toBe(2); // the one it was given, and the review
    else if (kind === "clickup")
      expect([...fake.state.tools.clickup.tasks.values()].filter((t) => !t.parent)).toHaveLength(1);
    else expect([...fake.state.tasks.values()].filter((t) => !t.parent)).toHaveLength(1);

    // The item round-trips, ref line intact, so a batch can resume.
    expect(r.steps.createItem).toMatchObject({ id: expect.any(String) });
    expect(r.steps.createItem.url).toBeTruthy();
    expect(r.steps.listItems).toMatchObject({ count: 1, ref: "note-1", hasUrl: true });

    // Tag and attachment really landed.
    if (kind === "notion") {
      const page = [...fake.state.tools.notion.pages.values()].find((p) => p.title.startsWith("Prototype review"));
      const said = page.children.map((b) => (b.rich || []).map((r) => r.plain_text).join("")).join("\n");
      expect(said).toContain("Contract note");
      expect(said).toContain("Annot ref: note-1");
      // The labels go onto the entry's own trailing line, not a block each.
      expect(said).toContain("#Copy");
      expect(page.children.filter((b) => b.type === "image")).toHaveLength(1);
      const up = [...fake.state.tools.notion.uploads.values()][0];
      expect(up.filename).toBe("note-1.jpg");
      expect(up.bytes).toBe(8);
    } else if (kind === "clickup") {
      const sub = [...fake.state.tools.clickup.tasks.values()].find((t) => t.parent);
      expect(sub.name).toBe("Contract note");
      expect(sub.description).toContain("Annot ref: note-1");
      // The tag did not exist in the space, so it was made and then put on.
      expect(sub.tags).toEqual(["Copy"]);
      expect(fake.state.tools.clickup.attachments).toHaveLength(1);
      expect(fake.state.tools.clickup.attachments[0].filename).toBe("note-1.jpg");
    } else if (kind === "gdocs") {
      const doc = [...fake.state.google.docs.values()][0];
      const text = doc.paras.map((p) => p.text).join("\n");
      expect(text).toContain("#Copy");
      expect(text).toMatch(/Picture: /);
      const file = [...fake.state.google.files.values()].find((f) => f.name === "note-1.jpg");
      expect(file.uploaded).toBe(true);
      expect(file.size).toBe(8);
    } else {
      expect(fake.state.tags.size).toBe(1);
      expect(fake.state.attachments).toHaveLength(1);
      expect(fake.state.attachments[0].filename).toBe("note-1.jpg");
    }
  });
}

test("the core sends a whole batch through a destination it has never heard of", async ({ demo, seedShim, fake }) => {
  await seedShim();
  const page = await demo();

  await addNote(page, '[data-testid="hero-heading"]', "Shim note one", 1, "Bug");
  await addNote(page, "#pricing-copy", "Shim note two", 2, "Bug");

  // The panel names the destination it was told about, not a hard-coded one.
  const panel = host(page).locator(".panel");
  await expect(panel.locator('[data-act="send"]')).toHaveText("Send 2 to Shim");

  await sendNow(panel);
  await expect(panel.locator(".note-row.sent")).toHaveCount(2, { timeout: 20_000 });
  await expect(panel.locator(".pill.sent").first()).toHaveText("In Shim");

  // Only the shim's own protocol was spoken.
  const paths = fake.state.calls.map((c) => `${c.method} ${c.path}`);
  expect(paths.every((p) => !/\/tasks|\/workspaces| \/attachments$/.test(p))).toBe(true);
  expect(paths).toContain("GET /parents");
  expect(paths.filter((p) => /^POST \/parents\/\d+\/items$/.test(p))).toHaveLength(2);
  expect(paths.filter((p) => /^POST \/items\/\d+\/tags$/.test(p))).toHaveLength(2);
  expect(paths.filter((p) => /^POST \/items\/\d+\/attachments$/.test(p))).toHaveLength(2);
  expect(fake.state.attachments).toHaveLength(2);
});

test("retry and resume work the same on a destination that is not Asana", async ({ demo, seedShim, fake }) => {
  await seedShim();
  const page = await demo();

  await addNote(page, '[data-testid="hero-heading"]', "One", 1);
  await addNote(page, "#pricing-copy", "Two", 2);

  // Exhaust the retry budget for exactly one item.
  fake.state.failures.push({ method: "POST", path: "/items", status: 500, times: 5 });

  const panel = host(page).locator(".panel");
  await sendNow(panel);
  // Wait for the batch to finish, not just for the first failure to show.
  await expect(panel.locator(".note-row.sent")).toHaveCount(1, { timeout: 20_000 });
  await expect(panel.locator(".pill.failed")).toHaveCount(1);
  await expect(panel.locator(".why")).toContainText("server error");
  expect([...fake.state.tasks.values()].filter((t) => t.parent)).toHaveLength(1);

  // Press again: the pending one goes, the sent one is not recreated.
  await sendNow(panel);
  await expect(panel.locator(".note-row.sent")).toHaveCount(2, { timeout: 20_000 });
  expect([...fake.state.tasks.values()].filter((t) => t.parent)).toHaveLength(2);
  expect([...fake.state.tasks.values()].filter((t) => !t.parent)).toHaveLength(1);
});

test("a destination added to the catalog is offered on its own", async ({ seed, bg }) => {
  await seed({ replace: true, sync: {} });

  // Nothing about the picker is hard-coded: the test build's extra adapter is
  // listed and ready next to Asana, with the not-yet-built ones marked.
  const s = await bg({ type: "settings" });
  const ready = s.catalog.filter((d) => d.ready).map((d) => d.id);
  expect(ready).toEqual(["asana", "gdocs", "notion", "clickup", "shim"]);
  // Nothing in the list is unpressable: a row a reviewer cannot press is a
  // row that should not be in the list.
  expect(s.catalog.filter((d) => !d.ready)).toEqual([]);

  // Choosing it surfaces that adapter's own way in, not Asana's.
  expect((await bg({ type: "choose", kind: "shim" })).ok).toBe(true);
  const chosen = await bg({ type: "settings" });
  expect(chosen.name).toBe("Shim");
  expect(chosen.authMethods.map((m) => m.id)).toEqual(["pat"]);
  expect(chosen.authMethods[0].field).toBe("Shim key");
});
