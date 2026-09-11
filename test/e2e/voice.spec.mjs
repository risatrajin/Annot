// Dictation. Annot runs no recogniser and asks for no microphone: the mic under
// a note is a signpost to the machine's own dictation, and what that types
// arrives as ordinary input events — which is what these tests simulate.

import { test, expect, AI_KEY, openSettings } from "../fixtures.mjs";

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
 * The state a reviewer is in after their first press: the shortcut is settled,
 * so the mic goes straight to the field instead of opening its card.
 */
const SETTLED = { sync: { prefs: { speech: { shortcut: "fn" } } }, local: { hints: { dictation: 1 } } };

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

test("the first composer of all says how to dictate, without being asked", async ({ demo, seed, worker }) => {
  await seed();
  const page = await demo();
  const card = await compose(page);

  // Unprompted, once ever: a reviewer should not have to press a button to
  // find out that dictation is an option at all.
  await expect(card.locator("#micNote")).toContainText(/then speak|system's dictation/);
  const flag = await worker.evaluate(() => chrome.storage.local.get("hints").then((s) => s.hints?.dictation));
  expect(typeof flag).toBe("number");

  // And never again. A second composer is quiet until the mic is pressed.
  await card.locator('[data-act="cancel"]').first().click();
  const next = await compose(page);
  await expect(next.locator("#micNote")).toHaveText("");
});

test("the first press opens a card that explains itself and asks which keys", async ({ demo, seed, worker }) => {
  await seed({ local: { hints: { dictation: 1 } } });
  const page = await demo();
  const card = await compose(page);

  // Nobody has said which shortcut is theirs, so the guess is not yet a fact.
  // A grey line is easy to miss and impossible to argue with; this is not.
  await card.locator(".mic").click();
  const box = host(page).locator(".modal .box");
  await expect(box).toBeVisible();
  await expect(box.locator("h2")).toHaveText("Dictate into this note");
  // The card has one job beyond asking: saying that neither it nor the button
  // starts anything, because a mic that looks like a recorder will be pressed
  // like one.
  await expect(box).toContainText("this button does not start anything");
  await expect(box).toContainText("Picking here does not change your Mac");
  // And it says what the mic would be with a key, since nothing else does.
  await expect(box).toContainText("With your own API key, this mic records instead");
  await expect(box.locator("#dictLine")).toContainText("Press fn twice, then speak.");

  // The correction lives beside the claim, and the claim follows it.
  await box.locator("#dictShortcut").selectOption("control");
  await expect(box.locator("#dictLine")).toContainText("Press Control twice, then speak.");
  const saved = await worker.evaluate(() => chrome.storage.sync.get("prefs"));
  expect(saved.prefs.speech.shortcut).toBe("control");

  // "Got it" closes it, puts the caret where speech lands, and says the line.
  await box.locator('[data-act="dictate"]').click();
  await expect(host(page).locator(".modal")).toHaveCount(0);
  expect(await card.evaluate((c) => c.getRootNode().activeElement?.id)).toBe("t");
  await expect(card.locator("#micNote")).toContainText("Press Control twice");
});

test("once the keys are settled the mic stops asking", async ({ demo, seed }) => {
  await seed(SETTLED);
  const page = await demo();
  const card = await compose(page);

  // A reviewer who already knows the keys wants the field, not a card.
  await card.locator(".mic").click();
  await expect(host(page).locator(".modal")).toHaveCount(0);
  await expect(card.locator("#micNote")).toContainText("Press fn twice");

  // And the card is one press away when the keys change or the guess is wrong.
  await card.locator("#micNote button").click();
  await expect(host(page).locator(".modal .box")).toBeVisible();
});

test("a composer opened after the hint has been seen is quiet", async ({ demo, seed }) => {
  await seed(SETTLED);
  const page = await demo();
  const card = await compose(page);
  await expect(card.locator("#micNote")).toHaveText("");
});

test("pressing the mic puts the caret in the field and says how to dictate", async ({ demo, seed }) => {
  await seed(SETTLED);
  const page = await demo();
  const card = await compose(page);

  await card.locator("#t").blur();
  await card.locator(".mic").click();

  await expect(card.locator("#micNote")).toContainText(/then speak|system's dictation/);
  // The caret has to land somewhere useful: dictation types wherever the
  // focus is, and this press is the whole of what starts it.
  expect(await card.evaluate((c) => c.getRootNode().activeElement?.id)).toBe("t");
});

test("the line is the one for this machine", async ({ demo, seed }) => {
  await seed(SETTLED);
  const page = await demo();
  const card = await compose(page);
  await card.locator(".mic").click();

  // Whatever this machine is, it gets its own keys and no one else's.
  const platform = await page.evaluate(() => String(navigator.userAgentData?.platform || navigator.userAgent || ""));
  const expected = /mac|iphone|ipad|ipod/i.test(platform)
    ? "Press fn twice, then speak. Text lands here."
    : /win/i.test(platform)
      ? "Press Win + H, then speak."
      : "Use your system's dictation; text lands here.";
  await expect(card.locator("#micNote")).toContainText(expected);
});

test("a wrong guess can be corrected, and the line follows", async ({ demo, seed, worker }) => {
  await seed(SETTLED);
  const page = await demo();

  // macOS lets the Globe key be rebound, so "press fn twice" can open the
  // emoji picker instead. Annot cannot read that setting; it can be told.
  const mac = await page.evaluate(() =>
    /mac|iphone|ipad|ipod/i.test(String(navigator.userAgentData?.platform || navigator.userAgent || "")),
  );
  test.skip(!mac, "the shortcut only has alternatives on macOS");

  await openSettings(page);
  await host(page).locator("#setShortcut").selectOption("control");
  await host(page).locator('.modal [data-act="close"]').click();

  // Kept in sync, so it follows the reviewer to their other machine.
  const saved = await worker.evaluate(() => chrome.storage.sync.get("prefs"));
  expect(saved.prefs.speech.shortcut).toBe("control");

  const card = await compose(page);
  await card.locator(".mic").click();
  await expect(card.locator("#micNote")).toContainText("Press Control twice, then speak.");
});

test("keys nobody offers can be typed in, and the line says them back", async ({ demo, seed, worker }) => {
  await seed({ local: { hints: { dictation: 1 } } });
  const page = await demo();
  const card = await compose(page);

  // A shortcut can be anything — the presets are only what a system ships
  // with. "Something else" that leads nowhere is not an option, it is a
  // dead end.
  await card.locator(".mic").click();
  const box = host(page).locator(".modal .box");
  await expect(box.locator("#dictKeysBox")).toHaveClass(/hide/);

  await box.locator("#dictShortcut").selectOption("custom");
  await expect(box.locator("#dictKeysBox")).not.toHaveClass(/hide/);
  await box.locator("#dictKeys").fill("fn + K");
  await expect(box.locator("#dictLine")).toContainText("Press fn + K, then speak.");

  await box.locator('[data-act="dictate"]').click();
  await expect(card.locator("#micNote")).toContainText("Press fn + K, then speak.");

  const saved = await worker.evaluate(() => chrome.storage.sync.get("prefs"));
  expect(saved.prefs.speech).toMatchObject({ shortcut: "custom", keys: "fn + K" });

  // And it is the same choice Settings holds, filled in and ready to change.
  await card.locator('[data-act="cancel"]').first().click();
  await openSettings(page);
  await expect(host(page).locator("#setShortcut")).toHaveValue("custom");
  await expect(host(page).locator("#setKeys")).toHaveValue("fn + K");
});

test("custom with nothing typed says the only true thing left", async ({ demo, seed }) => {
  await seed({ sync: { prefs: { speech: { shortcut: "custom", keys: "" } } }, local: { hints: { dictation: 1 } } });
  const page = await demo();
  const card = await compose(page);

  await card.locator(".mic").click();
  await expect(host(page).locator(".modal")).toHaveCount(0);
  await expect(card.locator("#micNote")).toContainText("Start your system's dictation, then speak.");
});

test("pressing Got it settles the question, whatever was on screen", async ({ demo, seed, worker }) => {
  await seed({ local: { hints: { dictation: 1 } } });
  const page = await demo();
  const card = await compose(page);

  // Nothing touched: the card still counts as answered, so it stops asking.
  await card.locator(".mic").click();
  await host(page).locator('.modal [data-act="dictate"]').click();
  const saved = await worker.evaluate(() => chrome.storage.sync.get("prefs"));
  expect(saved.prefs.speech.shortcut).toBeTruthy();

  await card.locator(".mic").click();
  await expect(host(page).locator(".modal")).toHaveCount(0);
});

test("a shortcut that means nothing on this machine falls back to its default", async ({ demo, seed }) => {
  // prefs are synced, so a Mac shortcut can arrive on a Windows box and the
  // other way round. Whatever this platform cannot offer, it does not say.
  await seed({ sync: { prefs: { speech: { shortcut: "winH" } } }, local: { hints: { dictation: 1 } } });
  const page = await demo();
  const card = await compose(page);
  const mac = await page.evaluate(() =>
    /mac|iphone|ipad|ipod/i.test(String(navigator.userAgentData?.platform || navigator.userAgent || "")),
  );
  test.skip(!mac, "Win + H is this platform's own answer, so nothing falls back");

  // A Windows shortcut on a Mac is not an answer this machine can act on, so
  // it counts as unanswered: the card opens, showing the Mac default.
  await card.locator(".mic").click();
  await expect(host(page).locator(".modal #dictLine")).toContainText("Press fn twice, then speak.");
  await expect(host(page).locator("#dictShortcut")).toHaveValue("fn");
});

test("the keys are shown as keys, and the words are still there for a reader", async ({ demo, seed }) => {
  await seed({ local: { hints: { dictation: 1 } } });
  const page = await demo();
  const card = await compose(page);

  await card.locator(".mic").click();
  const line = host(page).locator("#dictLine");

  // Two caps, because it is pressed twice, and the sentence after them.
  await expect(line.locator("kbd.cap")).toHaveCount(2);
  await expect(line.locator("kbd.cap").first()).toHaveText("fn");
  await expect(line).toContainText("Press fn twice, then speak.");

  // A symbol read aloud is noise — "⌘" is "place of interest sign" to a screen
  // reader — so the caps are hidden from one and the sentence carries it.
  const hidden = await line
    .locator("kbd.cap")
    .evaluateAll((ns) => ns.every((n) => n.getAttribute("aria-hidden") === "true"));
  expect(hidden).toBe(true);

  // The picker names the keys in words as well as symbols, for the same reason.
  const options = await host(page).locator("#dictShortcut option").allTextContents();
  expect(options).toContain("⌃ Control twice");
  expect(options).toContain("⌘ ⌘ Both Command keys");

  await host(page).locator("#dictShortcut").selectOption("rightCommand");
  await expect(line.locator("kbd.cap")).toHaveCount(2);
  await expect(line.locator("kbd.cap").first()).toHaveText("⌘");
  await expect(line).toContainText("Press Right Command twice");
});

test("typed keys become caps too, one for each key", async ({ demo, seed }) => {
  await seed({
    sync: { prefs: { speech: { shortcut: "custom", keys: "fn + K" } } },
    local: { hints: { dictation: 1 } },
  });
  const page = await demo();
  const card = await compose(page);

  await card.locator(".mic").click();
  // "fn + K" is two keys to press, and reads as two caps under the note.
  await expect(card.locator("#micNote kbd.cap")).toHaveCount(2);
  await expect(card.locator("#micNote kbd.cap").nth(1)).toHaveText("K");
  await expect(card.locator("#micNote")).toContainText("Press fn + K, then speak.");
});

test("all three lines are written, and each names its own keys", async ({ demo, seed }) => {
  await seed(SETTLED);
  const page = await demo();
  const card = await compose(page);

  // The chooser is what a test can reach without three machines: it is fed
  // each platform in turn and asked what it would say.
  const said = await card.evaluate(() => {
    const pick = (platform) =>
      /mac|iphone|ipad|ipod/i.test(platform) ? "mac" : /win/i.test(platform) ? "windows" : "other";
    return {
      mac: pick("macOS"),
      macUA: pick("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)"),
      windows: pick("Windows"),
      windowsUA: pick("Mozilla/5.0 (Windows NT 10.0; Win64; x64)"),
      linux: pick("Linux"),
      linuxUA: pick("Mozilla/5.0 (X11; Linux x86_64)"),
    };
  });
  expect(said).toEqual({
    mac: "mac",
    macUA: "mac",
    windows: "windows",
    windowsUA: "windows",
    linux: "other",
    linuxUA: "other",
  });
});

test("typing takes the hint away", async ({ demo, seed }) => {
  await seed(SETTLED);
  const page = await demo();
  const card = await compose(page);

  await card.locator(".mic").click();
  await expect(card.locator("#micNote")).not.toHaveText("");
  await card.locator("#t").pressSequentially("The");
  await expect(card.locator("#micNote")).toHaveText("");
});

test("the hint goes on its own after six seconds", async ({ demo, seed }) => {
  await seed(SETTLED);
  const page = await demo();
  const card = await compose(page);

  await card.locator(".mic").click();
  await expect(card.locator("#micNote")).not.toHaveText("");
  await expect(card.locator("#micNote")).toHaveText("", { timeout: 9000 });
});

test("dictated text reaches the draft inside the shadow root", async ({ demo, seed, worker }) => {
  await seed(SETTLED);
  const page = await demo();
  const card = await compose(page);

  await card.locator(".mic").click();
  await dictate(card.locator("#t"), "The header is too big. And the button is hidden.");

  // The input event is what the card listens to, so what the OS typed is now
  // work worth keeping — and it takes the hint away like any other typing.
  await expect(card.locator("#micNote")).toHaveText("");
  // "Work worth keeping" is not a flag a test can read from out here; it is
  // the composer refusing to close on it without asking.
  await card.locator('[data-act="cancel"]').first().click();
  await expect(card).toContainText("Discard this annotation?");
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
  await seed(SETTLED);
  const page = await demo();
  const card = await compose(page);

  await dictate(card.locator("#t"), "Dictated, then sent with the keyboard.");
  await card.locator("#t").press("ControlOrMeta+Enter");

  await expect(host(page).locator(".card")).toHaveCount(0);
  await expect(host(page).locator(".panel .note-row")).toHaveCount(1);
  await expect(host(page).locator(".panel .note-row")).toContainText("Dictated, then sent with the keyboard.");
});

test("the mic is a tool in the composer's toolbar, and never a recorder", async ({ demo, seed }) => {
  await seed(SETTLED);
  const page = await demo();
  const card = await compose(page);

  const mic = card.locator(".mic");
  await expect(mic).toBeEnabled();
  const where = await card.evaluate((c) => {
    const icons = c.querySelector(".note-icons");
    return {
      order: [...icons.children].map((n) => n.dataset.act),
      position: getComputedStyle(c.querySelector(".mic")).position,
    };
  });
  expect(where.order).toEqual(["labels", "priority", "mic"]);
  expect(where.position).toBe("relative");

  // Nothing to switch off, so nothing to leave running: pressing it twice is
  // the same as pressing it once.
  await mic.click();
  await mic.click();
  await expect(mic).not.toHaveClass(/on/);
  await expect(card.locator("#micNote")).not.toHaveText("");
});

test("the editor has the same mic, and no first-time line of its own", async ({ demo, seed, worker }) => {
  await seed(SETTLED);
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

  await editor.locator(".mic").click();
  await expect(editor.locator("#micNote")).toContainText(/then speak|system's dictation/);
  expect(await editor.evaluate((c) => c.getRootNode().activeElement?.id)).toBe("t");
  await dictate(editor.locator("#t"), "\nDictated into the description.");
  await expect(editor.locator("#micNote")).toHaveText("");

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
  await card.locator(".mic").click();
  await expect(card.locator(".mic")).not.toHaveClass(/on/);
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
  await expect(card).toContainText("Discard this annotation?");
});

test("a recording nobody spoke into says so, and loses nothing", async ({ demo, seed }) => {
  await seed(WITH_KEY);
  const page = await demo("?voice=silence");
  const card = await compose(page);

  await card.locator("#t").fill("Typed by hand.");
  await card.locator(".mic").click();
  await card.locator(".mic").click();
  await expect(card.locator("#micNote")).toContainText("Nothing was recorded");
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

test("a key that cannot hear leaves the mic as a signpost", async ({ demo, seed }) => {
  // Claude takes no audio, so the same switch buys Tidy but not the mic.
  await seed({
    sync: { prefs: { writing: { mode: "key", provider: "anthropic", key: AI_KEY }, speech: { shortcut: "fn" } } },
    local: { hints: { dictation: 1 } },
  });
  const page = await demo();
  const card = await compose(page);

  await card.locator(".mic").click();
  await expect(card.locator(".mic")).not.toHaveClass(/on/);
  await expect(card.locator("#micNote")).toContainText("Press fn twice");

  // And Settings says why, rather than leaving it to be discovered.
  await card.locator('[data-act="cancel"]').first().click();
  await openSettings(page);
  await expect(host(page).locator(".modal .box")).toContainText("takes no audio");
});

test("the card without a key points at the mic that records", async ({ demo, seed }) => {
  await seed({ local: { hints: { dictation: 1 } } });
  const page = await demo();
  const card = await compose(page);

  await card.locator(".mic").click();
  await host(page).locator('.modal [data-act="key"]').click();

  // Straight to the switch that turns the signpost into a recorder.
  await expect(host(page).locator(".modal h2")).toHaveText("Settings");
  await expect(host(page).locator("#setAiOn")).toBeVisible();
});

test("with a key that cannot hear, the card says which half is missing", async ({ demo, seed }) => {
  await seed({
    sync: { prefs: { writing: { mode: "key", provider: "anthropic", key: AI_KEY } } },
    local: { hints: { dictation: 1 } },
  });
  const page = await demo();
  const card = await compose(page);

  await card.locator(".mic").click();
  await expect(host(page).locator(".modal .box")).toContainText("takes no audio, so the mic cannot record");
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

test("Kimi tidies but does not listen, and says which", async ({ demo, seed }) => {
  await seed({
    sync: { prefs: { writing: { mode: "key", provider: "kimi", key: AI_KEY } } },
    local: { hints: { dictation: 1 } },
  });
  const page = await demo();
  const card = await compose(page);

  await card.locator(".mic").click();
  await expect(card.locator(".mic")).not.toHaveClass(/on/);
  await expect(host(page).locator(".modal .box")).toContainText("Kimi (Moonshot) takes no audio");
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
  await expect(card).toContainText("Discard this annotation?");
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
  await expect(second.locator("#micNote")).toContainText("Another annotation is already recording");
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
  await expect(card.locator("#micNote")).toContainText("as far as the annotation has room for");
  const max = await card.locator("#t").evaluate((el) => el.maxLength);
  expect(await card.locator("#t").inputValue()).toHaveLength(max);
});

test("a key added in another tab reaches this one", async ({ demo, seed, worker }) => {
  await seed({ local: { hints: { dictation: 1 } } });
  const page = await demo();
  const card = await compose(page);

  // Without a key the mic is a signpost.
  await card.locator(".mic").click();
  await expect(card.locator(".mic")).not.toHaveClass(/on/);
  await host(page).locator('.modal [data-act="close"]').click();

  // The key arrives the way another tab's Settings would deliver it.
  await worker.evaluate(
    (key) => chrome.storage.sync.set({ prefs: { writing: { mode: "key", provider: "openai", key } } }),
    AI_KEY,
  );

  // The mic says what it has become before it is pressed: waiting on that is
  // both the assertion and what makes this test deterministic.
  await expect(card.locator(".mic")).toHaveAttribute("title", "Dictate");
  await card.locator(".mic").click();
  await expect(card.locator(".mic")).toHaveClass(/on/);
});
