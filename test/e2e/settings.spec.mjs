// Settings: one modal, four tabs over one pane, everything kept in sync
// storage. Who is reviewing is above the tabs, because it belongs to none of
// them, and so is the line at the end saying whose this is.

import { test, expect, AI_KEY, choose, openSettings, settingsTab } from "../fixtures.mjs";

const open = async (page, tab) => {
  return openSettings(page, tab);
};

// A 2x2 PNG, so the crop has something real to work on.
const PNG =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAAF0lEQVQIW2P8z8Dwn4EIwDiqkL4hRZ0BAF8lB/1x0K6nAAAAAElFTkSuQmCC";

test("a picture round-trips through sync and shows up everywhere", async ({ demo, seed, worker }) => {
  await seed();
  const page = await demo();
  const modal = await open(page);

  // Before: the generated avatar, an inline SVG.
  await expect(modal.locator("#setAv svg")).toBeVisible();

  await modal
    .locator("#setFile")
    .setInputFiles({ name: "me.png", mimeType: "image/png", buffer: Buffer.from(PNG.split(",")[1], "base64") });

  // After: the picture, in Settings, and small enough to sync.
  await expect(page.locator("#annot-host .modal #setAv img")).toBeVisible();
  const { me } = await worker.evaluate(() => chrome.storage.sync.get("me"));
  expect(me.avatar).toMatch(/^data:image\/jpeg;base64,/);
  expect(me.avatar.length).toBeLessThan(6000);
  expect(me.name).toBe("Test Reviewer");

  // It survives a reload, because it is in storage rather than in the page.
  await page.reload();
  await page.locator("#annot-host .bar").waitFor();
  await expect((await open(page)).locator("#setAv img")).toBeVisible();

  // And it comes off again.
  await page.locator('#annot-host .modal [data-act="drop-avatar"]').click();
  await expect(page.locator("#annot-host .modal #setAv svg")).toBeVisible();
  const after = await worker.evaluate(() => chrome.storage.sync.get("me"));
  expect(after.me.avatar).toBeUndefined();
});

test("a new name reaches the panel and a note", async ({ demo, seed }) => {
  await seed();
  const page = await demo();
  const modal = await open(page);

  await modal.locator("#setName").fill("Ada Lovelace");
  await modal.locator("#setName").blur();
  await modal.locator('[data-act="close"]').click();

  await page.locator('[data-testid="hero-heading"]').click();
  await page.locator("#annot-host .card #t").fill("Headline is too long");
  await page.locator('#annot-host .card [data-act="add"]').click();
  await page.locator("#annot-host .marker").first().click();
  await expect(page.locator("#annot-host .card .d-who")).toContainText("Ada Lovelace");
});

test("the API key is stored but never handed to the overlay", async ({ demo, seed, worker, bg }) => {
  await seed();
  const page = await demo();
  const modal = await open(page);

  await modal.locator("#setAiOn").click();
  await expect(modal.locator("#keyBox")).toBeVisible();
  await modal.locator("#setKey").fill(AI_KEY);
  await modal.locator("#setKey").blur();

  // It reached storage...
  const sync = await worker.evaluate(() => chrome.storage.sync.get(null));
  expect(sync.prefs.writing.key).toBe(AI_KEY);

  // ...but settings() reports only that one exists.
  const s = await bg({ type: "settings" });
  expect(s.prefs.writing.hasKey).toBe(true);
  expect(s.prefs.writing.key).toBeUndefined();
  expect(JSON.stringify(s)).not.toContain(AI_KEY);
});

