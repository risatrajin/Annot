# BMQ — project brief for Claude Code

BMQ is a Chrome extension (Manifest V3) for reviewing live prototypes. A reviewer hovers a page, the section under the cursor highlights, a click opens a small form (title, description, labels), notes collect in a right-side panel, and one button sends the batch to Asana: one parent task per prototype domain, one subtask per note, cropped screenshot attached, labels as Asana tags. No backend. Each reviewer connects with their own Asana account; nothing is stored outside the reviewer's browser.

`extension/` is a working starter (tested end to end against a fake Asana API). Treat it as the reference for behavior and design, then harden it to production quality following this file.

## Non-negotiables

- No server, no analytics, no third-party scripts. Network calls go to the connected destination's API only — plus, if and only if the reviewer turns on Writing help with their own key, the one provider they picked, on a button press. Writing help is one switch in Settings and it is off by default. (Chrome's own on-device model was offered as a third mode; it is gone — it is unavailable on the machines this is used on, and an option that only ever explains why it cannot work is worse than no option.) BMQ runs no recogniser and asks for no microphone. (Chrome's SpeechRecognition was tried twice — as the page, where an http prototype has no secure context and so no mic at all, and then in an offscreen document with a one-time permission page. Both are gone: every desktop already dictates into whatever field has the focus, and the OS does it in the reviewer's own language, with their own vocabulary, without BMQ or Google being handed any audio.) The mic in a note is a signpost, not a recorder: it puts the caret in the field and says which keys start this machine's dictation.
- Notes never leave the browser until the reviewer presses Send.
- The reviewer's Asana credential stays in `chrome.storage` and is never logged, never put in a URL, never sent anywhere but Asana.
- Motion is part of the design: things arrive from where they belong (the bar rises, the panel slides from its edge, cards and modals grow, a new marker drops in, the hover highlight travels), nothing lasts longer than ~0.3s, and every animation and transition is off under `prefers-reduced-motion`. Only a marker that has not been drawn before animates, and a repaint of the panel is not an opening.
- The composer follows its own Figma (Mavcil 63-1542): a 320px card with 10px corners — a grip and ✕ across the top, the picked labels and priority in blue under them, one field, a hairline, and a row carrying labels, priority, the mic and a 102px black "Add to list". The grip drags the card, because a note lands next to the thing it is about and that is sometimes the thing you need to see. Tidy is not on it: a note is written here and tidied where it is edited. The mic is always in the toolbar and always works, because it does nothing a browser can refuse: it focuses the field and writes one line under it saying how to dictate here. It is the one place with black as the primary and `#008cff` for what has been picked — the rest of the overlay stays on the lime/ink pair below.
- Design follows `docs/DESIGN.md` (Wise design language): lime `#9fe870` only for the primary action, sage `#e8ebe6` canvas, ink `#0e0f0c`, 24px radius on cards and buttons, 12px on inputs, 1px ink border on inputs. No second accent color. The face is Plus Jakarta Sans, bundled in `extension/fonts/` under the OFL — Inter stays in the stack as the fallback. Nothing is loaded from Google Fonts, or from anywhere else.
- Copy is plain and specific. Buttons say what happens ("Send 4 to Asana"), errors say what went wrong and what to do.

## Architecture (keep it this shape)

