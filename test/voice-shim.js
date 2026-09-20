// Test-only. Copied into the build by test/build.mjs; never shipped.
//
// A microphone that is not there. Headless Chrome has no audio input and no
// microphone permission to grant, so the offscreen document gets a scripted
// getUserMedia, a scripted permissions answer, and a MediaRecorder that
// "records" a fixed sentence as the audio's own bytes — which the fake
// provider then hands back as the transcript. That makes the whole round trip
// checkable without a microphone or a speech model anywhere in it.
//
// The scenario is announced by the page (speech-scenario.js), because an
// offscreen document gets chrome.runtime and nothing else — no chrome.storage.
(() => {
  const SAID = "The header is too big.";
  const add = chrome.runtime.onMessage.addListener.bind(chrome.runtime.onMessage);

  let want = "record";
  let heard;
  const announced = new Promise((resolve) => {
    heard = resolve;
  });
  add((msg) => {
    if (typeof msg?.annotVoice !== "string") return false;
    want = msg.annotVoice;
    heard();
    return false;
  });
  const SETTLE_MS = 250;
  const ready = () => Promise.race([announced, new Promise((r) => setTimeout(r, SETTLE_MS))]);

  class FakeMediaRecorder {
    constructor() {
      this.mimeType = "audio/webm;codecs=opus";
      this.state = "inactive";
    }
    start() {
      this.state = "recording";
      // Silence is a recording with nothing in it, which is a real outcome:
      // the mic was open and heard no one.
      const said = want === "silence" ? "" : SAID;
      setTimeout(() => this.ondataavailable?.({ data: new Blob([said], { type: this.mimeType }) }), 10);
    }
    // "slow" holds the stop open long enough for a test to land a keystroke
    // while the words are on their way back, which is a window too narrow to
    // hit reliably otherwise.
    stop() {
      this.state = "inactive";
      setTimeout(() => this.onstop?.(), want === "slow" ? 1200 : 20);
    }
  }

  function install() {
    const state = want === "ask" ? "prompt" : want === "denied" ? "denied" : "granted";
    navigator.permissions.query = (d) =>
      d?.name === "microphone"
        ? Promise.resolve({ state, onchange: null, addEventListener() {}, removeEventListener() {} })
        : Promise.reject(new TypeError("not scripted"));
    navigator.mediaDevices = navigator.mediaDevices || {};
    // A real MediaStream carrying a real tone, not a stub with getTracks on
    // it: the recorder now reads the level off this stream to move the bars
    // that stand in for the mic, and an object that is not a stream cannot be
    // read at all — which would leave the one thing the reviewer watches
    // untested.
    const tone = () => {
      const ctx = new AudioContext();
      const out = ctx.createMediaStreamDestination();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.frequency.value = 220;
      gain.gain.value = 0.5;
      osc.connect(gain).connect(out);
      osc.start();
      return out.stream;
    };
    navigator.mediaDevices.getUserMedia = () =>
      state === "granted"
        ? Promise.resolve(tone())
        : Promise.reject(Object.assign(new Error("Permission denied"), { name: "NotAllowedError" }));
    self.MediaRecorder = FakeMediaRecorder;
  }

  // offscreen.js registers its listener at load, before any scenario could
  // have been heard. Wrapping the registration holds each answer back until
  // the world it should answer from is in place.
  chrome.runtime.onMessage.addListener = (fn) =>
    add((msg, sender, reply) => {
      if (msg?.to !== "offscreen") return fn(msg, sender, reply);
      ready().then(() => {
        install();
        fn(msg, sender, reply);
      });
      return true;
    });
})();
