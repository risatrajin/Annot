// The one time Annot asks for the microphone.
//
// Chrome grants the microphone per origin, and dictation now runs at the
// extension's own origin rather than the prototype's — so this is asked once,
// here, and never again on any site. An offscreen document has no window to
// put a prompt over, which is why the ask cannot happen there.

const ask = document.getElementById("ask");
const said = document.getElementById("said");

/** Every word on this page, out of `_locales`. See `t` in content.js. */
const t = (key, ...subs) => chrome.i18n.getMessage(key, subs.length ? subs.map(String) : undefined) || key;

// The page itself is markup, so its two sentences are written in here rather
// than in the HTML: one place a translation has to reach, not two.
document.title = t("permTitle");
document.querySelector("h1").textContent = t("permHeading");
ask.textContent = t("permAllow");
document.documentElement.lang = chrome.i18n.getUILanguage?.() || "en";

const DENIED = t("permRefused");
const REASONS = {
  NotAllowedError: DENIED,
  SecurityError: DENIED,
  NotFoundError: t("permNoMic"),
  DevicesNotFoundError: t("permNoMic"),
  NotReadableError: t("permInUse"),
};

ask.addEventListener("click", async () => {
  said.className = "";
  said.textContent = "";
  ask.disabled = true;
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    // The permission is the point; the audio is not. Nothing is recorded here.
    stream.getTracks().forEach((track) => track.stop());
    said.textContent = t("permGranted");
    // Closing a tab it did not open is not something a page may do, so this is
    // best effort: the line above is what the reviewer reads when it fails.
    setTimeout(() => window.close(), 600);
  } catch (err) {
    ask.disabled = false;
    said.className = "warn";
    said.textContent = REASONS[err?.name] || (err?.name ? t("permFailedNamed", err.name) : t("permFailed"));
  }
});
