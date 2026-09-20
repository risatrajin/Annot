// The mic. It exists only where it can do something: with an API key that can
// hear, it records, and the provider that key belongs to turns the recording
// into words. Without one there is no mic at all — the machine's own dictation
// still types into the field, which needs no button of Annot's, and the last
// two tests here are that contract.

import { test, expect, AI_KEY, openSettings, calls } from "../fixtures.mjs";

const host = (p) => p.locator("#annot-host");

/** Opens a composer on the demo page's heading. */
async function compose(page) {
  await page.locator('[data-testid="hero-heading"]').click();
  await expect(host(page).locator(".card #t")).toBeVisible();
  return host(page).locator(".card");
}

/**
 * What the operating system's dictation does to a focused field: it types.
 * Chrome fires the same input event for it as for a keypress, so this is the
 * whole of the contract the composer has to hold up.
 */
/**
 * A reviewer who has given Annot a key that can hear. One key buys Tidy,
 * Summarize and the mic — so with this the mic is a recorder, not a signpost.
 */
const WITH_KEY = { sync: { prefs: { writing: { mode: "key", provider: "openai", key: AI_KEY } } } };

async function dictate(field, text) {
  await field.evaluate((el, said) => {
    el.value += said;
    el.dispatchEvent(new Event("input", { bubbles: true }));
  }, text);
}

test("what the machine's own dictation types reaches the draft", async ({ demo, seed, worker }) => {
  await seed();
  const page = await demo();
  const card = await compose(page);

  // No key that can hear, so no mic — and none is needed: the operating
  // system types into whatever field has the caret, including a textarea in a
  // closed shadow root, and Chrome fires the same input event it fires for a
  // keypress. That is the whole of the contract.
  await expect(card.locator(".mic")).toHaveCount(0);
  await dictate(card.locator("#t"), "The header is too big. And the button is hidden.");
  // "Work worth keeping" is not a flag a test can read from out here; it is
  // the composer refusing to close on it without asking.
  await card.locator('[data-act="cancel"]').first().click();
  await expect(card).toContainText("Throw this one away?");
  await card.locator('[data-act="stay"]').click();

  // And it saves as the note, first line and all.
  await card.locator('[data-act="add"]').click();
  await expect(host(page).locator(".panel .note-row")).toHaveCount(1);
  const saved = await worker.evaluate(() =>
    chrome.storage.local.get(null).then((all) => all[Object.keys(all).find((k) => k.startsWith("notes:"))]),
  );
  expect(saved[0].title).toBe("The header is too big. And the button is hidden.");
});

test("Cmd/Ctrl+Enter still submits what was dictated", async ({ demo, seed }) => {
  await seed();
  const page = await demo();
  const card = await compose(page);

  await dictate(card.locator("#t"), "Dictated, then sent with the keyboard.");
  await card.locator("#t").press("ControlOrMeta+Enter");

  await expect(host(page).locator(".card")).toHaveCount(0);
  await expect(host(page).locator(".panel .note-row")).toHaveCount(1);
  await expect(host(page).locator(".panel .note-row")).toContainText("Dictated, then sent with the keyboard.");
});

test("the editor has the same mic, and no line of its own", async ({ demo, seed, worker }) => {
  await seed(WITH_KEY);
  const page = await demo();
  const card = await compose(page);
  await card.locator("#t").fill("Something to edit");
  await card.locator('[data-act="add"]').click();

  // The list opens the note; the note opens the editor.
  await host(page).locator(".panel .note-row .open").first().click();
  await host(page).locator('.card [data-act="edit"]').click();
  // The editor is the composer again, so it is the same one field.
  const editor = host(page).locator(".card.compose").first();
  await expect(editor.locator("#t")).toHaveValue("Something to edit");
  await expect(editor.locator("#micNote")).toHaveText("");

  // The mic is there and it records, the same as in a new note.
  await expect(editor.locator(".mic")).toHaveCount(1);
  await dictate(editor.locator("#t"), "\nDictated into the description.");

  await editor.locator('[data-act="save"]').click();
  await expect
    .poll(() =>
      worker.evaluate(() =>
        chrome.storage.local
          .get(null)
          .then((all) => all[Object.keys(all).find((k) => k.startsWith("notes:"))]?.[0]?.desc),
      ),
    )
    .toBe("Dictated into the description.");
});