test("Test makes one call with the key, and says when it is wrong", async ({ demo, seed, fake }) => {
  await seed();
  const page = await demo();
  const modal = await open(page);
  await modal.locator("#setAiOn").click();

  await modal.locator("#setKey").fill("sk-ant-wrong");
  await modal.locator('[data-act="test"]').click();
  await expect(modal.locator("#testOut")).toContainText("did not accept that key");

  fake.state.calls.length = 0;
  await modal.locator("#setKey").fill(AI_KEY);
  await modal.locator('[data-act="test"]').click();
  await expect(modal.locator("#testOut")).toHaveText("That key works. Nice.");

  // And the verdict is kept, so the three things this key buys follow what
  // the provider said rather than the field having something in it. Closing
  // Settings and opening it again is where that used to be lost.
  await modal.locator('[data-act="close"]').click();
  await openSettings(page, "writing");
  await expect(page.locator("#annot-host .modal #testOut")).toContainText("working");
  await expect(page.locator("#annot-host .modal .switchrow:has(#buy-tidy)")).not.toHaveClass(/\boff\b/);

  // One call, carrying the key in a header — never in the URL.
  const calls = fake.state.calls.filter((c) => c.ai);
  expect(calls).toHaveLength(1);
  expect(calls[0].key).toBe(AI_KEY);
  expect(calls[0].path).not.toContain(AI_KEY);
});

test("writing help is one switch, and it is off", async ({ demo, seed, worker }) => {
  await seed();
  const page = await demo();
  const modal = await open(page);

  // Off by default, and the key only appears once it is on.
  const sw = modal.locator("#setAiOn");
  await expect(sw).toHaveAttribute("aria-checked", "false");
  await expect(modal.locator("#keyBox")).toBeHidden();

  // Nothing to press while it is off, either.
  await modal.locator('[data-act="close"]').click();
  await page.locator('[data-testid="hero-heading"]').click();
  await expect(page.locator('#annot-host .card [data-act="tidy"]')).toHaveCount(0);
  await page.locator("#annot-host .card #t").fill("One");
  await page.locator('#annot-host .card [data-act="add"]').click();
  await expect(page.locator("#annot-host .panel .note-row")).toHaveCount(1);

  await openSettings(page);
  await page.locator("#annot-host #setAiOn").click();
  await expect(page.locator("#annot-host #setAiOn")).toHaveAttribute("aria-checked", "true");
  await expect(page.locator("#annot-host #keyBox")).toBeVisible();
  expect((await worker.evaluate(() => chrome.storage.sync.get("prefs"))).prefs.writing.mode).toBe("key");

  // And what the key buys arrives with it — locked, because the switch being
  // on is not a key: three switches, each saying why it cannot be thrown yet.
  const buys = page.locator("#annot-host .modal #keyBox .switchrow");
  await expect(buys).toHaveCount(3);
  for (const row of await buys.all()) {
    await expect(row).toHaveClass(/\boff\b/);
    await expect(row.locator(".also")).toContainText(/key/i);
    await expect(row.locator('[role="switch"]')).toBeDisabled();
  }
});

test("a key the provider refused is not a key, and can be taken out", async ({ demo, seed, worker }) => {
  await seed({ sync: { prefs: { writing: { mode: "key", provider: "openai", key: "sk-wrong" } } } });
  const page = await demo();
  await openSettings(page, "writing");
  const modal = page.locator("#annot-host .modal");

  // Stored is not working: it can be mistyped, revoked, or perfectly good and
  // pointed at a model the provider has since retired. Until it has been
  // checked, Annot says only that much.
  await expect(modal.locator("#testOut")).toContainText("not checked yet");

  await modal.locator('[data-act="test"]').click();
  await expect(modal.locator("#testOut")).toContainText("did not accept that key");
  // The three read as ready over a key every press came back refused on.
  for (const id of ["buy-tidy", "buy-summary", "buy-mic"])
    await expect(modal.locator(`.switchrow:has(#${id})`)).toHaveClass(/\boff\b/);
  await expect(page.locator('#annot-host .panel [data-act="summary"]')).toHaveCount(0);

  // And there was no way to take a refused key out but to paste over it.
  await modal.locator('[data-act="drop-key"]').click();
  await expect(modal.locator("#setKey")).toHaveValue("");
  await expect(modal.locator('[data-act="drop-key"]')).toHaveCount(0);
  expect((await worker.evaluate(() => chrome.storage.sync.get("prefs"))).prefs.writing.key).toBe("");
  await expect(modal.locator(".switchrow:has(#buy-tidy) .also")).toContainText(/Add a key/i);
});

