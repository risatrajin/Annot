// First run: three steps on one page, a practice site that talks to nobody,
// and hints that appear exactly once.

import { test, expect, PAT } from "../fixtures.mjs";

const at = (kind = "asana") => ({ destination: { kind, auth: null, container: null }, onboarding: { step: 1, done: false } });
const connected = (step) => ({
  destination: { kind: "asana", auth: { method: "pat", token: PAT }, container: null },
  me: { id: "42", name: "Test Reviewer", email: "reviewer@example.com", groups: [{ id: "900", name: "Test Workspace" }] },
  onboarding: { step, done: false },
});

test("installing opens onboarding at step 1", async ({ install, worker }) => {
  expect(install.url).toMatch(/onboarding\.html$/);
  const { onboarding } = await worker.evaluate(() => chrome.storage.sync.get("onboarding"));
  expect(onboarding).toEqual({ step: 1, done: false });
});

test("reopening resumes at the saved step, never from the start", async ({ seed, openOnboarding }) => {
  await seed({ replace: true, sync: connected(2) });

  const page = await openOnboarding();
  await expect(page.locator("#step2")).toBeVisible();
  await expect(page.locator("#step1")).toBeHidden();
  // The progress row says where you are and what is behind you.
  await expect(page.locator("#steps .s.on")).toHaveText("2Project");
  await expect(page.locator("#steps .s.past")).toHaveText("1Connect");
});

test("step 1: Asana is pickable, the rest say Coming soon", async ({ seed, openOnboarding }) => {
  await seed({ replace: true, sync: { onboarding: { step: 1, done: false } } });

  const page = await openOnboarding();
  await expect(page.locator("#step1 h1")).toHaveText("Where do notes go?");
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
});

test("step 1: connecting shows initials, name and the email", async ({ seed, openOnboarding }) => {
  await seed({ replace: true, sync: at() });

  const page = await openOnboarding();
  await page.locator("#oauthBtn").click();
  await expect(page.locator("#connected")).toBeVisible();
  await expect(page.locator("#av")).toHaveText("TR");
  await expect(page.locator("#name")).toHaveText("Test Reviewer");
  await expect(page.locator("#email")).toHaveText("Connected as reviewer@example.com");
});

test("step 1: a closed OAuth window keeps the step and says so", async ({ seed, openOnboarding, fake }) => {
  await seed({ replace: true, sync: at() });
  fake.state.oauthOutcome = "denied";

  const page = await openOnboarding();
  await page.locator("#oauthBtn").click();

  await expect(page.locator("#cancelled")).toBeVisible();
  await expect(page.locator("#cancelled")).toContainText("No problem, connect whenever you're ready");
  // The step is untouched and the button is still there to press again.
  await expect(page.locator("#step1")).toBeVisible();
  await expect(page.locator("#oauthBtn")).toBeEnabled();
  await expect(page.locator("#connected")).toBeHidden();
  await expect(page.locator("#msg1")).toHaveText("");
});