test("the microphone is asked for only where a key can turn it into words", async ({ demo, seed, worker }) => {
  await seed();
  const page = await demo();

  // The permission exists again, because Annot records again — but without a key
  // there is nothing to record for, so nothing is ever opened.
  const manifest = await worker.evaluate(() => chrome.runtime.getManifest());
  expect(manifest.permissions).toContain("offscreen");

  const card = await compose(page);
  await expect(card.locator(".mic")).toHaveCount(0);
  expect(
    await worker.evaluate(() =>
      chrome.runtime.getContexts({ contextTypes: ["OFFSCREEN_DOCUMENT"] }).then((c) => c.length),
    ),
  ).toBe(0);
});

// ---- with a key, the mic records ------------------------------------------
// The path that works in every browser, because it never asks the browser to
// recognise anything: Annot records, and the provider the reviewer already
// chose for Tidy turns the recording into words.

test("with a key that can hear, the mic records and writes down what was said", async ({ demo, seed, fake }) => {
  await seed(WITH_KEY);
  const page = await demo();
  const card = await compose(page);

  // No card asking about shortcuts: a mic that records needs no instructions.
  await card.locator(".mic").click();
  await expect(host(page).locator(".modal")).toHaveCount(0);
  await expect(card.locator(".mic")).toHaveClass(/on/);
  await expect(card.locator("#micNote")).toContainText("Listening…");

  // Pressing again stops it, and what was said lands in the field.
  await card.locator(".mic").click();
  await expect(card.locator("#t")).toHaveValue("The header is too big.");
  await expect(card.locator(".mic")).not.toHaveClass(/on/);
  await expect(card.locator("#micNote")).toHaveText("");

  // The audio went to the provider's own transcription endpoint, with the key.
  const call = fake.state.calls.find((c) => c.path === "/ai/v1/audio/transcriptions");
  expect(call).toBeTruthy();
  expect(call.key).toBe(AI_KEY);
});

test("what is recorded is added after what was already written", async ({ demo, seed }) => {
  await seed(WITH_KEY);
  const page = await demo();
  const card = await compose(page);

  await card.locator("#t").fill("Noticed on mobile.");
  await card.locator(".mic").click();
  await card.locator(".mic").click();
  await expect(card.locator("#t")).toHaveValue("Noticed on mobile. The header is too big.");

  // And it counts as work worth keeping, like anything typed.
  await card.locator('[data-act="cancel"]').first().click();
  await expect(card).toContainText("Throw this one away?");
});

test("a recording nobody spoke into says so, and loses nothing", async ({ demo, seed }) => {
  await seed(WITH_KEY);
  const page = await demo("?voice=silence");
  const card = await compose(page);

  await card.locator("#t").fill("Typed by hand.");
  await card.locator(".mic").click();
  await card.locator(".mic").click();
  await expect(card.locator("#micNote")).toContainText("Nothing came through");
  await expect(card.locator("#t")).toHaveValue("Typed by hand.");
});

test("the first press asks for the microphone in a tab of Annot's own", async ({
  demo,
  seed,
  context,
  extensionId,
}) => {
  await seed(WITH_KEY);
  const page = await demo("?voice=ask");
  const card = await compose(page);

  // Nobody has been asked yet, and an offscreen document has no window to ask
  // in — so the ask happens on a page of Annot's own, once, for every site.
  const opened = context.waitForEvent("page");
  await card.locator(".mic").click();
  const tab = await opened;
  expect(tab.url()).toBe(`chrome-extension://${extensionId}/permission.html`);
  await expect(card.locator("#micNote")).toContainText("opened a tab to ask for the microphone");
  await expect(card.locator(".mic")).not.toHaveClass(/on/);
  await tab.close();
});

test("a microphone that was taken away points at where to give it back", async ({ demo, seed }) => {
  await seed(WITH_KEY);
  const page = await demo("?voice=denied");
  const card = await compose(page);

  await card.locator(".mic").click();
  await expect(card.locator("#micNote")).toContainText("Annot does not have the microphone");
  await expect(card.locator("#micNote")).toContainText("Site settings → Microphone");
  await expect(card.locator(".mic")).not.toHaveClass(/on/);
});

test("Escape stops a recording without closing the note", async ({ demo, seed }) => {
  await seed(WITH_KEY);
  const page = await demo();
  const card = await compose(page);

  await card.locator(".mic").click();
  await expect(card.locator(".mic")).toHaveClass(/on/);
  await card.locator("#t").press("Escape");
  await expect(card.locator(".mic")).not.toHaveClass(/on/);
  await expect(host(page).locator(".card")).toHaveCount(1);

  // Nothing was written down: Escape throws the recording away rather than
  // spending a transcription on it.
  await expect(card.locator("#t")).toHaveValue("");
  await card.locator("#t").press("Escape");
  await expect(host(page).locator(".card")).toHaveCount(0);
});

