// Test-only. Copied into the build by test/build.mjs; never shipped.
//
// A scripted stand-in for Chrome's SpeechRecognition, in the extension's own
// isolated world (which is where content.js looks for it). The scenario comes
// from the page's query string, so a test picks one by navigating:
//
//   ?speech=basic    interim words, then final phrases
//   ?speech=interim  interim words only — the grey state, held still
//   ?speech=none     no recognition in this browser at all
//   ?speech=err-mic | err-none | err-net
(() => {
  const want = new URLSearchParams(location.search).get("speech");
  if (!want) return;

  if (want === "insecure") {
    // What an http:// page looks like from in here: no secure context, so no
    // speech recognition and no microphone either.
    try { Object.defineProperty(window, "isSecureContext", { value: false, configurable: true }); } catch { /* older Chrome */ }
    return;
  }

  if (want === "none") {
    delete window.SpeechRecognition;
    delete window.webkitSpeechRecognition;
    return;
  }

  // [delay after the previous step, what to emit]. i = interim, f = final,
  // e = an error code.
  const SCRIPTS = {
    interim: [[80, { i: "the" }], [120, { i: "the header" }], [120, { i: "the header is too big" }]],
    basic: [
      [80, { i: "the header" }],
      [80, { i: "the header is too" }],
      [80, { f: "the header is too big." }],
      [80, { i: "and the" }],
      [80, { f: "and the button is hidden." }],
    ],
    "err-mic": [[40, { e: "not-allowed" }]],
    "err-none": [[40, { e: "no-speech" }]],
    "err-net": [[40, { e: "network" }]],
  };
  const script = SCRIPTS[want] || SCRIPTS.basic;

  class FakeSpeechRecognition {
    constructor() {
      this.lang = "";
      this.continuous = false;
      this.interimResults = false;
      this.timers = [];
      this.running = false;
    }

    start() {
      if (this.running) throw new DOMException("already started", "InvalidStateError");
      this.running = true;
      // A seam for the tests: the DOM is the one thing both worlds can read,
      // so the language this was started with is written there.
      document.documentElement.setAttribute("data-bmq-lang", this.lang || "");
      this.onstart?.(new Event("start"));
      let at = 0;
      for (const [delay, step] of script) {
        at += delay;
        this.timers.push(setTimeout(() => {
          if (!this.running) return;
          if (step.e) { this.onerror?.({ error: step.e, message: "" }); this.stop(); return; }
          const alt = { transcript: step.i ?? step.f, confidence: 0.9 };
          const result = { 0: alt, length: 1, isFinal: !!step.f, item: () => alt };
          this.onresult?.({ resultIndex: 0, results: { 0: result, length: 1, item: () => result } });
        }, at));
      }
    }

    stop() { this.finish(); }
    abort() { this.finish(); }

    finish() {
      if (!this.running) return;
      this.running = false;
      this.timers.forEach(clearTimeout);
      this.timers = [];
      this.onend?.(new Event("end"));
    }

    addEventListener() {}
    removeEventListener() {}
  }

  // BMQ asks the site for the microphone before it starts listening, which is
  // what makes Chrome's prompt appear. Headless has no microphone, so the
  // stand-in answers that question too: granted, unless the scenario is the
  // blocked one.
  const blocked = want === "err-mic";
  navigator.mediaDevices = navigator.mediaDevices || {};
  navigator.mediaDevices.getUserMedia = () => (blocked
    ? Promise.reject(Object.assign(new Error("Permission denied"), { name: "NotAllowedError" }))
    : Promise.resolve({ getTracks: () => [] }));

  window.SpeechRecognition = FakeSpeechRecognition;
  window.webkitSpeechRecognition = FakeSpeechRecognition;
})();
