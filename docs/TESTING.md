# Testing Annot without touching real Asana

The suite lives in `test/` and never talks to Asana. It loads the real
extension into a headless Chromium against a fake Asana server, and asserts on
the exact HTTP calls that server received.

```bash
npm install
npx playwright install chromium   # once
npm test                          # whole suite, ~58 s
npx playwright test test/e2e/flow.spec.mjs   # one file
npm run fake-asana                # serve the fake by hand on :8787 and poke at it
```

Run it before every commit.

## The pieces

| File | What it is |
| --- | --- |
| `test/fake-asana.mjs` | Node HTTP server: the Asana REST endpoints `background.js` calls, the OAuth authorize/token endpoints, a static prototype page at `/demo/`, and a `/__test/*` control plane, `?noframe=1` on the demo page for the X-Frame-Options case. Records every request. Rejects anything without a known `Authorization: Bearer` token. |
| `test/build.mjs` | Copies `extension/` to a temp dir and rewrites the `// --- annot:config ---` block in `background.js` so the copy points at the fake server. The real source is never modified. |
| `test/fixtures.mjs` | Playwright fixtures: fake server + built extension per worker, a fresh Chrome profile per test, `seed()` for `chrome.storage`, `demo()` for the prototype page. |
| `test/demo/index.html` | The prototype under review. Stable ids and `data-testid`s, a tall section so scrolling can be tested, an iframe of itself so embedded prototypes can be tested, and `#closing-copy` below it — out of sight until you scroll, which is what a retake has to handle. |
| The fake also answers `/ai/v1/messages`, shaped like Anthropic's, so the writing-help key path is exercised without a real account. |  |
| `test/fault-shim.js` | A test-only content script that makes a `chrome.*` call fail the way Chrome does, chosen by query string (`?fail=notes` refuses to write notes). It is how the overlay's own error paths are driven. |
| `test/shim/shim.js` | A second destination adapter that exists only in test builds. It speaks a deliberately un-Asana-like protocol, so the contract suite can prove `background.js` holds nothing Asana-specific. |
| `test/e2e/*.spec.mjs` | The specs. |

## How it hangs together

1. **Fake Asana** starts on a random port. `PAT` (`1/test-personal-access-token`)
   is pre-registered; OAuth issues its own access and refresh tokens.
2. **Test build**: `buildExtension()` deep-merges the fake's URLs into the
   shipped `CONFIG`, and copies `test/shim/shim.js` into `destinations/` as a
   second adapter, registered the same way a real one would be.
3. **Chromium** runs at `deviceScaleFactor: 2`, like the machines Annot is used
   on. Rendering faults that only appear at 2x — soft edges, a seam down a
   join — are invisible at 1x, which is how a stray 1px border on the bar went
   unnoticed. It is launched with `chromium.launchPersistentContext(profile, {
   channel: "chromium", headless: true, args: ["--disable-extensions-except=…",
   "--load-extension=…"] })`. `channel: "chromium"` selects the new headless
   mode — the old one cannot load extensions. The service worker comes from
   `context.serviceWorkers()[0]` (or the `serviceworker` event), and
   `chrome.storage` is seeded from inside it.
4. **The overlay** lives in a shadow root that is `closed` in production. Tests
   seed `local.annotDebug = true`, which opens it, so ordinary Playwright
   selectors reach inside: `page.locator("#annot-host").locator(".fab")`.

## Control plane

The fake exposes these for tests that need to bend reality:

| Route | Effect |
| --- | --- |
| `GET /__test/calls` | Every request seen, in order, with body/query/multipart parts. |
| `DELETE /__test/calls` | Clear the log. |
| `GET /__test/state` | Tasks, tags, and attachments created so far. |
| `POST /__test/fail` | Script a failure: `{ method?, path, status, times, retryAfter? }`. Used for the 429/5xx retry and resumable-send tests. |
| `POST /__test/token-ttl` | Set `expires_in` on issued OAuth tokens, to force a refresh. |
| `POST /__test/reset` | Clear everything. |

In-process tests reach the same state directly through the `fake` fixture
(`fake.state.calls`, `fake.state.tasks`, …), which is faster than HTTP.

## What is covered

- `flow.spec.mjs` — hover, click, compose, two notes, send, per-call assertions
  on order (parent task → subtask → tag → multipart attachment), report tab.
  Also: nothing is sent before Send is pressed.
