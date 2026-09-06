// Dictation, one step away from the page.
//
// Chrome's SpeechRecognition needs a secure context and a microphone the
// origin has been granted. A content script has neither on an http prototype —
// which is most of them — so recognition runs here instead, in an offscreen
// document at chrome-extension://, where the context is always secure and the
// microphone was granted once by permission.html.
//
// BMQ makes no call and keeps no audio: the browser does the listening and
// hands back words. On desktop Chrome that listening happens at Google's
// speech service, which docs/PRIVACY.md says plainly.
//
// background.js is the only thing that talks to this document, and only ever
// with { to: "offscreen" }. Words go back the other way as speech-event.

const Recogniser = () => self.SpeechRecognition || self.webkitSpeechRecognition || null;

let rec = null;

const emit = (event) => chrome.runtime.sendMessage({ from: "offscreen", type: "speech-event", ...event }).catch(() => {});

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

/**
 * Chrome will not start recognition until the origin has the microphone, and
 * refuses silently with "not-allowed" when it does not. Opening it first is
 * what makes a refusal explainable.
 */
async function openMic() {
  if (!navigator.mediaDevices?.getUserMedia) return { ok: true }; // let recognition try
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    stream.getTracks().forEach((t) => t.stop());
    return { ok: true };
  } catch (err) {
    return { ok: false, name: err?.name || "NotAllowedError" };
  }
}

async function start(lang) {
  const Rec = Recogniser();
  if (!Rec) return { ok: false, code: "unavailable" };

  const state = await micState();
  if (state === "prompt") return { ok: false, code: "need-permission" };
  if (state === "denied") return { ok: false, code: "denied" };

  const mic = await openMic();
  if (!mic.ok) {
    // Granted a moment ago and refused now means it was taken away, not that
    // nobody has been asked: asking again would open a tab that changes nothing.
    if (mic.name === "NotAllowedError" || mic.name === "SecurityError") return { ok: false, code: "denied" };
    return { ok: false, code: "mic", name: mic.name };
  }

  stop();
  try {
    const r = new Rec();
    r.continuous = true;
    r.interimResults = true;
    r.lang = lang || "en-US";
    r.onstart = () => emit({ event: "start" });
    // The page renders interim words in grey and settled ones in ink, so the
    // split is made here rather than shipping the whole result list across.
    r.onresult = (e) => {
      let interim = "";
      const finals = [];
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const result = e.results[i];
        if (result.isFinal) finals.push(result[0].transcript);
        else interim += result[0].transcript;
      }
      emit({ event: "result", finals, interim });
    };
    // "aborted" is what a stop of our own looks like; it is not a fault.
    r.onerror = (e) => { if (e.error !== "aborted") emit({ event: "error", error: e.error }); };
    r.onend = () => { rec = null; emit({ event: "end" }); };
    r.start();
    rec = r;
    return { ok: true };
  } catch (err) {
    rec = null;
    return { ok: false, code: "mic", name: err?.name || "AbortError" };
  }
}

function stop() {
  if (!rec) return;
  try { rec.stop(); } catch { /* already ending */ }
}

chrome.runtime.onMessage.addListener((msg, _sender, reply) => {
  if (msg?.to !== "offscreen") return false;
  (async () => {
    switch (msg.type) {
      case "speech-available": return reply({ ok: true, available: !!Recogniser() });
      case "speech-start": return reply(await start(msg.lang));
      case "speech-stop": { stop(); return reply({ ok: true }); }
      default: return reply({ ok: false, error: "unknown message" });
    }
  })().catch((err) => reply({ ok: false, code: "mic", name: err?.name || "AbortError" }));
  return true;
});