test("every provider is offered, and the ones that can hear are the ones that record", async ({ demo, seed, bg }) => {
  await seed();
  const page = await demo();
  await openSettings(page);
  await host(page).locator("#setAiOn").click();

  const offered = await host(page).locator("#setProvider option").allTextContents();
  expect(offered).toEqual(["Anthropic", "OpenAI", "Google Gemini", "Groq", "Mistral", "Kimi (Moonshot)", "DeepSeek"]);

  // Which of them take audio is the provider's own answer, not a guess made in
  // the overlay: a key with the wrong provider must not offer a mic that fails.
  // Asked through an extension page, because a service worker's sendMessage
  // does not reach its own listener — wrapping this in a catch is how the
  // assertion silently stopped running.
  const settings = await bg({ type: "settings" });
  expect(Object.fromEntries(settings.providers.map((p) => [p.id, p.hears]))).toEqual({
    anthropic: false,
    openai: true,
    google: true,
    groq: true,
    mistral: true,
    kimi: false,
    deepseek: false,
  });
});

test("Groq records into a note the same way OpenAI does", async ({ demo, seed, fake }) => {
  await seed({ sync: { prefs: { writing: { mode: "key", provider: "groq", key: AI_KEY } } } });
  const page = await demo();
  const card = await compose(page);

  await card.locator(".mic").click();
  await expect(card.locator(".mic")).toHaveClass(/on/);
  await card.locator(".mic").click();
  await expect(card.locator("#t")).toHaveValue("The header is too big.");

  // Whisper on Groq's own silicon, asked for by name.
  const call = fake.state.calls.find((c) => c.path === "/ai/v1/audio/transcriptions");
  expect(call.key).toBe(AI_KEY);
});

test("Kimi tidies but does not listen, and Settings says which", async ({ demo, seed }) => {
  await seed({ sync: { prefs: { writing: { mode: "key", provider: "kimi", key: AI_KEY } } } });
  const page = await demo();
  const card = await compose(page);

  // No mic: Kimi takes no audio, so there is nothing for one to do.
  await expect(card.locator(".mic")).toHaveCount(0);
  await card.locator('[data-act="cancel"]').first().click();

  // Which is said where the provider is chosen, rather than left to be found.
  await openSettings(page);
  await expect(host(page).locator(".modal .box")).toContainText("takes no audio");
});

// ---- what the audit found -------------------------------------------------
// Every one of these was a way for a reviewer to speak and get nothing back.

test("Add to list while still speaking writes down what was said first", async ({ demo, seed, worker }) => {
  await seed(WITH_KEY);
  const page = await demo();
  const card = await compose(page);

  await card.locator(".mic").click();
  await expect(card.locator(".mic")).toHaveClass(/on/);
  // Pressing Add mid-sentence means "this is the note", not "throw it away".
  await card.locator('[data-act="add"]').click();

  await expect(host(page).locator(".panel .note-row")).toHaveCount(1);
  const saved = await worker.evaluate(() =>
    chrome.storage.local.get(null).then((all) => all[Object.keys(all).find((k) => k.startsWith("notes:"))]),
  );
  expect(saved[0].title).toBe("The header is too big.");
});

test("a recording counts as unsaved work, so nothing closes over it", async ({ demo, seed }) => {
  await seed(WITH_KEY);
  const page = await demo();
  const card = await compose(page);

  await card.locator(".mic").click();
  await expect(card.locator(".mic")).toHaveClass(/on/);

  // Nothing is typed, but something is being said: closing has to ask.
  await card.locator('[data-act="cancel"]').first().click();
  await expect(card).toContainText("Throw this one away?");
  await card.locator('[data-act="stay"]').click();

  // And a route change leaves it standing rather than taking it away.
  await page.evaluate(() => history.pushState({}, "", "/pricing"));
  await expect(host(page).locator(".card")).toHaveCount(1);
  await expect(card.locator(".mic")).toHaveClass(/on/);
});