- `avatar.spec.mjs` — the same name always draws the same avatar and two names
  do not collide, every avatar is two tones from the design system and readable
  against itself, each of the nine cells turns on its own, neither the
  animating nor the blending variants are used, ids are unique per avatar, the modal previews it as you type, a note's detail card carries
  its author's, and nothing is fetched from anywhere to draw one.
- `settings.spec.mjs` — a picture round-tripping through sync and surviving a
  reload, a name reaching the bar, panel and a note, the API key stored but
  absent from `settings()`, Test making one keyed call and reporting a bad key,
  the built-in path saying so when this Chrome has none, Tidy offering a
  rewrite rather than applying one, auto-send making Report also send, and the
  report preferences changing the report.
- `firstrun.spec.mjs` — the name modal: it appears on the first review, saves
  through background.js, submits on Enter, and is never shown again once a name
  exists.
- `bar.spec.mjs` — the toolbar button switching review on with no popup, the
  bar's name, avatar and note count, the Browse/Feedback switch, the count
  opening the panel, and the settings modal: rename, where notes go, Esc, and
  disconnect keeping the reviewer, the bundled font loading without a request
  leaving the extension, cap-height alignment, and renaming in place from the
  bar, the desktop/mobile switch reflowing the page and undoing itself
  cleanly, and the toolbar button opening and closing the bar through the real
  chrome.action handler.
- `auth.spec.mjs` — the OAuth round trip through `launchWebAuthFlow` (PKCE
  challenge and verifier are both asserted), proactive refresh of an expired
  access token, 401 → refresh → retry, a dead refresh token disconnecting with
  a readable message, migration of a 0.1.0 `token`, revoke on disconnect, and
  that `settings` never hands the credential out of `background.js`.
- `resilience.spec.mjs` — 429 with `Retry-After` waited out, 5xx retried with a
  growing backoff, one failing note not stranding the rest of the batch,
  pressing Send again finishing the batch without duplicating a subtask, a
  subtask whose answer never reached the tab not being created twice, a note
  counted as sent when only its screenshot upload failed, and attachments
  arriving paced apart.
- `voice.spec.mjs` — dictation. With a key that can hear: the mic recording on
  a press and writing what was said into the note after whatever was typed, the
  audio reaching the provider's own transcription endpoint with the key, a
  recording nobody spoke into saying so without losing what was typed, the
  first press opening Annot's permission tab, a microphone taken away pointing at
  where to give it back, Escape throwing a recording away rather than spending
  a transcription on it, every provider being offered with the ones that can
  hear marked, Groq recording the same way OpenAI does, and Kimi tidying
  without listening. Then the ways a reviewer could speak and get nothing:
  Add pressed mid-sentence writing the words down first, a recording counting
  as unsaved work against a close and a route change, Escape not closing the
  card while words are in flight (`?voice=slow` holds that window open), a
  second note being refused the microphone rather than handed the first one's
  audio, the mic's state being announced and not only shown, dictation
  stopping at the field's own limit, and a key added in another tab reaching
  this one. Without one, dictation is the machine's own: the first
  composer of all saying how to dictate unprompted and never saying it again,
  the mic putting the caret in the field and writing the line for this
  platform (all three checked by feeding the chooser each one), the first press
  opening the card that asks which shortcut is the reviewer's and the mic going
  straight to the field once it knows, the shortcut being correctable from that
  card, from the line under the field and in Settings, keys none of the presets
  covers being typed in and read back, the keys appearing as caps — one per
  press, typed ones included — while staying hidden from a screen reader that
  the words are written for, "Got it" settling the question even when nothing
  was touched, a synced choice this platform cannot offer counting as
  unanswered, the line
  going on typing and after six seconds, dictated text — simulated as the
  input event the OS actually fires — reaching the draft inside the shadow
  root and saving as the note, Cmd/Ctrl+Enter still submitting it, the editor
  having the same mic without the first-time line, and the manifest carrying
  no microphone permission of any kind.
- `routes.spec.mjs` — single-page prototypes: a pushState change taking the
  old screen's markers away and bringing them back on the way back, hash and
  query routes counting as screens of their own, a note keeping the screen it
  was written on when the app routes away mid-sentence, and the report's
  sections following the same idea. Then embedded prototypes — including a
  cover that follows its frame when the page resizes it — the cover over
  an iframe, its link, a note about the frame, and the cover stepping aside in
  Browse — and a marker whose element has gone being drawn as approximate.