test("a key unlocks the three, and each is the reviewer's to switch off", async ({ demo, seed, worker }) => {
  await seed({ sync: { prefs: { writing: { mode: "key", provider: "openai", key: AI_KEY } } } });
  const page = await demo();
  await openSettings(page, "writing");
  const modal = page.locator("#annot-host .modal");

  // One key, three things: all three on the moment there is a key.
  for (const id of ["buy-tidy", "buy-summary", "buy-mic"])
    await expect(modal.locator(`#${id}`)).toHaveAttribute("aria-checked", "true");

  // And each is the reviewer's: a reviewer who types their notes wants Tidy
  // and no mic, which is not the same as having no key at all.
  await modal.locator("#buy-tidy").click();
  await expect(modal.locator("#buy-tidy")).toHaveAttribute("aria-checked", "false");
  expect((await worker.evaluate(() => chrome.storage.sync.get("prefs"))).prefs.writing.use.tidy).toBe(false);

  // Switched off here is gone from where it is used, not greyed out there.
  await modal.locator('[data-act="close"]').click();
  await page.locator('[data-testid="hero-heading"]').click();
  const card = page.locator("#annot-host .card");
  await card.locator("#t").fill("One");
  await card.locator('[data-act="add"]').click();
  await page.locator("#annot-host .panel .note-row .open").click();
  await page.locator('#annot-host .card [data-act="edit"]').click();
  await expect(card.locator('[data-act="tidy"]')).toHaveCount(0);
  // The other two are untouched.
  await expect(page.locator('#annot-host .panel [data-act="summary"]')).toHaveCount(1);
});

test("a key that has just been pasted unlocks what it buys", async ({ demo, seed }) => {
  await seed();
  const page = await demo();
  const modal = await open(page);
  await modal.locator("#setAiOn").click();

  // The rows are built before the key is, so they used to go on saying "Add
  // a key above to use this" over a key that was already stored — and the
  // reviewer had to close Settings and open it again to find that out.
  for (const id of ["buy-tidy", "buy-summary"])
    await expect(modal.locator(`.switchrow:has(#${id})`)).toHaveClass(/\boff\b/);
  await modal.locator("#setKey").fill(AI_KEY);
  await modal.locator("#setKey").dispatchEvent("change");
  for (const id of ["buy-tidy", "buy-summary"])
    await expect(modal.locator(`.switchrow:has(#${id})`)).not.toHaveClass(/\boff\b/);
  // Anthropic takes no audio, so that one stays locked for its own reason.
  await expect(modal.locator(".switchrow:has(#buy-mic)")).toHaveClass(/\boff\b/);
  await expect(modal.locator(".switchrow:has(#buy-mic) .also")).toContainText(/audio/i);

  // And the press that saved the key still has its Test button under it.
  await expect(modal.locator('[data-act="test"]')).toBeVisible();
  await expect(modal.locator("#testOut")).toHaveText("Saved.");
});

test("a reviewer left on the on-device model lands back on off", async ({ demo, seed, bg }) => {
  // 0.3.0 offered Chrome's built-in AI as a third mode; it is gone.
  await seed({ sync: { prefs: { writing: { mode: "builtin" } } } });
  const page = await demo();
  const s = await bg({ type: "settings" });
  expect(s.prefs.writing.mode).toBe("off");

  const modal = await open(page);
  await expect(modal.locator("#setAiOn")).toHaveAttribute("aria-checked", "false");
  await expect(modal.locator("#setAi")).toHaveCount(0);
});

