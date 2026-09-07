// The microphone, one step away from the page.
//
// A content script inherits the prototype's origin, and most prototypes are
// served over http: no secure context, so getUserMedia is not there to call.
// This document is at chrome-extension://, which is always secure, and which
// was granted the microphone once by permission.html.
//
// Nothing here transcribes: it records, and hands the audio to background.js,
// which is the only file that may read the reviewer's API key. Nothing is
// written to disk and nothing outlives the recording.
//
// background.js is the only thing that talks to this document, and only ever
// with { to: "offscreen" }.

// A note is a sentence or two. The cap is what stops a mic left running by a
// closed laptop from turning into a ten-minute upload.
const MAX_MS = 120000;

let recorder = null;
let stream = null;
let chunks = [];
let capped = null;

/**
 * Whether this origin already has the microphone. "prompt" means nobody has
 * been asked yet — and an offscreen document has no window to ask in, so the
 * answer travels back as need-permission and permission.html does the asking.
 */
async function micState() {
  try {
    const status = await navigator.permissions.query({ name: "microphone" });
    return status.state; // "granted" | "prompt" | "denied"
  } catch {
    // No Permissions API for the microphone in this build: let getUserMedia
    // be the one that decides.
    return "granted";
  }
}

/** Everything the recording held, let go of. */
function tearDown() {
  clearTimeout(capped);
  capped = null;
  stream?.getTracks().forEach((t) => t.stop());
  stream = null;
  recorder = null;
}

async function start() {
  if (recorder) return { ok: true }; // already listening
  const state = await micState();
  if (state === "prompt") return { ok: false, code: "need-permission" };
  if (state === "denied") return { ok: false, code: "denied" };

  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  } catch (err) {
    const name = err?.name || "NotAllowedError";
    // Granted a moment ago and refused now means it was taken away, not that
    // nobody has been asked: asking again would open a tab that changes nothing.
    if (name === "NotAllowedError" || name === "SecurityError") return { ok: false, code: "denied" };
    return { ok: false, code: "mic", name };
  }

  chunks = [];
  try {
    recorder = new MediaRecorder(stream);
  } catch (err) {
    tearDown();
    return { ok: false, code: "mic", name: err?.name || "NotSupportedError" };
  }
  recorder.ondataavailable = (e) => { if (e.data?.size) chunks.push(e.data); };
  recorder.start();
  // The page is told, so its mic can stop pulsing at the same moment.
  capped = setTimeout(() => chrome.runtime.sendMessage({ from: "offscreen", type: "voice-capped" }).catch(() => {}), MAX_MS);
  return { ok: true };
}

/** Stops, and hands back what was said as base64 — a blob cannot cross a message. */
async function stop() {
  if (!recorder) return { ok: false, code: "idle" };
  const rec = recorder;
  const done = new Promise((resolve) => { rec.onstop = resolve; });
  try { rec.stop(); } catch { /* already stopping */ }
  await done;
  const type = rec.mimeType || "audio/webm";
  const blob = new Blob(chunks, { type });
  chunks = [];
  tearDown();
  if (!blob.size) return { ok: false, code: "silence" };

  const base64 = await new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(",")[1] || "");
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
  // The mime type carries codec parameters the providers do not want.
  return { ok: true, base64, mime: type.split(";")[0], bytes: blob.size };
}

chrome.runtime.onMessage.addListener((msg, _sender, reply) => {
  if (msg?.to !== "offscreen") return false;
  (async () => {
    switch (msg.type) {
      case "voice-start": return reply(await start());
      case "voice-stop": return reply(await stop());
      case "voice-cancel": { try { recorder?.stop(); } catch { /* fine */ } chunks = []; tearDown(); return reply({ ok: true }); }
      default: return reply({ ok: false, error: "unknown message" });
    }
  })().catch((err) => { tearDown(); reply({ ok: false, code: "mic", name: err?.name || "AbortError" }); });
  return true;
});
