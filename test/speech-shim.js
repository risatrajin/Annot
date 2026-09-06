// Test-only. Copied into the build by test/build.mjs; never shipped.
//
// A scripted stand-in for Chrome's SpeechRecognition, loaded ahead of
// offscreen.js in the offscreen document — which is where recognition now
// runs. An offscreen document gets chrome.runtime and nothing else, so the
// scenario cannot be read from storage here: speech-scenario.js announces the
// page's ?speech= over messaging, and this listens for it.
//
//   ?speech=basic     interim words, then final phrases (the default)
//   ?speech=interim   interim words only — the grey state, held still
//   ?speech=none      no recognition in this Chrome at all
//   ?speech=ask       the microphone has never been asked for
//   ?speech=err-mic | err-none | err-net
//
// Every answer waits until a scenario has been heard, so a document created a
// moment ago is not answered from the default before the page has said which
// world it wanted. A page with no ?speech= at all never announces, and after a
// short wait gets the ordinary one.
(() => {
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
    "err-none": [[40, { e: "no-speech" }]],
    "err-net": [[40, { e: "network" }]],
  };

  let script = SCRIPTS.basic;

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

  /** Puts this scenario's world in place before offscreen.js looks at it. */
  function install(want) {
    script = SCRIPTS[want] || SCRIPTS.basic;

    if (want === "none") {
      delete self.SpeechRecognition;
      delete self.webkitSpeechRecognition;
    } else {
      self.SpeechRecognition = FakeSpeechRecognition;
      self.webkitSpeechRecognition = FakeSpeechRecognition;
    }

    // Headless has no microphone, and the extension origin has never been
    // asked for one, so both answers are scripted too. "ask" is the state
    // before permission.html has been through; "err-mic" is a refusal that
    // asking again would not change.
    const state = want === "ask" ? "prompt" : want === "err-mic" ? "denied" : "granted";
    navigator.permissions.query = (d) => (d?.name === "microphone"
      ? Promise.resolve({ state, onchange: null, addEventListener() {}, removeEventListener() {} })
      : Promise.reject(new TypeError("not scripted")));
    navigator.mediaDevices = navigator.mediaDevices || {};
    navigator.mediaDevices.getUserMedia = () => (state === "granted"
      ? Promise.resolve({ getTracks: () => [] })
      : Promise.reject(Object.assign(new Error("Permission denied"), { name: "NotAllowedError" })));
  }

  const add = chrome.runtime.onMessage.addListener.bind(chrome.runtime.onMessage);

  // What the page under review says it wants. It keeps saying it, so a
  // navigation to a second scenario is heard within a frame or two.
  let want = null;
  let heard;
  const announced = new Promise((resolve) => { heard = resolve; });
  add((msg) => {
    if (typeof msg?.bmqSpeech !== "string") return false;
    want = msg.bmqSpeech;
    heard();
    return false;
  });

  // Every page announces, so this is only ever the safety net for a document
  // created without one in front of it.
  const SETTLE_MS = 250;
  const ready = () => Promise.race([announced, new Promise((r) => setTimeout(r, SETTLE_MS))]);

  // offscreen.js registers its listener at load, before any scenario could
  // have been heard. Wrapping the registration is what holds each answer back
  // until the world it should answer from is in place.
  chrome.runtime.onMessage.addListener = (fn) => add((msg, sender, reply) => {
    if (msg?.to !== "offscreen") return fn(msg, sender, reply);
    ready().then(() => {
      install(want || "basic");
      fn(msg, sender, reply);
    });
    return true;
  });
})();
