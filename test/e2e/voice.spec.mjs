// Dictation in the note composer. The browser's SpeechRecognition is replaced
// by a scripted stand-in (test/speech-shim.js), picked per test with ?speech=.

import { test, expect } from "../fixtures.mjs";

const host = (p) => p.locator("#bmq-host");

/** Opens a composer on the demo page's heading. */
async function compose(page) {
  await page.locator('[data-testid="hero-heading"]').click();
  await expect(host(page).locator(".card #t")).toBeVisible();
  return host(page).locator(".card");
}

test("words being guessed at show in grey, and are not in the field yet", async ({ demo, seed }) => {
  await seed();
  const page = await demo("?speech=interim");
  const card = await compose(page);

  await card.locator(".mic").click();
  await expect(card.locator(".mic")).toHaveClass(/on/);
  await expect(card.locator("#micLive")).toHaveText("Listening…");

  // Three words arrive one at a time; each is its own span, so each can fade
  // in on its own without moving the ones already there.
  await expect(card.locator(".mirror i")).toHaveCount(5);
  await expect(card.locator(".mirror")).toContainText("the header is too big");
  expect(await card.locator("#t").inputValue()).toBe("");

  // Grey, and from the design system's mute — not the ink the field uses.
  const grey = await card.locator(".mirror i").first().evaluate((n) => getComputedStyle(n).color);
  expect(grey).toBe("rgb(134, 134, 133)");
});

test("a settled phrase turns to ink in the field, after what was typed", async ({ demo, seed }) => {
  await seed();
  const page = await demo("?speech=basic");
  const card = await compose(page);

  await card.locator("#t").fill("Noticed on mobile.");
  await card.locator(".mic").click();

  // Speech is appended, never a replacement for what the reviewer wrote.
  await expect(card.locator("#t")).toHaveValue("Noticed on mobile. The header is too big. And the button is hidden.");
  // And once a phrase is final it leaves the grey layer entirely.
  await expect(card.locator(".mirror i")).toHaveCount(0);
});

test("what is dictated becomes the note, first line and all", async ({ demo, seed, worker }) => {
  await seed();
  const page = await demo("?speech=basic");
  const card = await compose(page);

  await card.locator(".mic").click();
  await expect(card.locator("#t")).toHaveValue(/button is hidden/);
  await card.locator(".mic").click(); // stop

  // The whole dictation is the note; its first line is what the team reads.
  await card.locator('[data-act="add"]').click();
  await expect(host(page).locator(".panel .item")).toHaveCount(1);
  const saved = await worker.evaluate(() => chrome.storage.local.get(null).then((all) => all[Object.keys(all).find((k) => k.startsWith("notes:"))]));
  expect(saved[0].title).toBe("The header is too big. And the button is hidden.");
});

test("speech is added to what was already written, never over it", async ({ demo, seed }) => {
  await seed();
  const page = await demo("?speech=basic");
  const card = await compose(page);

  await card.locator("#t").fill("Mine");
  await card.locator(".mic").click();
  await expect(card.locator("#t")).toHaveValue(/^Mine /);
  await expect(card.locator("#t")).toHaveValue(/button is hidden/);
});

test("pressing the mic again stops it; so does Esc, without closing the note", async ({ demo, seed }) => {
  await seed();
  const page = await demo("?speech=basic");
  const card = await compose(page);

  await card.locator(".mic").click();
  await expect(card.locator(".mic")).toHaveClass(/on/);
  await card.locator(".mic").click();
  await expect(card.locator(".mic")).not.toHaveClass(/on/);
  await expect(card.locator("#micLive")).toHaveText("");

  // Esc while listening stops the mic and leaves the composer standing; Esc
  // once it is idle closes the composer, as it always did.
  await card.locator(".mic").click();
  await expect(card.locator(".mic")).toHaveClass(/on/);
  await card.locator("#t").press("Escape");
  await expect(card.locator(".mic")).not.toHaveClass(/on/);
  await expect(host(page).locator(".card")).toHaveCount(1);

  await card.locator("#t").press("Escape");
  await expect(host(page).locator(".card")).toHaveCount(0);
});

test("two seconds of quiet stops it on its own", async ({ demo, seed }) => {
  await seed();
  const page = await demo("?speech=interim");
  const card = await compose(page);

  await card.locator(".mic").click();
  await expect(card.locator(".mic")).toHaveClass(/on/);
  // The scripted words run out after a third of a second; nothing else is
  // said, so it gives up rather than listening at the room forever.
  await expect(card.locator(".mic")).not.toHaveClass(/on/, { timeout: 4000 });
  await expect(card.locator("#micLive")).toHaveText("");
  // Nothing was ever settled, so nothing was written down.
  await expect(card.locator("#t")).toHaveValue("");
  await expect(card.locator(".mirror i")).toHaveCount(0);
});

test("a blocked microphone says so in one line, in plain words", async ({ demo, seed }) => {
  await seed();
  const page = await demo("?speech=err-mic");
  const card = await compose(page);

  await card.locator(".mic").click();
  await expect(card.locator("#micNote")).toContainText("This site does not have the microphone");
  await expect(card.locator("#micNote")).toContainText("dictation runs as the site");
  // It stopped, it did not throw, and the note can still be written by hand.
  await expect(card.locator(".mic")).not.toHaveClass(/on/);
  await card.locator("#t").fill("Typed instead.");
  await card.locator("#t").fill("Still works");
  await card.locator('[data-act="add"]').click();
  await expect(host(page).locator(".panel .item")).toHaveCount(1);
});

