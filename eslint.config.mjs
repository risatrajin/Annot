// ESLint's own recommended set, plus the two rules that matter most to a
// codebase with no bundler and no types: a name that is not defined anywhere,
// and a name that is defined and never used. Both are how a file split goes
// wrong — a helper left behind in one file is a ReferenceError at the moment a
// reviewer presses something, and the only other thing that would catch it is
// the end-to-end suite.
//
// Globals come from the `globals` package rather than a hand-written list, so
// a browser API nobody thought of is not a false "not defined".

import js from "@eslint/js";
import globals from "globals";

/** The overlay listens on the page it is injected into, so window's own are reached bare. */
const overlay = {
  ...globals.browser,
  ...globals.webextensions,
};

export default [
  js.configs.recommended,
  {
    files: ["extension/**/*.js"],
    languageOptions: {
      ecmaVersion: 2023,
      sourceType: "script",
      globals: {
        ...overlay,
        // What the extension's own files hand each other through the isolated
        // world, and what the test build merges into background.js.
        AnnotLoopsDefinition: "readonly",
        AnnotAvatar: "readonly",
        AnnotStyles: "readonly",
        AnnotAnchor: "readonly",
        AnnotDictation: "readonly",
        CONFIG: "readonly",
      },
    },
    linterOptions: { reportUnusedDisableDirectives: "error" },
    rules: {
      "no-undef": "error",
      "no-unused-vars": ["error", { args: "none", caughtErrors: "none", ignoreRestSiblings: true }],
      // An empty catch is a decision not to handle something; it has to say so
      // in words, which `allowEmptyCatch: false` forces by rejecting the empty
      // block outright. Every one in this codebase carries a comment.
      "no-empty": ["error", { allowEmptyCatch: false }],
      "no-console": "error",
      "no-debugger": "error",
      "no-alert": "error",
      eqeqeq: ["error", "smart"],
      "prefer-const": "error",
      "no-var": "error",
    },
  },
  {
    // The service worker and its adapters are modules.
    files: ["extension/background.js", "extension/destinations/*.js", "extension/writing.js"],
    languageOptions: { sourceType: "module" },
  },
  {
    // The offscreen document has chrome.runtime, a recorder, and nothing else.
    files: ["extension/offscreen.js"],
    languageOptions: { globals: { ...overlay, MediaRecorder: "readonly", MediaStream: "readonly" } },
  },
  {
    files: ["test/**/*.mjs", "test/**/*.js", "scripts/**/*.mjs", "*.mjs"],
    languageOptions: {
      ecmaVersion: 2023,
      sourceType: "module",
      globals: { ...overlay, ...globals.node },
    },
    rules: {
      "no-undef": "error",
      "no-unused-vars": ["error", { args: "none", caughtErrors: "none", ignoreRestSiblings: true }],
      "no-empty": ["error", { allowEmptyCatch: false }],
      // `async ({}, use) => ...` is how Playwright declares a fixture that
      // depends on nothing. The empty pattern is the API, not an oversight.
      "no-empty-pattern": "off",
      // The test build's shims run in the page, and a script there says things
      // out loud on purpose; the suite's own scripts report what they found.
      "no-console": "off",
      eqeqeq: ["error", "smart"],
      "prefer-const": "error",
      "no-var": "error",
    },
  },
  {
    // Generated data, vendored under CC0: not ours to restyle.
    ignores: ["extension/loops.js", "node_modules/**", "test-results/**", "playwright-report/**"],
  },
];
