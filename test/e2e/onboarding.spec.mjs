// First run: a name, then a practice site that talks to nobody. Connecting a
// tool is its own optional flow on the same page. Hints appear exactly once.

import { test, expect, PAT } from "../fixtures.mjs";

const start = (step, extra = {}) => ({ me: { name: "Test Reviewer" }, onboarding: { flow: "start", step, done: false }, ...extra });
const picking = (kind = "asana") => ({ me: { name: "Test Reviewer" }, destination: { kind, auth: null, container: null }, onboarding: { flow: "connect", step: 1, done: true } });
const connected = (step) => ({
  destination: { kind: "asana", auth: { method: "pat", token: PAT }, container: null },
  me: { id: "42", name: "Test Reviewer", email: "reviewer@example.com", groups: [{ id: "900", name: "Test Workspace" }] },
  onboarding: { flow: "connect", step, done: true },
});

test("installing opens onboarding at the name step", async ({ install, worker }) => {
  expect(install.url).toMatch(/onboarding\.html$/);
  const { onboarding } = await worker.evaluate(() => chrome.storage.sync.get("onboarding"));
  expect(onboarding).toEqual({ flow: "start", step: 1, done: false });
});

test("the name step needs a name, saves it, and moves on to practice", async ({ seed, openOnboarding, worker }) => {
  await seed({ replace: true, sync: { onboarding: { flow: "start", step: 1, done: false } } });

  const page = await openOnboarding();
  await expect(page.locator("#stepName h1")).toHaveText("Who is reviewing?");
  await expect(page.locator("#steps .s")).toHaveText(["1Your name", "2Try it"]);
  // No tool, no token: the first step asks for nothing but a name.
  await expect(page.locator("#stepName")).not.toContainText("token");
  await expect(page.locator("#nameBtn")).toBeDisabled();

  await page.locator("#reviewer").fill("Rajin Rahman");
  await expect(page.locator("#nameBtn")).toBeEnabled();
  await page.locator("#nameBtn").click();

  await expect(page.locator("#stepTry")).toBeVisible();
  const sync = await worker.evaluate(() => chrome.storage.sync.get(null));
  expect(sync.me).toEqual({ name: "Rajin Rahman" });
  expect(sync.onboarding).toEqual({ flow: "start", step: 2, done: false });
});

test("reopening resumes at the saved step, never from the start", async ({ seed, openOnboarding }) => {
  await seed({ replace: true, sync: start(2) });

  const page = await openOnboarding();
  await expect(page.locator("#stepTry")).toBeVisible();
  await expect(page.locator("#stepName")).toBeHidden();
  await expect(page.locator("#steps .s.on")).toHaveText("2Try it");
  await expect(page.locator("#steps .s.past")).toHaveText("1Your name");
});

test("a three-step onboarding from an older build lands in the right place", async ({ seed, openOnboarding }) => {
  // 0.3.0 stored { step: 3, done: false } with no flow: it was at "try it".
  await seed({ replace: true, sync: { me: { name: "Test Reviewer" }, onboarding: { step: 3, done: false } } });
  const page = await openOnboarding();
  await expect(page.locator("#stepTry")).toBeVisible();
});

test("practice: the site sends nothing, previews the report, and finishes onboarding", async ({ seed, openOnboarding, fake, worker }) => {
  await seed({ replace: true, sync: start(2) });

  const page = await openOnboarding();
  const demo = page.frameLocator("#demo");
  const overlay = demo.locator("#bmq-host");
  await expect(overlay.locator(".fab")).toBeVisible();
  fake.state.calls.length = 0;

  // Coach mark 1 is up, and hovering is what dismisses it.
  await expect(overlay.locator(".coach")).toContainText("Hover the page");
  await demo.locator("#hero-heading").hover();
  await expect(overlay.locator(".coach")).toContainText("Click to write a note");

  // Coach mark 2 goes when a note is actually written.
  await demo.locator("#hero-heading").click();
  await overlay.locator(".card #t").fill("Headline is doing too much");
  await overlay.locator('.card [data-act="add"]').click();
  await expect(overlay.locator(".panel .item")).toHaveCount(1);
  await expect(overlay.locator(".coach")).toContainText("Your list lives here");

  // The primary action is the report, and it only previews.
  await page.locator("#demo").scrollIntoViewIfNeeded();
  await expect(overlay.locator('.panel [data-act="send"]')).toHaveText("Preview the report");
  await overlay.locator('.panel [data-act="send"]').click();
  await expect(overlay.locator(".preview h2")).toHaveText("This is what your report holds");
  await expect(overlay.locator(".preview .parent .v")).toHaveText("Prototype review: acme.example");
  await expect(overlay.locator(".preview li .t")).toHaveText("Headline is doing too much");
  await expect(overlay.locator(".coach")).toHaveCount(0);

  // Nothing was asked of any tool at any point.
  expect(fake.state.calls).toHaveLength(0);

  await overlay.locator('.preview [data-act="finish"]').click();
  await expect(page.locator("#finished")).toBeVisible();
  await expect(page.locator("#finishedWhere")).toContainText("report with screenshots");
  await expect(page.locator("#connectLater")).toBeVisible();
  const { onboarding } = await worker.evaluate(() => chrome.storage.sync.get("onboarding"));
  expect(onboarding).toEqual({ flow: "start", step: 2, done: true });

  // Practice notes are their own thing and are cleared when it is over.
  const local = await worker.evaluate(() => chrome.storage.local.get(null));
  expect(local.bmqPracticeNotes).toEqual([]);
  expect(Object.keys(local).some((k) => k.startsWith("notes:"))).toBe(false);

  // "Connect a tool" is the way into the optional flow.
  await page.locator("#connectLater").click();
  await expect(page.locator("#stepConnect")).toBeVisible();
  await expect(page.locator("#steps .s")).toHaveText(["1Connect", "2Project"]);
});