test("Tidy offers a rewrite rather than applying one", async ({ demo, seed, fake }) => {
  await seed({ sync: { prefs: { writing: { mode: "key", provider: "anthropic", key: AI_KEY } } } });
  const page = await demo();

  // Tidy lives where a note is edited: the composer is for writing it down.
  await page.locator('[data-testid="hero-heading"]').click();
  const card = page.locator("#annot-host .card");
  await expect(card.locator('[data-act="tidy"]')).toHaveCount(0);
  await card.locator("#t").fill("the button is to small");
  await card.locator('[data-act="add"]').click();
  await expect(page.locator("#annot-host .panel .note-row")).toHaveCount(1);

  await page.locator("#annot-host .marker").first().click();
  await page.locator('#annot-host .card [data-act="edit"]').click();

  // The editor is the composer with the note in it: one field, so Tidy works
  // on what is written there.
  await expect(card.locator("#t")).toHaveValue("the button is to small");

  // Nothing has been asked of anyone yet.
  expect(fake.state.calls.filter((c) => c.ai)).toHaveLength(0);

  await card.locator('[data-act="tidy"]').click();
  await expect(card.locator(".offer .was")).toHaveText("Tidied: the button is to small");
  // The reviewer's own words are still there until they say otherwise.
  await expect(card.locator("#t")).toHaveValue("the button is to small");

  await card.locator('.offer [data-act="keep"]').click();
  await expect(card.locator(".offer")).toHaveCount(0);
  await expect(card.locator("#t")).toHaveValue("the button is to small");

  await card.locator('[data-act="tidy"]').click();
  await card.locator('.offer [data-act="take"]').click();
  await expect(card.locator("#t")).toHaveValue("Tidied: the button is to small");
});

test("with writing help off there is no Tidy and no summarize", async ({ demo, seed }) => {
  await seed();
  const page = await demo();

  await page.locator('[data-testid="hero-heading"]').click();
  await expect(page.locator('#annot-host .card [data-act="tidy"]')).toHaveCount(0);
  await page.locator("#annot-host .card #t").fill("A note");
  await page.locator('#annot-host .card [data-act="add"]').click();
  await expect(page.locator("#annot-host .panel .note-row")).toHaveCount(1);
});

test("auto-send makes Report send the pending notes too", async ({ demo, seed, fake }) => {
  await seed({ sync: { prefs: { destinations: { autoSend: true } } } });
  const page = await demo();

  await page.locator('[data-testid="hero-heading"]').click();
  await page.locator("#annot-host .card #t").fill("Send me with the report");
  await page.locator('#annot-host .card [data-act="add"]').click();
  await expect(page.locator("#annot-host .panel .note-row")).toHaveCount(1);

  const [report] = await Promise.all([
    page.context().waitForEvent("page"),
    page.locator('#annot-host .panel [data-act="report"]').click(),
  ]);
  await report.waitForLoadState();

  // The report opened and the note went, on one press.
  await expect(page.locator("#annot-host .panel .note-row.sent")).toHaveCount(1, { timeout: 20_000 });
  await expect(page.locator("#annot-host .panel #hint")).toContainText("1 note sent to Asana");
  expect([...fake.state.tasks.values()].filter((t) => t.parent)).toHaveLength(1);
});

test("without auto-send, Report sends nothing", async ({ demo, seed, fake }) => {
  await seed();
  const page = await demo();

  await page.locator('[data-testid="hero-heading"]').click();
  await page.locator("#annot-host .card #t").fill("Report only");
  await page.locator('#annot-host .card [data-act="add"]').click();
  await expect(page.locator("#annot-host .panel .note-row")).toHaveCount(1);

  const [report] = await Promise.all([
    page.context().waitForEvent("page"),
    page.locator('#annot-host .panel [data-act="report"]').click(),
  ]);
  await report.waitForLoadState();
  await page.waitForTimeout(500);

  expect([...fake.state.tasks.values()]).toHaveLength(0);
  await expect(page.locator("#annot-host .panel .note-row.sent")).toHaveCount(0);
});

test("report preferences change the report", async ({ demo, seed }) => {
  await seed();
  const page = await demo();
  const modal = await open(page, "annotations");

  // A label of your own, offered on the next note.
  await modal.locator("#newLabel").fill("Perf");
  await modal.locator('[data-act="add-label"]').click();
  await expect(modal.locator("#setLabels .lrow")).toHaveCount(6);

  // What an annotation carries is the same list wherever it is read, so it is
  // its own tab rather than the middle of this one.
  await settingsTab(page, "carries");
  await modal.locator("#field-screenshot").click();
  await modal.locator("#field-author").click();
  await settingsTab(page, "look");
  await choose(page, "setPage", "Letter");
  await modal.locator('[data-act="close"]').click();

  await page.locator('[data-testid="hero-heading"]').click();
  await page.locator('#annot-host .card [data-act="labels"]').click();
  await expect(page.locator('#annot-host .note-menu [data-l="Perf"]')).toBeVisible();
  await page.locator('#annot-host .card [data-act="labels"]').click();
  await page.locator("#annot-host .card #t").fill("A note");
  await page.locator('#annot-host .card [data-act="add"]').click();
  await expect(page.locator("#annot-host .panel .note-row")).toHaveCount(1);

  const [report] = await Promise.all([
    page.context().waitForEvent("page"),
    page.locator('#annot-host .panel [data-act="report"]').click(),
  ]);
  await report.waitForLoadState();
  await expect(report.locator(".entry img")).toHaveCount(0);
  await expect(report.locator(".cover .facts")).not.toContainText("exported by");
  expect(await report.evaluate(() => document.head.innerHTML)).toContain("size:Letter");
});