```
extension/
  manifest.json        MV3. No action.default_popup: clicking the toolbar icon fires chrome.action.onClicked, which switches review on for the active tab. permissions: identity, storage, unlimitedStorage, activeTab, tabs, scripting. host_permissions: <all_urls> (needed for captureVisibleTab + injecting on any prototype URL) and https://app.asana.com/*
  background.js        Service worker (type: module). Destination-neutral core: pacing, retries, credential storage and renewal, the resumable send loop, captureVisibleTab, opening the report tab. Knows no destination's API.
  destinations/
    index.js           ADAPTERS (what works) and CATALOG (what the connect flow lists, including "coming soon").
    asana.js           The Asana adapter. The only file that knows Asana's REST shape.
  loops.js             DiceBear's "Loops" style definition, vendored under CC0. Generated data; do not hand-edit — re-fetch api.dicebear.com/10.x/loops/definition.json instead.
  avatar.js            Renders loops.js: seeds a PRNG from the reviewer's name, then draws the ground and the nine independently rotated tiles. Duotone, from DESIGN.md tokens — the style's twelve saturated backgrounds would be twelve accent colours. Variants that animate, or that blend a third tone out of the two, are ruled out. Loaded before content.js. Nothing is fetched at runtime.
  writing.js           Writing help. PROMPTS and the three provider shapes (Anthropic, OpenAI, Google). The only file that reads the API key. Imported by background.js; the overlay never talks to a provider.
  content.js           Overlay in a closed shadow DOM: the bar, hover detection, composer card (one field: the first line is the note's title, the rest its description; labels and priority are menus off the toolbar), markers, side panel, report HTML, modals and one-time hints. The mic (`wireMic`) focuses the field and shows one line under it — `dictationHint()` picks it from `navigator.userAgentData.platform`, falling back to the UA string: fn twice on a Mac, Win + H on Windows, "use your system's dictation" anywhere else — which goes on typing or after 6s. The composer shows it once unprompted, on `hints.dictation`. What the OS then types is an ordinary input event, so nothing else in the card has to know dictation happened. Sleeps unless the origin is in activeOrigins. Names the destination from settings, never hard-coded.
  report.html/.js      Renders the HTML report from storage; "Save as PDF" = window.print().
  fonts/               Plus Jakarta Sans (variable, four subsets) plus its OFL licence. content.js registers the faces on the document with the FontFace API, because a @font-face rule inside a shadow root is ignored.
  icons/               Extension icons, plus icons/ui/*.svg — the bar's icons, exported from the Figma source.
```