// ---- the optional connect flow --------------------------------------------

test("connect: Asana is pickable, the rest say Coming soon, and there is a way back", async ({ seed, openOnboarding, worker }) => {
  await seed({ replace: true, sync: { me: { name: "Test Reviewer" }, onboarding: { flow: "connect", step: 1, done: true } } });

  const page = await openOnboarding();
  await expect(page.locator("#stepConnect h1")).toHaveText("Where should notes go?");
  await expect(page.locator('.dest[data-kind="asana"]')).toBeEnabled();
  await expect(page.locator('.dest[data-kind="notion"]')).toBeDisabled();
  await expect(page.locator('.dest[data-kind="notion"] .soon')).toHaveText("Coming soon");
  await expect(page.locator("#authBox")).toBeHidden();

  // Choosing one reveals a single primary button, with the token path behind a link.
  await page.locator('.dest[data-kind="asana"]').click();
  await expect(page.locator("#oauthBtn")).toHaveText("Connect with Asana");
  await expect(page.locator("#patBox")).toBeHidden();
  await page.locator("#showPat").click();
  await expect(page.locator("#patBox")).toBeVisible();

  // Backing out returns the saved place to the main flow.
  await page.locator("#skipConnect").click();
  const { onboarding } = await worker.evaluate(() => chrome.storage.sync.get("onboarding"));
  expect(onboarding.flow).toBe("start");
});

test("connect: connecting shows initials, name and the email", async ({ seed, openOnboarding }) => {
  await seed({ replace: true, sync: picking() });

  const page = await openOnboarding();
  await page.locator("#oauthBtn").click();
  await expect(page.locator("#connected")).toBeVisible();
  await expect(page.locator("#av")).toHaveText("TR");
  await expect(page.locator("#name")).toHaveText("Test Reviewer");
  await expect(page.locator("#email")).toHaveText("Connected as reviewer@example.com");
});

test("connect: a closed OAuth window keeps the step and says so", async ({ seed, openOnboarding, fake }) => {
  await seed({ replace: true, sync: picking() });
  fake.state.oauthOutcome = "denied";

  const page = await openOnboarding();
  await page.locator("#oauthBtn").click();

  await expect(page.locator("#cancelled")).toBeVisible();
  await expect(page.locator("#cancelled")).toContainText("No problem, connect whenever you're ready");
  await expect(page.locator("#stepConnect")).toBeVisible();
  await expect(page.locator("#oauthBtn")).toBeEnabled();
  await expect(page.locator("#connected")).toBeHidden();
  await expect(page.locator("#msg1")).toHaveText("");
});