test("the bar's gear is the icon, not a filled square", async ({ demo, seed }) => {
  await seed();
  const page = await demo();

  // Icons are masks over a solid fill. Without the mask the button renders as
  // an 18px block of ink, which is what it was.
  const mask = await page.evaluate(() => {
    const g = document.getElementById("annot-host").shadowRoot.querySelector('.bar [data-act="settings"] .glyph');
    const s = getComputedStyle(g);
    return { image: s.maskImage || s.webkitMaskImage, size: s.maskSize || s.webkitMaskSize };
  });
  expect(mask.image).toContain("chrome-extension://");
  expect(mask.image).toContain("setting.svg");
  expect(mask.size).toBe("contain");
});

test("Settings is reachable from Browse, not from Annotate only", async ({ demo, seed }) => {
  await seed();
  const page = await demo();

  // Browse is the page on its own: it takes the panel away, and the panel's
  // header is where the gear used to be — so the name, the picture and every
  // preference were behind a mode change. The bar is on the page in both.
  const host = page.locator("#annot-host");
  await host.locator('.bar [data-act="browse"]').click();
  await expect(host.locator(".panel")).toHaveCount(0);
  await host.locator('.bar [data-act="settings"]').click();
  await expect(host.locator(".modal h2")).toHaveText("Settings");
});

test("every on/off in Settings is the same switch", async ({ demo, seed, worker }) => {
  await seed();
  const page = await demo();
  const modal = await open(page);

  // No native checkboxes left in here: one shape for on and off, on every tab.
  await expect(modal.locator('input[type="checkbox"]')).toHaveCount(0);
  // Writing help, and the three things its key buys.
  await expect(modal.locator('[role="switch"]')).toHaveCount(4);

  await settingsTab(page, "connection");
  await expect(modal.locator('input[type="checkbox"]')).toHaveCount(0);
  await modal.locator("#setAuto").click();
  await expect(modal.locator("#setAuto")).toHaveAttribute("aria-checked", "true");

  await settingsTab(page, "carries");
  await expect(modal.locator('input[type="checkbox"]')).toHaveCount(0);
  await expect(modal.locator('[role="switch"]')).toHaveCount(8);
  await modal.locator("#field-screenshot").click();
  await expect(modal.locator("#field-screenshot")).toHaveAttribute("aria-checked", "false");

  const prefs = (await worker.evaluate(() => chrome.storage.sync.get("prefs"))).prefs;
  expect(prefs.destinations.autoSend).toBe(true);
  expect(prefs.fields.screenshot).toBe(false);
});

test("nothing is offered to send to until something is connected", async ({ context, fake, seed }) => {
  await seed({ replace: true, sync: { me: { name: "Rajin" } } });
  const page = context.pages()[0] ?? (await context.newPage());
  await page.goto(fake.demoUrl);
  await page.locator("#annot-host .bar").waitFor();

  await openSettings(page, "connection");
  await expect(page.locator("#annot-host #destWhere")).toHaveText("Reports only — nothing is connected yet.");
  // No switch for sending automatically when there is nowhere to send.
  await expect(page.locator("#annot-host #setAuto")).toHaveCount(0);
});

