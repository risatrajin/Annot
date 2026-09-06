// Test-only. Copied into the build by test/build.mjs; never shipped.
//
// The page side of the speech stand-in. Recognition runs in the offscreen
// document now, which has no query string of its own and no chrome.storage
// either — an offscreen document gets chrome.runtime and nothing else. So the
// scenario the test picked with ?speech= is announced from here, where the
// page is, and the stand-in over there listens for it.
//
// Announced on a loop rather than once: the document does not exist until the
// overlay first asks whether dictation works, so the first announcement has
// nobody to hear it, and a document that idles out and comes back has to be
// told again.
//
// Every page announces, including the ones that named no scenario: they get
// the ordinary working mic, and saying so is what keeps the stand-in from
// waiting on a page that was never going to speak.
(() => {
  const want = new URLSearchParams(location.search).get("speech") || "basic";
  const tell = () => chrome.runtime.sendMessage({ bmqSpeech: want }).catch(() => {});
  tell();
  setInterval(tell, 50);
})();