test("Escape does not close the card out from under words on their way back", async ({ demo, seed }) => {
  await seed(WITH_KEY);
  // The window between "stop" and the words arriving is milliseconds wide in
  // the ordinary scenario; this one holds it open so the keystroke lands
  // inside it every time rather than once in a while.
  const page = await demo("?voice=slow");
  const card = await compose(page);

  await card.locator(".mic").click();
  await expect(card.locator(".mic")).toHaveClass(/on/);
  await card.locator(".mic").click();
  await expect(card.locator("#micNote")).toContainText("Writing down what you said…");

  // Escape here is consumed: the card stands until the words are in it.
  await card.locator("#t").press("Escape");
  await expect(card.locator("#t")).toHaveValue("The header is too big.");
  await expect(host(page).locator(".card")).toHaveCount(1);
});

test("a second note cannot take the first one's microphone", async ({ demo, seed, context }) => {
  await seed(WITH_KEY);
  const page = await demo();
  const card = await compose(page);
  await card.locator(".mic").click();
  await expect(card.locator(".mic")).toHaveClass(/on/);

  // One microphone, one recording — a second tab is told so rather than being
  // handed the first one's audio when it presses stop.
  const other = await context.newPage();
  await other.goto(page.url());
  await other.locator("#annot-host .bar").waitFor();
  await other.locator('[data-testid="hero-cta"]').click();
  const second = other.locator("#annot-host .card");
  await second.locator(".mic").click();
  await expect(second.locator("#micNote")).toContainText("Another note is already recording");
  await expect(second.locator(".mic")).not.toHaveClass(/on/);
  await other.close();
});

test("what the mic is doing is announced, not only shown", async ({ demo, seed }) => {
  await seed(WITH_KEY);
  const page = await demo();
  const card = await compose(page);

  // A grey line nobody reads aloud is a grey line a screen reader user never
  // learns about — the mic's whole state lives in this one element.
  const live = card.locator("#micNote");
  await expect(live).toHaveAttribute("role", "status");
  await expect(live).toHaveAttribute("aria-live", "polite");
  await card.locator(".mic").click();
  await expect(live).toContainText("Listening…");
});

test("dictation stops at the same limit typing does", async ({ demo, seed }) => {
  await seed(WITH_KEY);
  const page = await demo();
  const card = await compose(page);

  // Right up against the field's own maximum, so the next words cannot fit.
  await card.locator("#t").evaluate((el) => {
    el.value = "x".repeat(el.maxLength - 4);
  });
  await card.locator(".mic").click();
  await card.locator(".mic").click();

  // The words arrive from the provider, so this waits for them rather than
  // reading the field the instant the press returns.
  await expect(card.locator("#micNote")).toContainText("as much of that as the note has room for");
  const max = await card.locator("#t").evaluate((el) => el.maxLength);
  expect(await card.locator("#t").inputValue()).toHaveLength(max);
});

test("a key added in another tab reaches this one", async ({ demo, seed, worker }) => {
  await seed();
  const page = await demo();
  const card = await compose(page);

  // Without a key there is no mic at all.
  await expect(card.locator(".mic")).toHaveCount(0);

  // The key arrives the way another tab's Settings would deliver it.
  await worker.evaluate(
    (key) => chrome.storage.sync.set({ prefs: { writing: { mode: "key", provider: "openai", key } } }),
    AI_KEY,
  );

  // The note that is open was built without a mic and keeps what is written in
  // it; the next one is built with one. A card is not rebuilt under unsaved
  // work to grow a button.
  await expect(card.locator(".mic")).toHaveCount(0);
  await card.locator("#t").fill("Written before the key arrived");
  await card.locator('[data-act="add"]').click();
  await expect(host(page).locator(".panel .note-row")).toHaveCount(1);

  // Another element: the first note's marker is on the heading now.
  await page.locator("#pricing-copy").click();
  const next = host(page).locator(".card.compose").first();
  await expect(next.locator("#t")).toBeVisible();
  await expect(next.locator(".mic")).toHaveCount(1);
  await next.locator(".mic").click();
  await expect(next.locator(".mic")).toHaveClass(/on/);
});

test("no mic without a key that can hear", async ({ demo, seed }) => {
  await seed();
  const page = await demo();
  const card = await compose(page);

  // Writing help is off, so there is nothing for a mic to do. It used to sit
  // in the toolbar recording nothing and saying which keys start the
  // machine's own dictation — which is a recorder that does nothing, and the
  // first thing anyone tried and reported broken.
  await expect(card.locator(".mic")).toHaveCount(0);
  // And the toolbar is otherwise itself.
  await expect(card.locator('[data-act="labels"]')).toHaveCount(1);
  await expect(card.locator('[data-act="priority"]')).toHaveCount(1);
});