test("disconnecting stops the copy naming the tool that has gone", async ({ demo, seed }) => {
  await seed();
  const page = await demo();
  const modal = await open(page, "connection");
  await expect(modal.locator("#setAuto")).toHaveCount(1);
  await expect(modal.locator(".switchrow b").first()).toHaveText("Send to Asana automatically");

  await modal.locator('[data-act="disconnect"]').click();
  await modal.locator('.discard [data-act="drop"]').click();
  await expect(page.locator("#annot-host #destWhere")).toHaveText("Reports only — nothing is connected yet.");

  // Annot works with more than one tool: with none connected, none is named.
  // Asana is still in the list of destinations, as something that *could* be
  // connected — what must not survive is copy that assumes it is.
  await expect(page.locator("#annot-host #setAuto")).toHaveCount(0);
  const said = await page.locator("#annot-host .modal").evaluate((n) => {
    const copy = n.cloneNode(true);
    copy.querySelector(".dests")?.remove();
    return copy.textContent;
  });
  expect(said).not.toContain("Asana");

  // The panel is the same story: a report, and no mention of a tool.
  await page.locator('#annot-host .modal [data-act="close"]').click();
  await page.locator('#annot-host .bar [data-act="feedback"]').click();
  const foot = page.locator("#annot-host .panel .foot");
  await expect(foot).toBeVisible();
  await expect(foot).not.toContainText("Asana");
  await expect(foot.locator(".btn-p")).toHaveText("Make the PDF");
});

test("one line at the end says whose this is, and links out to them", async ({ demo, seed }) => {
  await seed();
  const page = await demo();
  const modal = await open(page);

  const about = modal.locator(".about");
  await expect(about).toHaveCount(1);
  await expect(about).toContainText("— by Rajin");
  // The build, so a bug report can say which one.
  await expect(about).toContainText(/Annot \d+\.\d+\.\d+/);
  // And the offer to say so, at the other end of the same line. It was a
  // sentence until there was a form to send anyone to; it is the link to that
  // form now, and short enough to sit beside the build.
  const tell = about.locator(".tell a");
  await expect(tell).toHaveText("Feedback or Report");
  await expect(tell).toHaveAttribute("href", "https://share.deftform.com/Qh67F5");
  await expect(tell).toHaveAttribute("target", "_blank");
  await expect(tell).toHaveAttribute("rel", "noopener noreferrer");

  // The name is the link: "About Me" beside it was a second thing to press
  // for the one place it goes.
  const link = about.locator(".by a");
  await expect(link).toHaveText("Rajin");
  await expect(link).toHaveAttribute("href", "https://risatrajin.com");
  // It opens away from the prototype, and carries nothing with it.
  await expect(link).toHaveAttribute("target", "_blank");
  await expect(link).toHaveAttribute("rel", "noopener noreferrer");

  // Last thing in the modal: everything above it is a setting, and this is not.
  const last = await modal.evaluate((m) => m.querySelector(".box").lastElementChild.className);
  expect(last).toContain("about");
});

test("Settings is tabs over one pane, and who is reviewing sits above them", async ({ demo, seed }) => {
  await seed();
  const page = await demo();
  const modal = await open(page);

  await expect(modal.locator(".tab")).toHaveText([
    "Writing help",
    "Annotations",
    "On a note",
    "Appearance",
    "Connection",
    "Remove Data",
  ]);
  await expect(modal.locator('.tab[aria-selected="true"]')).toHaveText("Writing help");

  // Who is reviewing belongs to no tab, so it is above them and stays put.
  // Both rects in one reading: the card grows as it arrives, and two readings
  // taken either side of a frame are two different cards.
  const above = () =>
    page.evaluate(() => {
      const r = document.getElementById("annot-host").shadowRoot;
      const who = r.querySelector(".modal .who").getBoundingClientRect();
      const tabs = r.querySelector(".modal .tabs").getBoundingClientRect();
      return who.bottom <= tabs.top + 1;
    });
  expect(await above()).toBe(true);

  // One pane at a time: what another tab holds has not been built.
  await expect(modal.locator("#setAiOn")).toHaveCount(1);
  await expect(modal.locator("#setCrop")).toHaveCount(0);
  await settingsTab(page, "look");
  await expect(modal.locator("#setAiOn")).toHaveCount(0);
  await expect(modal.locator("#setCrop")).toHaveCount(1);
  expect(await above()).toBe(true);
  await expect(modal.locator("#setName")).toHaveValue("Test Reviewer");
  // And the line at the end belongs to none of them either.
  await expect(modal.locator(".about")).toHaveCount(1);

  // A tablist is walked with the arrows.
  await modal.locator('.tab[data-tab="look"]').focus();
  await page.keyboard.press("ArrowRight");
  await expect(modal.locator('.tab[aria-selected="true"]')).toHaveText("Connection");
  // Connection → Appearance → On a note → Annotations → Writing help.
  for (let i = 0; i < 4; i++) await page.keyboard.press("ArrowLeft");
  await expect(modal.locator('.tab[aria-selected="true"]')).toHaveText("Writing help");
  await expect(modal.locator("#setAiOn")).toHaveCount(1);
});

