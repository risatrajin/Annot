// Test-only. Copied into the build by test/build.mjs; never shipped.
//
// Makes a chrome.* call fail the way Chrome does, so the overlay's own error
// paths can be driven. The page asks for the fault by query string:
//
//   ?fail=notes        chrome.storage.local.set refuses to write notes
//   ?fail=read-notes   chrome.storage.local.get refuses to read them back
//   ?fail=hints        chrome.storage.local.set refuses to write `hints`
//   ?fail=capture      the screenshot is refused, the way Chrome refuses one
(() => {
  const want = new URLSearchParams(location.search).get("fail");
  if (!want) return;

  if (want === "capture") {
    const real = chrome.runtime.sendMessage.bind(chrome.runtime);
    chrome.runtime.sendMessage = (msg, cb) => {
      if (msg && msg.type === "capture") {
        const refused = { ok: false, error: "Chrome would not photograph this tab." };
        if (cb) {
          cb(refused);
          return;
        }
        return Promise.resolve(refused);
      }
      return real(msg, cb);
    };
  }

  if (want === "read-notes") {
    const real = chrome.storage.local.get.bind(chrome.storage.local);
    chrome.storage.local.get = (keys, cb) => {
      const asked = typeof keys === "string" ? [keys] : Array.isArray(keys) ? keys : Object.keys(keys || {});
      if (asked.some((k) => String(k).startsWith("notes:"))) {
        const err = new Error("Storage is unavailable");
        if (cb) {
          cb();
          return;
        }
        return Promise.reject(err);
      }
      return real(keys, cb);
    };
  }

  if (want === "hints") {
    const real = chrome.storage.local.set.bind(chrome.storage.local);
    chrome.storage.local.set = (values, cb) => {
      if (Object.keys(values || {}).includes("hints")) {
        const err = new Error("QUOTA_BYTES quota exceeded");
        if (cb) {
          cb();
          return;
        }
        return Promise.reject(err);
      }
      return real(values, cb);
    };
  }

  if (want === "notes") {
    const real = chrome.storage.local.set.bind(chrome.storage.local);
    chrome.storage.local.set = (values, cb) => {
      if (Object.keys(values || {}).some((k) => k.startsWith("notes:"))) {
        const err = new Error("QUOTA_BYTES quota exceeded");
        if (cb) {
          cb();
          return;
        }
        return Promise.reject(err);
      }
      return real(values, cb);
    };
  }
})();
