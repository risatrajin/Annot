// Test-only. Copied into the build by test/build.mjs; never shipped.
//
// The page half of the microphone stand-in. The recording happens in the
// offscreen document, which gets chrome.runtime and nothing else — no
// chrome.storage — so the page announces its ?voice= over messaging, on a
// loop, because the document does not exist until the first press.
(() => {
  const want = new URLSearchParams(location.search).get("voice") || "record";
  const tell = () => chrome.runtime.sendMessage({ annotVoice: want }).catch(() => {});
  tell();
  setInterval(tell, 50);
})();