test("the tab that was open is the tab that comes back", async ({ demo, seed }) => {
  await seed();
  const page = await demo();
  const modal = await open(page, "look");

  // Changing the picture rebuilds the card, and it must not lose its place.
  await modal
    .locator("#setFile")
    .setInputFiles({ name: "me.png", mimeType: "image/png", buffer: Buffer.from(PNG.split(",")[1], "base64") });
  await expect(page.locator("#annot-host .modal #setAv img")).toBeVisible();
  await expect(page.locator('#annot-host .modal .tab[aria-selected="true"]')).toHaveText("Appearance");
  await expect(page.locator("#annot-host .modal #setCrop")).toHaveCount(1);

  // And it is still where it was the next time Settings is opened.
  await page.locator('#annot-host .modal [data-act="close"]').click();
  const again = await open(page);
  await expect(again.locator('.tab[aria-selected="true"]')).toHaveText("Appearance");
});

test("the camera sits on the picture it changes", async ({ demo, seed }) => {
  await seed();
  const page = await demo();
  const modal = await open(page);

  // Pressing it is pressing the picture: a button beside it was a second place
  // to look for one thing.
  const face = await modal.locator(".who .face").boundingBox();
  const shoot = await modal.locator('.who [data-act="pick"]').boundingBox();
  expect(shoot.x).toBeGreaterThan(face.x + face.width / 2);
  expect(shoot.y).toBeGreaterThan(face.y + face.height / 2);
  expect(shoot.x).toBeLessThan(face.x + face.width);

  // And it is the icon, masked, not a filled square.
  const mask = await page.evaluate(() => {
    const g = document.getElementById("annot-host").shadowRoot.querySelector('.who [data-act="pick"] .glyph');
    return getComputedStyle(g).maskImage || getComputedStyle(g).webkitMaskImage;
  });
  expect(mask).toContain("camera-ai.svg");

  // It opens the same file picker the first run does.
  await expect(modal.locator("#setFile")).toHaveCount(1);
});

// The switch, from the file's own frames (149-57): a 74×44 track carrying a
// 46×36 knob inset 4. What makes it this switch and not any other is that the
// knob is a *stadium* rather than a disc, and that it is white on both sides —
// off used to be a white track with an ink border and an ink knob, which is a
// different control wearing the same name.
test("the switch is the designed one: a stadium knob, white either way", async ({ demo, seed }) => {
  await seed();
  const page = await demo();
  const modal = await open(page, "carries");
  const sw = modal.locator("#field-screenshot");
  await expect(sw).toHaveAttribute("aria-checked", "true");

  const read = () =>
    page.evaluate(() => {
      const n = document.getElementById("annot-host").shadowRoot.querySelector("#field-screenshot");
      const k = n.querySelector(".knob");
      const t = n.getBoundingClientRect();
      const kb = k.getBoundingClientRect();
      return {
        tw: t.width,
        th: t.height,
        kw: kb.width,
        kh: kb.height,
        top: +(kb.top - t.top).toFixed(1),
        left: +(kb.left - t.left).toFixed(1),
        right: +(t.right - kb.right).toFixed(1),
        track: getComputedStyle(n).backgroundColor,
        knob: getComputedStyle(k).backgroundColor,
      };
    });

  const on = await read();
  // The file's proportions, whatever the row sizes it to.
  expect(on.kw / on.tw).toBeCloseTo(46 / 74, 2);
  expect(on.kh / on.th).toBeCloseTo(36 / 44, 1);
  // A stadium: wider than it is tall. A disc here is somebody else's switch.
  expect(on.kw).toBeGreaterThan(on.kh + 4);
  // Thrown: ink track, white knob, and the knob is at the right-hand end.
  expect(on.track).toBe("rgb(41, 37, 36)");
  expect(on.knob).toBe("rgb(255, 255, 255)");
  expect(on.right).toBeLessThan(on.left);
  expect(on.right).toBeCloseTo(on.th * (4 / 44), 0);

  await sw.click();
  await expect(sw).toHaveAttribute("aria-checked", "false");
  await expect.poll(async () => (await read()).track).toBe("rgb(212, 212, 212)");
  const off = await read();
  // Still white, and now at the left-hand end. The travel is the only thing
  // that moved — the knob did not change colour to say which way it is thrown.
  expect(off.knob).toBe("rgb(255, 255, 255)");
  expect(off.left).toBeLessThan(off.right);
  expect(off.left).toBeCloseTo(on.right, 0);
  expect(off.kw).toBe(on.kw);
});

