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
/** Every word a reviewer reads out of this file. See `t` in content.js. */
const t = (key, ...subs) => chrome.i18n.getMessage(key, subs.length ? subs.map(String) : undefined) || key;

const MAX_MS = 120000;

let recorder = null;
let stream = null;
let chunks = [];
let capped = null;
// A recording that hit the ceiling, closed off and waiting to be collected.
// The ceiling has to actually stop the microphone: a note nobody comes back
// for would otherwise hold it open until the document itself is closed.
let pending = null;
// The loudness of what is coming in, sent out while it records. A recorder
// that only says "on" is a recorder you cannot tell is hearing you; the
// stream is here and nowhere else, so the level has to start here too.
let meter = null;
let audio = null;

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
/**
 * How loud it is right now, about twenty times a second.
 *
 * `getByteTimeDomainData` rather than the frequency bins: what is wanted is
 * one number for "is this person talking", and the shape of the waveform is
 * exactly that. Sent as a message rather than drawn here, because the thing
 * that has to move is in the page's overlay and this document has no window.
 */
function listen(src) {
  try {
    audio = new AudioContext();
    const node = audio.createAnalyser();
    node.fftSize = 512;
    audio.createMediaStreamSource(src).connect(node);
    const buf = new Uint8Array(node.fftSize);
    meter = setInterval(() => {
      node.getByteTimeDomainData(buf);
      let sum = 0;
      for (const v of buf) sum += (v - 128) * (v - 128);
      const rms = Math.sqrt(sum / buf.length) / 128;
      chrome.runtime.sendMessage({ from: "offscreen", type: "voice-level", level: rms }).catch(() => {});
    }, 50);
  } catch {
    // No meter is a mic that records without moving, which is the old one.
  }
}

function tearDown() {
  clearTimeout(capped);
  capped = null;
  clearInterval(meter);
  meter = null;
  audio?.close().catch(() => {});
  audio = null;
  stream?.getTracks().forEach((track) => track.stop());
  stream = null;
  recorder = null;
}

/** Everything the finished recording is, as something a message can carry. */
async function packageUp(rec) {
  const type = rec.mimeType || "audio/webm";
  const blob = new Blob(chunks, { type });
  chunks = [];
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

/** Stops the recorder and waits for the last of the audio to arrive. */
async function closeOff(rec) {
  const done = new Promise((resolve) => {
    rec.onstop = resolve;
  });
  try {
    rec.stop();
  } catch {
    /* already stopping */
  }
  await done;
  return packageUp(rec);
}

async function start() {
  // One microphone, one recording. A second note asking for it would
  // otherwise be handed the first one's audio when it pressed stop.
  if (recorder) return { ok: false, code: "busy" };
  pending = null;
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
  recorder.ondataavailable = (e) => {
    if (e.data?.size) chunks.push(e.data);
  };
  recorder.start();
  listen(stream);
  capped = setTimeout(async () => {
    const rec = recorder;
    if (!rec) return;
    // Closed off, not thrown away: two minutes of a note is still the note.
    pending = await closeOff(rec);
    tearDown();
    chrome.runtime.sendMessage({ from: "offscreen", type: "voice-capped" }).catch(() => {});
  }, MAX_MS);
  return { ok: true };
}

/** Hands back what was said as base64 — a blob cannot cross a message. */
async function stopRecording() {
  // A recording the ceiling already closed off is collected as it stands.
  if (pending) {
    const out = pending;
    pending = null;
    return out;
  }
  if (!recorder) return { ok: false, code: "idle" };
  const rec = recorder;
  const out = await closeOff(rec);
  tearDown();
  return out;
}

chrome.runtime.onMessage.addListener((msg, sender, reply) => {
  // The same guard the worker keeps, for the same reason: there is no
  // `externally_connectable`, so nothing outside Annot can reach this today,
  // and this is what keeps that true if one is ever added. It matters more
  // here than anywhere — this is the document that holds the microphone.
  if (sender.id !== chrome.runtime.id) return false;
  if (msg?.to !== "offscreen") return false;
  (async () => {
    switch (msg.type) {
      case "voice-start":
        return reply(await start());
      case "voice-stop":
        return reply(await stopRecording());
      case "voice-cancel": {
        try {
          recorder?.stop();
        } catch {
          /* fine */
        }
        chunks = [];
        pending = null;
        tearDown();
        return reply({ ok: true });
      }
      // What the idle timer asks before it closes this document: a recording
      // sends nothing while it runs, and quiet is not the same as finished.
      case "voice-state":
        // `mic` so Settings can ask for the microphone when Dictation is
        // switched on, rather than leaving it to the first press mid-note.
        return micState().then((mic) => reply({ ok: true, recording: !!recorder, mic }));
      default:
        return reply({
          ok: false,
          error: t("micUnknownMessage", msg.type),
        });
    }
  })().catch((err) => {
    tearDown();
    reply({ ok: false, code: "mic", name: err?.name || "AbortError" });
  });
  return true;
});