Settings is one modal in the overlay, opened from the bar's gear and the panel header's. Escape belongs to whatever is on top: a dialog first (`m.dismiss`, even when the focus has wandered out of it), then the device picker, then the wall, then a card. Every action on the bar is wrapped, so a button that fails says so instead of doing nothing. Five sections: Profile (picture and name), Writing help (one switch — the reviewer's own API key — with the provider, key and Test that come with it), Destinations, This browser (removes everything BMQ has stored, via the `forget-everything` message, and unmounts), Reports. Everything it holds is in `sync`, so it follows the reviewer between machines. Anything on or off in there is the same switch (`switchRow`/`wireSwitch`) — an ink knob on a lime track, `role="switch"`, dimmed and disabled when it cannot apply — never a native checkbox.

Storage keys: `sync`: destination (`{kind, auth, container}` — `auth` is whatever the adapter returned from `connect()` and is opaque to the core; `container` is `{id, name, group}`), me (`{id, name, email, groups[], avatar}` — `avatar` is a small cropped JPEG data URL; `sync` allows 8 KB an item and the name shares it, so the overlay steps the quality down until it fits and background.js refuses anything over 6 KB), prefs (`{writing: {mode: "off"|"key", provider, key}, viewport: {devices} (empty means the browser's own), reports: {labels[], pageSize, screenshots, reporter}, destinations: {autoSend}}` — `settings()` swaps `key` for `hasKey` and never returns it), versions (`{"<origin>": "v3"}` — what the reviewer calls the build they are looking at, typed once per site and printed on its reports; content.js reads and writes this one directly). Older shapes are migrated on read: `writing.mode: "builtin"` from 0.3.0 (Chrome's on-device model, no longer offered) becomes `"off"`, a bare `token` string from 0.1.0, and `auth` + `project`/`projectName`/`workspace`/`workspaces` from 0.2.0. `local`: activeOrigins (string[]), bmqClaim (the token an overlay signs its `bmq:claim` with, so the page — which shares the document — cannot stand BMQ down), `notes:<origin>` (Note[]), pendingReport (string), hints (`{reviewOn, firstNote, firstSend, dictation}` — each written the first time that hint is shown, so it never shows again), bmqDebug (opens the shadow root for tests). `me` may be just `{name}` before any tool is connected; disconnecting a tool keeps the name. Any `sync.onboarding` an older build left behind is ignored, and so is the `prefs.speech` a recogniser build wrote.

Notes are written with `commit(mutate)`: it re-reads `notes:<origin>`, applies the change to that, and writes it back, with the writes queued. A blind `set` of the tab's own array is what let a second tab on the same prototype overwrite the first one's notes. `chrome.storage.onChanged` is what keeps the other tab's markers, panel and count in step; a card open on a note that changed elsewhere is reopened on the new version, and one whose note was removed closes — unless it is an edit in progress, which is unsaved work and left alone.

`mount()` is guarded by an in-flight promise, not just by `root`: it awaits storage and three answers from background.js before the overlay exists, so two overlapping calls — the script mounting itself from `activeOrigins` while a `start` message arrives — would otherwise each build a bar. It also sweeps any `#bmq-host` that is not the one it just made.

Only one overlay per page: a new instance dispatches `bmq:claim` on the document, which any older instance listens for and stands down on, and then sweeps up leftover `#bmq-host` nodes. Reloading the extension gives the next injection a fresh isolated world, so `window.__bmq` alone does not stop a second bar.

No popup. Clicking the toolbar icon switches review on for the site in the active tab and a bar appears at the bottom of the page; clicking it again closes the bar and forgets the site. The bar is a boolean union — pill plates joined by a slim bridge, so every join is a concave fillet. content.js measures the plates and writes that outline as one SVG path behind them, which is why it holds at any name length. Its plates paint no background of their own. Contents: avatar, name (click it to rename in place), a desktop/mobile pair and a settings gear, a Browse/Feedback switch, and — inside that same plate, behind a hairline — the notes icon with its count beside it. The bar ends with a ✕ that switches review off for the site, the same switch the toolbar icon throws, through the `stop-review` message. The bar's icons are two layers: an outline at rest and the design's filled variant on hover or while that thing is on, cross-faded with a little lift (`icons/ui/<name>-fill.svg`). Desktop/mobile is the device wall: mobile opens it, desktop closes it. Narrowing the document was only ever an approximation — it can apply a width and nothing else — so `openWall` shows every device (`MOBILE_SIZES`, ten current ones from a closed Galaxy Z Fold at 344×882 to an iPad Air at 820×1180) in an iframe of its exact size, which *is* a viewport — the height applies and the page's own media queries answer it. The frames load the page's own URL, so same-origin framing carries it — which also means BMQ can listen inside them: `wireFrame` puts the hover highlight and the composer over a device frame in screen coordinates (frame box + element box × zoom), and a note written there records `device` and reads back the same way everywhere. Its marker belongs to that frame: `renderFrameMarks` draws it inside the scaled `.screen`, on the element `nodeFor(it, frameDoc)` finds there — the one that was clicked while this session still holds it, then the selector, then the closest box — in the frame document's own coordinates, and redraws when that frame scrolls. Nothing found and the marker goes back to the coordinates the note recorded, dashed and saying so. Pressing one opens the note beside it (`openDetail(it, { at })`, in screen space), and while the wall is up that note is judged — and retaken — against its own frame rather than the page behind it — the page's own markers and its embed covers are put away while the wall is up — `openWall` renders, the same as `closeWall` — because drawing them behind it put a note's number over whichever device happened to be at those pixels. The wall sits *under* the bar, panel and cards (z-index 2147482900), so the overlay is never taken over by it. A site that refuses to be framed says so in each cell rather than showing an empty box. Which devices are on the wall is chosen from a checkbox dropdown in the wall's own header — it stays open while devices are switched, closes on its own ✕, on Escape, or on a click outside — and is kept in `prefs.viewport.devices` (a list of device ids; null means all). Devices are keyed by `id`, not width: two of them are 412 wide. Whether a click was "outside" is decided by geometry, because in production the shadow root is closed and both `e.target` and `composedPath()` stop at the host. A note written at a phone width records the device and both numbers — a content script cannot change the viewport, so the page reflows but its own media queries do not re-evaluate. Everything the popup used to hold lives on the bar or in its settings modal.

First run: no page of its own, nothing opens on install. The first time review is switched on, the overlay puts one modal over the page asking who is reviewing; a name in `sync.me` is what "already set up" means, and it is never asked again. Connecting a tool is a separate modal, never part of the first run.

One place takes what `settings()` returns (`takeSettings`), and the destination is reset when there is none rather than kept: BMQ is not an Asana client, and after disconnecting one tool the copy went on naming it. Nothing that names a tool — the auto-send switch, the panel's Send, the footer copy — exists unless `settings().linked`.

Product rule: reports first. Nothing has to be connected to use BMQ. The panel's primary action is the report until a tool is connected and a place chosen (`settings().linked`); only then does Send appear. Copy never assumes Asana unless linked.

Note shape (do not break; older notes in storage must keep loading):
`{ id, title, desc, labels[], device (the device frame it was written in, or absent), priority ("must"|"should"|"nice"|null), resolved, resolvedBy, resolvedAt, edited (when it was last changed, or absent), element, selector, rel_x, rel_y, abs_x, abs_y, abs_w, abs_h (the box the element had, so a page showing the same screen five times can tell the copies apart — the element's top-left is `abs_x - rel_x * abs_w`), screenshot (jpeg data URL | null), after (a second one, taken later, or absent), afterAt, meta{browser, viewport}, page_url, page_title, author_name, created, sent: null | {gid, url, at} }` — everything after `labels[]` in that list arrived later, so a note written by an older build has none of it and must keep loading: absent means open and unprioritised.

Asana calls used (destinations/asana.js): `GET /users/me`, `GET /workspaces/{gid}/projects`, `GET /tasks?project=`, `POST /tasks`, `POST /tasks/{gid}/subtasks`, `GET /workspaces/{gid}/tags`, `POST /tags`, `POST /tasks/{gid}/addTag`, `POST /attachments` (multipart: parent, file). Outside `/api/1.0`: `/-/oauth_authorize`, `/-/oauth_token`, `/-/oauth_revoke`.

## Adding a destination

Destinations are adapters. The core in `background.js` does retries, pacing,
credential storage and renewal, the resumable send and the panel status — none
of that is ever reimplemented in an adapter, and an adapter never touches
`chrome.storage` or `fetch` directly.

To add one, write `extension/destinations/<kind>.js` exporting an object with:

| Member | What it does |
| --- | --- |
| `id`, `name` | The storage key and the name shown to the reviewer. |
| `words` | `{ container, parent, item }` — the destination's own nouns ("project/task/subtask", "board/column/card"). The bar and panel borrow them. |
| `limits` | Optional `{ perMinute, uploadGapMs }`. The core does the waiting. |
| `authMethods(config)` | The ways in this build supports: `{ id: "oauth" \| "pat", label, link?, field?, placeholder?, help? }`. Return only what is usable — an OAuth entry needs a client id. |
| `authorize(ctx)` | The request headers for `ctx.auth`. The only place a credential is read. |
| `connect(ctx, { method, token })` | → `{ auth, identity }`. `identity` is `{ id, name, email, groups[] }`. |
| `refresh(ctx)` | → a fresh `auth`, or `null` when it cannot be renewed. Called before expiry and once on a 401. |
| `revoke(ctx)` | Optional. Best effort on Disconnect. |
| `errorText(status, json)` | Optional. The human part of an error body. |
| `listContainers(ctx)` | → `[{ id, name, group: { id, name } }]`. |
| `findOrCreateParent(ctx, { host, origin, reporter })` | → `{ id, url, name }`. Must find the existing one rather than making a second. |
| `listItems(ctx, parentId)` | → `[{ id, url, body }]`. The core reads its `BMQ ref:` line out of `body` to resume a half-sent batch. |
| `createItem(ctx, { parent, title, body, ref })` | → `{ id, url }`. `body` already carries the ref line. |
| `tag(ctx, { itemId, label })` | |
| `attach(ctx, { itemId, blob, filename })` | Pass `upload: true` to `ctx.http` so the core paces it. |

`ctx` gives you `http(req)` (`{ method, path, body, form, upload }` — pacing,
retries and renewal are already inside it), `config` (this destination's slice
of `CONFIG.destinations`), `auth`, `container`, `identity`, and
`with(patch)` for a context with something swapped in (used during `connect`,
before the credential is stored).

Then add it to `ADAPTERS` and flip its `CATALOG` entry to `ready: true` in
`destinations/index.js`, add its `CONFIG.destinations.<kind>` block, and run the
contract suite: `test/e2e/destinations.spec.mjs` drives every adapter through
the same calls. `test/shim/shim.js` is a worked example — a whole adapter for a
protocol that looks nothing like Asana's.

## Production work, in order

1. **Auth.** Keep Personal Access Token as the path for the internal team (fastest). Add Asana OAuth (`chrome.identity.launchWebAuthFlow`, PKCE, redirect `https://<ext-id>.chromiumapp.org/`) as the default for the public listing; store refresh token, refresh on 401. Popup shows which one is active and a Disconnect.
2. **Resilience.** Retry Asana calls on 429/5xx with backoff (honor `Retry-After`). Send is resumable: each note is marked sent the moment its subtask exists, so a failure mid-batch leaves the rest pending, never duplicated. Show per-note status in the panel (queued, sending, sent, failed + reason). Rate limit is 150 requests/min per user; pace attachments.
3. **Screenshots.** Keep the crop (element rect + 48px, dashed box, green dot). Handle DPR > 1, elements partly off screen (scroll into view before capture, then restore), fixed headers. Cap image at 1600px wide, JPEG 0.8. Iframes: done — a pointer over one never reaches the top frame, so `renderFrames()` lays BMQ's own cover over each iframe while review is on. It says the embed has to be opened in its own tab, and a click on it writes a note about the frame itself.
4. **Anchoring.** Done. `selectorFor` prefers stable attributes — id, then `data-testid`/`aria-label`/`name` (`STABLE`) — but only when the document holds exactly one of them, then walks up the tree until exactly one element answers: first with `nth-of-type`, and if that cannot tell two copies apart, again with a full `nth-child` path. A device-preview page showing the same screen five times has five of every `data-testid` and, above six levels of wrappers, five identical paths. In the session it was written in, a note is placed on the element that was clicked and nothing is re-resolved: `clicked` holds it by `WeakRef` and `nodeFor()` prefers it. After a reload `nodeFor()` asks the selector, and when several still answer it takes the one whose box is closest to the box the note recorded (`abs_w`/`abs_h`). Nothing found, or several with no box to choose by, and the marker falls back to the coordinates it was written at: dashed, and saying so on the marker and in the note.
5. **SPA prototypes.** Done. A screen is the whole address after the origin — `pathname + search + hash` (`routeOf`) — so hash and query routers are screens rather than all being "the same page". `popstate` and `hashchange` arrive as events; the page's own `pushState` cannot be seen from a content script (its globals are its own), so the Navigation API is used where it exists and a 400ms string comparison where it does not. A composer keeps the route it was opened on.
6. **Panel.** Filters (all / not sent / sent), edit a note before sending, reorder by drag is not needed. Keyboard: Esc closes, Cmd/Ctrl+Enter submits.
7. **Report.** Same content as today plus a cover line with project name and Asana parent link when sent. Print CSS for A4 and Letter.
8. **Options page** (`options.html`): default labels, default project, crop padding and JPEG quality are the only ones left — the rest is in the overlay's Settings, including "clear all local data" (Settings → This browser).
9. **Localization.** `_locales/en` and `_locales/bn` via `chrome.i18n`. Extension name and description come from messages.
10. **Quality gates.** ESLint (no-undef, no-unused), Prettier. Playwright test that loads the unpacked extension in headless Chromium against a fake Asana server (see the pattern in `docs/TESTING.md`) and covers: connect, choose project, add two notes, send, report. Run on every change.
11. **Privacy.** Write `docs/PRIVACY.md` (also hosted somewhere public for the store listing): what is stored (notes, screenshots, Asana token) and where (the user's browser), what is sent (to Asana only, on Send), nothing else collected.
12. **Store readiness.** See `docs/PUBLISHING.md`. Version bump in `manifest.json`, changelog in `CHANGELOG.md`, zip of `extension/` only.

## Conventions

- Plain JS, no bundler, no frameworks. Files stay readable in the store review.
- Every user-visible string is a message in `_locales`.
- Never `innerHTML` with unescaped user text; use the `esc()` helper. A label is text, and its pill's class comes from a fixed list, never from the label. A URL BMQ offers as a link goes through `safeUrl()` (http/https only — an iframe's `src` is written by the page under review); a picture goes through `safeShot()` (an image data URL and nothing else), because the report is an extension page and an `<img onerror>` there would run with the extension's privileges.
- Shadow DOM `mode: "closed"` in production; keep a debug flag to open it.
- Commit small. Message format: `area: what changed` (e.g. `send: retry on 429`).