test("a switch that is on still has a knob to see", async ({ demo, seed }) => {
  await seed();
  const page = await demo();
  const modal = await open(page, "carries");

  // On is a black track, so a black knob on it is a plain black pill — which
  // is what it was, and it said nothing about which way it was thrown.
  const tone = (checked) =>
    page.evaluate((sel) => {
      const n = document.getElementById("annot-host").shadowRoot.querySelector(sel);
      const s = getComputedStyle(n);
      const k = getComputedStyle(n.querySelector(".knob"));
      return { track: s.backgroundColor, knob: k.backgroundColor };
    }, checked);

  await expect(modal.locator("#field-screenshot")).toHaveAttribute("aria-checked", "true");
  const on = await tone("#field-screenshot");
  expect(on.knob).not.toBe(on.track);
  expect(on.knob).toBe("rgb(255, 255, 255)");

  // And off, once the track has finished travelling — the colour is animated,
  // so a reading taken on the click is a reading taken mid-way.
  await modal.locator("#field-screenshot").click();
  await expect
    .poll(async () => {
      const off = await tone("#field-screenshot");
      return off.knob !== off.track;
    })
    .toBe(true);
});

// A preference that changed itself. These rows stand in a pane that scrolls,
// where up and down are how a reviewer scrolls — and one of those landing on a
// focused choice walked the row instead. Walking it came round, so from the
// first option a single press backwards picked the *last* one. On the row that
// said what a new annotation starts as, first was "none" and last was Nice, so
// every annotation after it arrived already marked; the setting lives in `sync`,
// so it followed the reviewer between machines and survived reinstalling the
// extension, and nothing on screen said what had happened. That row is gone
// now, and this is the rule the rest of them keep.
test("an arrow meant for the pane does not change what is picked", async ({ demo, seed, worker }) => {
  await seed();
  const page = await demo();
  await open(page, "look");
  const row = page.locator("#annot-host .modal #setMark");
  const all = row.locator(".choice");
  const stored = () => worker.evaluate(() => chrome.storage.sync.get("prefs").then((r) => r.prefs?.look?.markers));
  const checked = () => row.locator('.choice[aria-checked="true"]').getAttribute("data-v");

  const was = await checked();
  await all.first().focus();
  await page.keyboard.press("ArrowUp");
  await page.keyboard.press("ArrowDown");
  await page.waitForTimeout(300);
  expect(await checked()).toBe(was);
  expect(await stored()).toBeFalsy();

  // Left walks it one at a time, and stops: there is no coming round to the
  // far end, which is the press that set a priority nobody asked for.
  const n = await all.count();
  for (let i = 0; i < n + 2; i++) await page.keyboard.press("ArrowLeft");
  expect(await checked()).toBe(await all.first().getAttribute("data-v"));

  // And right, the same way, at the other end.
  for (let i = 0; i < n + 2; i++) await page.keyboard.press("ArrowRight");
  expect(await checked()).toBe(await all.last().getAttribute("data-v"));
});