- `devices.spec.mjs` — the device wall: one frame per device at its exact
  size, the frames being real viewports (the page inside reports the device's
  own width), fit and fixed zoom scaling both the frame and the room it takes,
  closing on Escape and on ✕, a page served with X-Frame-Options saying so in
  every cell, the bar staying in front of the wall, a note written inside a
  frame carrying its device and keeping its marker on that device (scrolling
  with the frame, and handed back to the page when the wall closes), the header's dropdown choosing which devices are
  shown (and remembering it), the dropdown staying open across several
  switches and closing on its ✕ or a click outside, a device being animated on
  and off the wall, and desktop/mobile closing and opening the wall.
- `bar.spec.mjs` also covers the bar's ✕ switching review off (and refusing to
  while a note is half-written), the count reading beside the notes glyph inside the mode plate, the icons
  filling in when they are on, and the mobile widths — the picker over the bar, the
  page narrowing to the chosen one, the choice being remembered, a note
  recording the width it was written at — and two mounts at once making one bar — a start
  message arriving while the content script is still mounting itself.
- `tabs.spec.mjs` — two tabs on the same prototype: a note written in one
  appears in the other, neither saves over the other, resolving/editing/
  removing all carry across (closing a card whose note has gone), and an undo
  keeps what the other tab wrote meanwhile.
- `keeps.spec.mjs` — nothing written is thrown away: a click elsewhere keeps
  a written composer, Escape and ✕ ask first (and do not ask on an empty one),
  a label or priority counts as work, the empty-title message, undo for
  Remove, emptying the list by ticking it, the grip dragging the card (and refusing to drag it
  off the screen), editing a note after the fact (including an edit in
  progress surviving a stray click), the preview laying every annotation out side by side, Browse
  closing the panel rather than stranding it, and "Remove everything Annot has
  stored" emptying both storages and taking the overlay with it.
- `failures.spec.mjs` — nothing fails in silence: a refused screenshot (said,
  and shown on the note with a retake offered), a note the browser will not
  save, a setting and a name that will not save, the toolbar icon on a page
  that cannot be reviewed, and the panel's status line being announced.
- `hardening.spec.mjs` — an element outside `<body>` still being notable
  (walking up from one reaches `<html>`, which has no parent), a label being
  text rather than markup (and not
  borrowing another pill's colour), the report rendering only pictures Annot
  made, links out carrying rel="noopener noreferrer", and a frame whose src is
  not http(s) getting no link at all.
- `ui.spec.mjs` — the bar keeping clear of the panel (and the notes chip
  staying the thing under the pointer), opening a note from the list with a
  keyboard, Annot's own focus ring, a toast that keeps out of the panel, every
  surface's arrival animation (and a repaint not replaying the panel's), the
  hover highlight travelling but not flying in, and reduced motion turning all
  of it off.
- `dialogs.spec.mjs` — the gear opening Settings over the device wall and
  Escape closing the dialog rather than the wall under it, Escape and the
  backdrop closing a modal with nothing in
  it focused, focus taken on open, trapped by Tab and given back on close,
  dialog semantics, and the first-run modal being a dialog that cannot be
  dismissed.
- `lifecycle.spec.mjs` — resolving a note from the panel and from its detail
  (who and when, kept with the note, surviving a reload and undoable), the
  check and the count in the report, priority as one of three or none, the
  panel filter, and the report's priority groups. Then retakes: a second
  picture kept beside the first, the page scrolled to the element and put
  back afterwards, an element that has gone saying so without losing the
  first picture, and before/after side by side in the report. Then the
  report's shape: one section per page path when notes span pages and none
  when they do not, a per-origin version reaching the header, and "Copy
  reference" landing one line on the clipboard. Then the panel's Sent and Not
  sent filters, a note from another page carrying its path, and the filters
  row staying away until there are notes.
- `destinations.spec.mjs` — the adapter contract, run against Asana and against
  the shim by the same destination-blind driver: interface shape, connect,
  containers, an idempotent parent, an item whose `Annot ref:` (or the `BMQ ref:` of anything sent before the rename) survives a
  round trip, tag and attach. Then a whole batch sent through the shim, retry
  and resume through the shim, and a catalogued destination being offered on
  its own.



The test build keeps production's retry budget but scales the extension's own
backoff down (`backoffMs: 60`, `maxBackoffMs: 240`), so the suite asserts the
shape of the backoff rather than sitting through 500 ms → 8 s for real.
`Retry-After` is honored exactly as Asana sends it, so that path is timed for
real.

Keep the suite fast — it runs before every commit.
