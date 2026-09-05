// Test-only. Copied into the build by test/build.mjs; never shipped.
//
// Makes a chrome.* call fail the way Chrome does, so the overlay's own error
// paths can be driven. The page asks for the fault by query string:
//
//   ?fail=notes   chrome.storage.local.set refuses to write notes
(() => {
  const want = new URLSearchParams(location.search).get("fail");
  if (!want) return;

  if (want === "notes") {
    const real = chrome.storage.local.set.bind(chrome.storage.local);
    chrome.storage.local.set = (values, cb) => {
      if (Object.keys(values || {}).some((k) => k.startsWith("notes:"))) {
        const err = new Error("QUOTA_BYTES quota exceeded");
        if (cb) { cb(); return; }
        return Promise.reject(err);
      }
      return real(values, cb);
    };
  }
})();