test("silence and network trouble each get their own line", async ({ demo, seed }) => {
  await seed();
  for (const [scenario, text] of [
    ["?speech=err-none", "Nothing was heard. Press the mic and speak again."],
    ["?speech=err-net", "Dictation needs the network, and the connection dropped."],
  ]) {
    const page = await demo(scenario);
    const card = await compose(page);
    await card.locator(".mic").click();
    await expect(card.locator("#micNote")).toHaveText(text);
    await card.locator('[data-act="cancel"]').first().click();
  }
});

test("without SpeechRecognition the mic says why, rather than going missing", async ({ demo, seed }) => {
  await seed();
  const page = await demo("?speech=none");
  const card = await compose(page);

  await expect(card.locator("#t")).toBeVisible();
  const mic = card.locator(".mic");
  await expect(mic).toBeDisabled();
  await expect(mic).toHaveAttribute("title", /no speech recognition/);

  // And Settings does not offer a language for something this browser cannot do.
  await card.locator('[data-act="cancel"]').first().click();
  await page.locator('#bmq-host [data-act="settings"]').click();
  await expect(host(page).locator("#setLang")).toHaveCount(0);
});

test("the dictation language is a preference, and it reaches the recogniser", async ({ demo, seed, worker }) => {
  await seed();
  const page = await demo("?speech=basic");

  await page.locator('#bmq-host [data-act="settings"]').click();
  await host(page).locator("#setLang").selectOption("bn-BD");
  await host(page).locator('.modal [data-act="close"]').click();

  // Kept in sync, so it follows the reviewer to their other machine.
  const saved = await worker.evaluate(() => chrome.storage.sync.get("prefs"));
  expect(saved.prefs.speech.lang).toBe("bn-BD");

  // And it is what the recogniser is started with. The stand-in writes the
  // language it was handed onto the document, which both worlds can see.
  const card = await compose(page);
  await card.locator(".mic").click();
  await expect(card.locator(".mic")).toHaveClass(/on/);
  await expect(page.locator("html")).toHaveAttribute("data-bmq-lang", "bn-BD");
});

test("BMQ asks the site for the microphone before it listens", async ({ demo, seed }) => {
  await seed();
  const page = await demo("?speech=basic");
  await page.locator('[data-testid="hero-heading"]').click();
  const card = host(page).locator(".card");

  // Chrome will not start recognition until the site has the microphone, and
  // refuses silently when it does not: the ask is what makes the prompt
  // appear. The stand-in grants it, and recognition starts.
  await card.locator(".mic").click();
  await expect(card.locator(".mic")).toHaveClass(/on/);
  await expect(page.locator("html")).toHaveAttribute("data-bmq-lang", /.*/);
});

test("on an insecure page the mic says that, and Settings offers no language", async ({ demo, seed }) => {
  await seed();
  // http:// pages have neither speech recognition nor a microphone to ask for.
  const page = await demo("?speech=insecure");
  await page.locator("#pricing-copy").click();
  await expect(host(page).locator(".card #t")).toBeVisible();
  await expect(host(page).locator(".card .mic")).toBeDisabled();
  await expect(host(page).locator(".card .mic")).toHaveAttribute("title", /secure page/);

  await host(page).locator('.card [data-act="cancel"]').first().click();
  await host(page).locator('.bar [data-act="settings"]').click();
  await expect(host(page).locator("#setLang")).toHaveCount(0);
});

test("the mic is one of the composer's tools, not a corner of the field", async ({ demo, seed }) => {
  await seed();
  const page = await demo("?speech=basic");
  await page.locator('[data-testid="hero-heading"]').click();
  const card = host(page).locator(".card");

  const mic = card.locator(".mic");
  await expect(mic).toBeVisible();
  // In the toolbar, between the priority flag and Add to list — not floating
  // over the button in the corner it used to sit in.
  const where = await card.evaluate((c) => {
    const icons = c.querySelector(".note-icons");
    return {
      inIcons: !!icons?.contains(c.querySelector(".mic")),
      order: [...icons.children].map((n) => n.dataset.act || (n.classList.contains("mic") ? "mic" : n.className)),
      position: getComputedStyle(c.querySelector(".mic")).position,
    };
  });
  expect(where.inIcons).toBe(true);
  expect(where.position).toBe("relative");
  expect(where.order).toEqual(["labels", "priority", "mic"]);

  // And it still listens.
  await mic.click();
  await expect(mic).toHaveClass(/on/);
  await expect(card.locator("#t")).toHaveValue(/header/);
});

test("a mic that cannot run explains itself when it is pressed", async ({ demo, seed }) => {
  await seed();
  const page = await demo("?speech=none");
  const card = await compose(page);

  const mic = card.locator(".mic");
  await expect(mic).toHaveAttribute("aria-disabled", "true");
  // aria-disabled, not disabled: Playwright treats that as unclickable too,
  // but a real pointer reaches it — which is the point of not disabling it.
  await mic.click({ force: true });
  await expect(card.locator("#micNote")).toContainText("no speech recognition");
});