test("connect: an admin-approval workspace explains itself and offers the note", async ({ seed, openOnboarding, fake, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await seed({ replace: true, sync: picking() });
  fake.state.oauthOutcome = "approval";

  const page = await openOnboarding();
  await page.locator("#oauthBtn").click();

  await expect(page.locator("#approval")).toBeVisible();
  await expect(page.locator("#approval")).toContainText("Your admin needs to approve BMQ first");
  await expect(page.locator("#stepConnect")).toBeVisible();

  await page.locator("#copyAdmin").click();
  await expect(page.locator("#copyAdmin")).toHaveText("Copied the note");
  const note = await page.evaluate(() => navigator.clipboard.readText());
  expect(note.split("\n")).toHaveLength(3);
  expect(note).toContain("BMQ");
  expect(note).toContain("Asana");
});

test("project: most recently modified first, searchable, with the outcome sentence", async ({ seed, openOnboarding, worker }) => {
  await seed({ replace: true, sync: connected(2) });

  const page = await openOnboarding();
  await expect(page.locator("#projects .grp")).toHaveText("Test Workspace");
  await expect(page.locator("#projects .opt")).toHaveText(["Prototype feedbacktoday", "Website rebuild3d ago"]);

  await page.locator("#search").fill("rebuild");
  await expect(page.locator("#projects .opt")).toHaveCount(1);
  await page.locator("#search").fill("");

  await expect(page.locator("#finishConnect")).toBeDisabled();
  await page.locator('.opt[data-id="700"]').click();
  await expect(page.locator("#outcome")).toHaveText(
    'Notes will appear as subtasks under “Prototype review: <site>” in Prototype feedback.',
  );
  await expect(page.locator("#finishConnect")).toBeEnabled();

  const { destination } = await worker.evaluate(() => chrome.storage.sync.get("destination"));
  expect(destination.container.id).toBe("700");
});

test("project: no projects explains why and links out", async ({ seed, openOnboarding, fake }) => {
  await seed({ replace: true, sync: connected(2) });
  fake.state.emptyProjects = true;

  const page = await openOnboarding();
  await expect(page.locator("#projects .empty")).toContainText("no projects yet");
  await expect(page.locator("#projects .empty a")).toHaveAttribute("href", "https://app.asana.com/");
  await expect(page.locator("#finishConnect")).toBeDisabled();
});

test("project: Invite your team copies the install link and what to do", async ({ seed, openOnboarding, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await seed({ replace: true, sync: connected(2) });

  const page = await openOnboarding();
  await page.locator('.opt[data-id="700"]').click();
  await page.locator("#invite").click();
  await expect(page.locator("#invite")).toHaveText("Copied for your team");

  const note = await page.evaluate(() => navigator.clipboard.readText());
  expect(note).toContain("https://chrome.google.com/webstore/detail/");
  expect(note).toContain("Prototype feedback");
  expect(note).toContain("report");
});

// ---- first real review -----------------------------------------------------

test("without a tool, the panel leads with the report and offers to connect", async ({ demo, seed }) => {
  await seed({ replace: true, sync: { me: { name: "Test Reviewer" }, onboarding: { flow: "start", step: 2, done: true } } });
  const page = await demo();
  const overlay = page.locator("#bmq-host");

  await page.locator('[data-testid="hero-heading"]').click();
  await overlay.locator(".card #t").fill("First note");
  await overlay.locator('.card [data-act="add"]').click();
  await expect(overlay.locator(".panel .item")).toHaveCount(1);

  await expect(overlay.locator('.panel [data-act="send"]')).toHaveCount(0);
  await expect(overlay.locator('.panel .btn-p[data-act="report"]')).toHaveText("Report with screenshots (PDF)");
  await expect(overlay.locator(".panel #hint")).toContainText("Notes stay in this browser until you make a report.");
  await expect(overlay.locator('.panel [data-act="connect"]')).toHaveText("Send to a tool instead");
  await expect(overlay.locator(".fab #count")).toHaveText("1 note");
  await expect(overlay.locator(".coach")).toContainText("Make the report when the list is done.");
});

test("the first-review hints appear once each, one at a time", async ({ demo, seed, worker }) => {
  await seed();
  const page = await demo();
  const overlay = page.locator("#bmq-host");

  // 1. Review is on.
  await expect(overlay.locator(".coach")).toContainText("Hover anything, click to add a note.");

  // 2. First note: the panel opens itself and the hint replaces the first one.
  await page.locator('[data-testid="hero-heading"]').click();
  await overlay.locator(".card #t").fill("First note");
  await overlay.locator('.card [data-act="add"]').click();
  await expect(overlay.locator(".panel .item")).toHaveCount(1);
  await expect(overlay.locator(".panel")).toBeVisible();
  await expect(overlay.locator(".coach")).toHaveCount(1);
  await expect(overlay.locator(".coach")).toContainText("Keep adding. Send when the list is done.");

  // 3. After the first send: where it landed, and that it will land there again.
  await overlay.locator('.panel [data-act="send"]').click();
  await expect(overlay.locator(".panel .item.sent")).toHaveCount(1, { timeout: 20_000 });
  await expect(overlay.locator(".coach")).toHaveCount(1);
  await expect(overlay.locator(".coach")).toContainText("Everything landed here");
  await expect(overlay.locator(".coach a")).toContainText("Prototype review:");
  await expect(overlay.locator(".coach")).toContainText("Next time it goes to the same task.");

  const { hints } = await worker.evaluate(() => chrome.storage.local.get("hints"));
  expect(Object.keys(hints).sort()).toEqual(["firstNote", "firstSend", "reviewOn"]);

  // A second visit shows none of them again.
  await page.reload();
  await page.locator("#bmq-host .fab").waitFor();
  await page.locator("#pricing-copy").click();
  await overlay.locator(".card #t").fill("Second note");
  await overlay.locator('.card [data-act="add"]').click();
  await expect(overlay.locator(".panel .item")).toHaveCount(2);
  await expect(overlay.locator(".coach")).toHaveCount(0);
});
