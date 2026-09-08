// The two rules that matter to a codebase with no bundler and no types:
// a name that is not defined anywhere, and a name that is defined and never
// used. Both are how a file split goes wrong — a helper left behind in
// content.js is a ReferenceError at the moment a reviewer presses something,
// and the only thing that would otherwise catch it is the end-to-end suite.

const browser = {
  document: "readonly", window: "readonly", navigator: "readonly", location: "readonly",
  console: "readonly", setTimeout: "readonly", clearTimeout: "readonly",
  setInterval: "readonly", clearInterval: "readonly", requestAnimationFrame: "readonly",
  fetch: "readonly", Image: "readonly", Blob: "readonly", File: "readonly", FileReader: "readonly",
  URL: "readonly", URLSearchParams: "readonly", FormData: "readonly", AbortController: "readonly",
  CSS: "readonly", getComputedStyle: "readonly", DOMParser: "readonly", FontFace: "readonly",
  MutationObserver: "readonly", PerformanceObserver: "readonly", TextDecoder: "readonly",
  innerWidth: "readonly", innerHeight: "readonly", scrollX: "readonly", scrollY: "readonly",
  scrollTo: "readonly", history: "readonly", performance: "readonly", crypto: "readonly",
  Event: "readonly", CustomEvent: "readonly", MouseEvent: "readonly", KeyboardEvent: "readonly",
  ClipboardEvent: "readonly", DataTransfer: "readonly", Element: "readonly", Node: "readonly",
  btoa: "readonly", atob: "readonly", structuredClone: "readonly", queueMicrotask: "readonly",
  self: "readonly", globalThis: "readonly", chrome: "readonly",
  // The overlay listens on the page it is injected into, so these are the
  // window's own, reached bare.
  addEventListener: "readonly", removeEventListener: "readonly", dispatchEvent: "readonly",
  ResizeObserver: "readonly", IntersectionObserver: "readonly",
  TextEncoder: "readonly", DOMException: "readonly",
};

// What the extension's own files hand each other, through the isolated world.
const bmq = {
  BMQLoopsDefinition: "readonly", BMQAvatar: "readonly", CONFIG: "readonly",
};

export default [
  {
    files: ["extension/**/*.js"],
    languageOptions: {
      ecmaVersion: 2023,
      sourceType: "script",
      globals: { ...browser, ...bmq },
    },
    linterOptions: { reportUnusedDisableDirectives: true },
    rules: {
      "no-undef": "error",
      "no-unused-vars": ["error", { args: "none", caughtErrors: "none", ignoreRestSiblings: true }],
    },
  },
  {
    // The service worker and its adapters are modules, and the offscreen
    // document has chrome.runtime and a recogniser and nothing else.
    files: ["extension/background.js", "extension/destinations/*.js", "extension/writing.js"],
    languageOptions: { sourceType: "module" },
  },
  {
    // The offscreen document records; it is the only place with a recorder.
    files: ["extension/offscreen.js"],
    languageOptions: {
      globals: { ...browser, MediaRecorder: "readonly", MediaStream: "readonly" },
    },
  },
  {
    files: ["test/**/*.mjs", "test/**/*.js", "eslint.config.mjs"],
    languageOptions: {
      ecmaVersion: 2023,
      sourceType: "module",
      globals: { ...browser, process: "readonly", __dirname: "readonly", Buffer: "readonly" },
    },
    rules: {
      "no-undef": "error",
      "no-unused-vars": ["error", { args: "none", caughtErrors: "none", ignoreRestSiblings: true }],
    },
  },
  { ignores: ["extension/loops.js", "node_modules/**", "test-results/**", "playwright-report/**"] },
];