test("a model that a provider has retired is one field, not a release", async ({ demo, seed, fake }) => {
  // A model id is the one thing in CONFIG with an expiry date on it. Google
  // retired the one Annot shipped with and answered every press with a
  // paragraph naming the replacement — a feature breaking on a date nobody
  // here chose, with nothing the reviewer could do but wait.
  await seed({ sync: { prefs: { writing: { mode: "key", provider: "anthropic", key: AI_KEY } } } });
  const page = await demo();
  const host = page.locator("#annot-host");

  await openSettings(page, "writing");
  // The shipped one is the placeholder, so emptying the field is visibly a
  // way back to it rather than a way to nothing.
  await expect(host.locator(".modal #setModel")).toHaveAttribute("placeholder", "test-model");
  await host.locator(".modal #setModel").fill("claude-next");
  await host.locator(".modal #setModel").dispatchEvent("change");
  await host.locator('.modal [data-act="close"]').click();

  await page.locator('[data-testid="hero-heading"]').click();
  await host.locator(".card #t").fill("headline to small");
  await host.locator('.card [data-act="add"]').click();
  await host.locator(".panel .note-row .open").click();
  await host.locator('.card [data-act="edit"]').click();
  await host.locator('.card [data-act="tidy"]').click();
  await expect(host.locator(".card .offer .was")).toContainText("Tidied:", { timeout: 10_000 });

  expect(
    calls(fake)
      .filter((c) => c.ai)
      .at(-1).model,
  ).toBe("claude-next");
});

test("a provider that quotes the key back does not get to print it", async ({ demo, seed, worker }) => {
  // The field that holds the key is masked on screen. `spec.error(json)` is
  // whatever the provider sent, verbatim, and some of them quote the
  // credential they refused — which would undo that in the line underneath,
  // and, since the verdict of the last check is kept, store it as well.
  await seed({
    sync: {
      prefs: { writing: { mode: "key", provider: "anthropic", key: AI_KEY, models: { anthropic: "echo-the-key" } } },
    },
  });
  const page = await demo();
  const host = page.locator("#annot-host");

  await openSettings(page, "writing");
  await host.locator('.modal [data-act="test"]').click();
  await expect(host.locator(".modal #testOut")).toContainText("no such model", { timeout: 10_000 });
  await expect(host.locator(".modal #testOut")).not.toContainText(AI_KEY);

  // And not into storage either, which syncs between machines.
  const said = (await worker.evaluate(() => chrome.storage.sync.get("prefs"))).prefs.writing.checked.said;
  expect(said).toContain("no such model");
  expect(said).not.toContain(AI_KEY);
});

test("no mic for a provider that cannot hear", async ({ demo, seed }) => {
  // A key is set, but Claude takes no audio: it buys Tidy and Summarize, and
  // the mic stays away rather than standing there unable to record.
  await seed({ sync: { prefs: { writing: { mode: "key", provider: "anthropic", key: AI_KEY } } } });
  const page = await demo();
  const card = await compose(page);
  await expect(card.locator(".mic")).toHaveCount(0);
});

test("the mic gives way to bars that answer the voice", async ({ demo, seed }) => {
  await seed({ sync: { prefs: { writing: { mode: "key", provider: "openai", key: AI_KEY } } } });
  const page = await demo();
  const host = page.locator("#annot-host");
  await page.locator('[data-testid="hero-heading"]').click();
  const card = host.locator(".card");

  await card.locator('[data-act="mic"]').click();
  await expect(card.locator(".mic.on")).toHaveCount(1, { timeout: 8000 });

  // A recorder that only says "on" is one you cannot tell is hearing you. The
  // level is measured on the stream itself, in the offscreen document, and
  // sent to the note that is recording — so the bars move because somebody is
  // talking, not because an animation is running.
  await expect
    .poll(
      async () =>
        card
          .locator(".mic .wave i")
          .evaluateAll((n) => n.filter((b) => /scaleY\(([0-9.]+)\)/.exec(b.style.transform)?.[1] > 0.3).length),
      { timeout: 8000 },
    )
    .toBeGreaterThan(0);

  // The middle of a voice is louder than its edges, which is what the bars
  // are shaped to say.
  const tall = await card
    .locator(".mic .wave i")
    .evaluateAll((n) => n.map((b) => parseFloat(/scaleY\(([0-9.]+)\)/.exec(b.style.transform)?.[1] || 0)));
  expect(tall[2]).toBeGreaterThan(tall[0]);
  expect(tall[2]).toBeGreaterThan(tall[4]);
});
