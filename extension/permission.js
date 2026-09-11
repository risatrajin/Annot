// The one time Annot asks for the microphone.
//
// Chrome grants the microphone per origin, and dictation now runs at the
// extension's own origin rather than the prototype's — so this is asked once,
// here, and never again on any site. An offscreen document has no window to
// put a prompt over, which is why the ask cannot happen there.

const ask = document.getElementById("ask");
const said = document.getElementById("said");

const DENIED =
  "Chrome refused. Open chrome://extensions → Annot → Details → Site settings → Microphone and set it to Allow.";
const REASONS = {
  NotAllowedError: DENIED,
  SecurityError: DENIED,
  NotFoundError: "No microphone found. Connect one, then press the button again.",
  DevicesNotFoundError: "No microphone found. Connect one, then press the button again.",
  NotReadableError: "Something else is using the microphone. Close it, then press the button again.",
};

ask.addEventListener("click", async () => {
  said.className = "";
  said.textContent = "";
  ask.disabled = true;
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    // The permission is the point; the audio is not. Nothing is recorded here.
    stream.getTracks().forEach((t) => t.stop());
    said.textContent = "Granted. You can close this tab and press the mic again.";
    // Closing a tab it did not open is not something a page may do, so this is
    // best effort: the line above is what the reviewer reads when it fails.
    setTimeout(() => window.close(), 600);
  } catch (err) {
    ask.disabled = false;
    said.className = "warn";
    said.textContent =
      REASONS[err?.name] ||
      `Chrome would not open the microphone${err?.name ? ` (${err.name})` : ""}. Check that a microphone is plugged in and that this browser is allowed to use it, then press the button again.`;
  }
});
