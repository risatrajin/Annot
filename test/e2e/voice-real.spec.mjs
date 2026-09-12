// The microphone itself. Every other voice test replaces `getUserMedia` and
// `MediaRecorder` in the offscreen document with a stand-in, because headless
// Chrome has no audio input — which leaves the one part that actually records
// untested, and that is the part a reviewer says is broken.
//
// So this spec builds the extension *without* that stand-in and gives Chrome a
// fake capture device fed from a real .wav file. What runs is the shipped
// offscreen document: the real permission query, the real getUserMedia, the
// real MediaRecorder, the real packaging into base64, and the real multipart
// upload. The fake provider answers a fixed sentence, because there is no
// speech model in here — what is proved is that a recording was made, closed
// off and sent.

import { test as base, expect, chromium } from "@playwright/test";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { createFakeAsana, PAT, AI_KEY, HEARD } from "../fake-asana.mjs";
import { buildExtension } from "../build.mjs";

const SHIM_SOURCE = fileURLToPath(new URL("../shim/shim.js", import.meta.url));

/** A second of quiet, as a 16-bit mono wav — what Chrome will "hear". */
async function silenceWav(path, seconds = 3, rate = 16000) {
  const samples = seconds * rate;
  const buf = Buffer.alloc(44 + samples * 2);
  buf.write("RIFF", 0);
  buf.writeUInt32LE(36 + samples * 2, 4);
  buf.write("WAVE", 8);
  buf.write("fmt ", 12);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20); // PCM
  buf.writeUInt16LE(1, 22); // mono
  buf.writeUInt32LE(rate, 24);
  buf.writeUInt32LE(rate * 2, 28);
  buf.writeUInt16LE(2, 32);
  buf.writeUInt16LE(16, 34);
  buf.write("data", 36);
  buf.writeUInt32LE(samples * 2, 40);
  // A quiet tone rather than digital silence: a recorder given nothing at all
  // can legitimately produce an empty blob, and that is a different test.
  for (let i = 0; i < samples; i++)
    buf.writeInt16LE(Math.round(Math.sin((i / rate) * 2 * Math.PI * 440) * 6000), 44 + i * 2);
  await writeFile(path, buf);
  return path;
}

const test = base.extend({
  world: async ({}, use) => {
    const fake = createFakeAsana();
    const info = await fake.listen(0);
    Object.assign(fake, info);
    const built = await buildExtension(
      {
        backoffMs: 60,
        maxBackoffMs: 240,
        destinations: { asana: { apiBase: fake.apiBase } },
        writing: Object.fromEntries(
          ["anthropic", "openai", "google", "groq", "mistral", "kimi", "deepseek"].map((id) => [
            id,
            { apiBase: `${fake.url}/ai/v1`, model: "test-model", hearModel: "test-hear-model" },
          ]),
        ),
      },
      // No offscreen stand-in: the microphone here is Chrome's own.
      { adapters: [{ id: "shim", source: SHIM_SOURCE }] },
    );
    const dir = await mkdtemp(join(tmpdir(), "annot-mic-"));
    const wav = await silenceWav(join(dir, "voice.wav"));
    const profile = await mkdtemp(join(tmpdir(), "annot-mic-profile-"));
    const context = await chromium.launchPersistentContext(profile, {
      ...(process.env.ANNOT_CHROMIUM ? { executablePath: process.env.ANNOT_CHROMIUM } : { channel: "chromium" }),
      headless: true,
      args: [
        `--disable-extensions-except=${built.dir}`,
        `--load-extension=${built.dir}`,
        // A capture device that is not there, playing a file that is.
        "--use-fake-device-for-media-stream",
        "--use-fake-ui-for-media-stream",
        `--use-file-for-fake-audio-capture=${wav}%noloop`,
      ],
    });
    let [sw] = context.serviceWorkers();
    if (!sw) sw = await context.waitForEvent("serviceworker");
    await use({ fake, context, worker: sw });
    await context.close();
    await built.cleanup();
    await fake.close();
    await rm(profile, { recursive: true, force: true });
    await rm(dir, { recursive: true, force: true });
  },
});

test("the real microphone records a note, and the words come back", async ({ world }) => {
  const { fake, context, worker } = world;
  await worker.evaluate(
    async ({ url, pat, key }) => {
      await chrome.storage.sync.clear();
      await chrome.storage.local.clear();
      await chrome.storage.sync.set({
        destination: { kind: "asana", auth: { method: "pat", token: pat }, container: { id: "700", name: "P" } },
        me: { id: "42", name: "Test Reviewer" },
        prefs: { writing: { mode: "key", provider: "openai", key } },
      });
      await chrome.storage.local.set({ activeOrigins: [url], annotDebug: true, hints: { tour: 1 } });
    },
    { url: fake.url, pat: PAT, key: AI_KEY },
  );

  const page = context.pages()[0] ?? (await context.newPage());
  await page.goto(fake.demoUrl);
  const host = page.locator("#annot-host");
  await host.locator(".bar").waitFor();

  await page.locator('[data-testid="hero-heading"]').click();
  const card = host.locator(".card.compose");
  await expect(card.locator("#t")).toBeVisible();

  // The mic is here because the key can hear.
  const mic = card.locator(".mic");
  await expect(mic).toHaveCount(1);

  await mic.click();
  // Chrome's fake device needs no permission prompt, so this is the shipped
  // path end to end: an offscreen document, getUserMedia, MediaRecorder.
  await expect(mic).toHaveClass(/on/, { timeout: 15_000 });
  // Whether the offscreen document shows up in `getContexts` from inside the
  // service worker is Chrome's business and varies; what it did is what the
  // multipart upload at the end proves.

  await page.waitForTimeout(1500); // something to record
  await mic.click();

  // This is the assertion that matters: the fake answers HEARD only for a part
  // it could not read as text — a real container with real frames in it. The
  // stand-in every other voice test uses records the words as the audio's own
  // bytes, and would come back as those words instead.
  await expect(card.locator("#t")).toHaveValue(HEARD, { timeout: 20_000 });

  // And it went up as one multipart upload with a recording in it. The floor
  // is low on purpose: how many frames a second and a half of the fake capture
  // device yields is the machine's business, and a loaded one yields fewer.
  // A WebM header on its own is a couple of hundred bytes.
  const sent = fake.state.calls.filter((c) => c.path === "/ai/v1/audio/transcriptions");
  expect(sent).toHaveLength(1);
  expect(sent[0].bytes).toBeGreaterThan(300);
});