test("step 1: an admin-approval workspace explains itself and offers the note", async ({ seed, openOnboarding, fake, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await seed({ replace: true, sync: at() });
  fake.state.oauthOutcome = "approval";

  const page = await openOnboarding();
  await page.locator("#oauthBtn").click();

  await expect(page.locator("#approval")).toBeVisible();
  await expect(page.locator("#approval")).toContainText("Your admin needs to approve BMQ first");
  await expect(page.locator("#approval")).toContainText("sent the request");
  await expect(page.locator("#step1")).toBeVisible();

  await page.locator("#copyAdmin").click();
  await expect(page.locator("#copyAdmin")).toHaveText("Copied the note");
  const note = await page.evaluate(() => navigator.clipboard.readText());
  expect(note.split("\n")).toHaveLength(3);
  expect(note).toContain("BMQ");
  expect(note).toContain("Asana");
});

test("step 2: projects are most recently modified first, searchable, with the outcome sentence", async ({ seed, openOnboarding, worker }) => {
  await seed({ replace: true, sync: connected(2) });

  const page = await openOnboarding();
  await expect(page.locator("#projects .grp")).toHaveText("Test Workspace");
  // The fake lists "Website rebuild" first; recency puts "Prototype feedback" on top.
  await expect(page.locator("#projects .opt")).toHaveText(["Prototype feedbacktoday", "Website rebuild3d ago"]);

  await page.locator("#search").fill("rebuild");
  await expect(page.locator("#projects .opt")).toHaveCount(1);
  await page.locator("#search").fill("");

  await expect(page.locator("#toStep3")).toBeDisabled();
  await page.locator('.opt[data-id="700"]').click();
  await expect(page.locator("#outcome")).toHaveText(
    'Notes will appear as subtasks under “Prototype review: <site>” in Prototype feedback.',
  );
  await expect(page.locator("#toStep3")).toBeEnabled();

  const { destination } = await worker.evaluate(() => chrome.storage.sync.get("destination"));
  expect(destination.container.id).toBe("700");
});

test("step 2: no projects explains why and links out", async ({ seed, openOnboarding, fake }) => {
  await seed({ replace: true, sync: connected(2) });
  fake.state.emptyProjects = true;

  const page = await openOnboarding();
  await expect(page.locator("#projects .empty")).toContainText("no projects yet");
  await expect(page.locator("#projects .empty a")).toHaveAttribute("href", "https://app.asana.com/");
  await expect(page.locator("#toStep3")).toBeDisabled();
});

test("step 2: Invite your team copies the install link and what to do", async ({ seed, openOnboarding, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await seed({ replace: true, sync: connected(2) });

  const page = await openOnboarding();
  await page.locator('.opt[data-id="700"]').click();
  await page.locator("#invite").click();
  await expect(page.locator("#invite")).toHaveText("Copied for your team");

  const note = await page.evaluate(() => navigator.clipboard.readText());
  expect(note).toContain("https://chrome.google.com/webstore/detail/");
  expect(note).toContain("Prototype feedback");
  expect(note.split("\n").length).toBeGreaterThanOrEqual(3);
});

test("step 3: the practice site sends nothing and finishes onboarding", async ({ seed, openOnboarding, fake, worker }) => {
  await seed({
    replace: true,
    sync: {
      destination: { kind: "asana", auth: { method: "pat", token: PAT }, container: { id: "700", name: "Prototype feedback", group: { id: "900", name: "Test Workspace" } } },
      me: { id: "42", name: "Test Reviewer", email: "reviewer@example.com", groups: [{ id: "900", name: "Test Workspace" }] },
      onboarding: { step: 3, done: false },
    },
  });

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

  // Send previews instead of sending.
  await page.locator("#demo").scrollIntoViewIfNeeded();
  await overlay.locator('.panel [data-act="send"]').click();
  await expect(overlay.locator(".preview h2")).toHaveText("This is what would be created");
  await expect(overlay.locator(".preview .parent .v")).toHaveText("Prototype review: acme.example");
  await expect(overlay.locator(".preview li .t")).toHaveText("Headline is doing too much");
  await expect(overlay.locator(".coach")).toHaveCount(0);

  // Nothing was asked of Asana at any point.
  expect(fake.state.calls).toHaveLength(0);

  await overlay.locator('.preview [data-act="finish"]').click();
  await expect(page.locator("#finished")).toBeVisible();
  const { onboarding } = await worker.evaluate(() => chrome.storage.sync.get("onboarding"));
  expect(onboarding).toEqual({ step: 3, done: true });

  // Practice notes are their own thing and are cleared when it is over.
  const local = await worker.evaluate(() => chrome.storage.local.get(null));
  expect(local.bmqPracticeNotes).toEqual([]);
  expect(Object.keys(local).some((k) => k.startsWith("notes:"))).toBe(false);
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
