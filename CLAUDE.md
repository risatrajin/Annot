# BMQ — project brief for Claude Code

BMQ is a Chrome extension (Manifest V3) for reviewing live prototypes. A reviewer hovers a page, the section under the cursor highlights, a click opens a small form (title, description, labels), notes collect in a right-side panel, and one button sends the batch to Asana: one parent task per prototype domain, one subtask per note, cropped screenshot attached, labels as Asana tags. No backend. Each reviewer connects with their own Asana account; nothing is stored outside the reviewer's browser.

`extension/` is a working starter (tested end to end against a fake Asana API). Treat it as the reference for behavior and design, then harden it to production quality following this file.

## Non-negotiables

- No server, no analytics, no third-party scripts. All network calls go to `https://app.asana.com/api/1.0` only.
- Notes never leave the browser until the reviewer presses Send.
- The reviewer's Asana credential stays in `chrome.storage` and is never logged, never put in a URL, never sent anywhere but Asana.
- Design follows `docs/DESIGN.md` (Wise design language): lime `#9fe870` only for the primary action, sage `#e8ebe6` canvas, ink `#0e0f0c`, Inter, 24px radius on cards and buttons, 12px on inputs, 1px ink border on inputs. No second accent color.
- Copy is plain and specific. Buttons say what happens ("Send 4 to Asana"), errors say what went wrong and what to do.

## Architecture (keep it this shape)

```
extension/
  manifest.json        MV3. permissions: identity, storage, unlimitedStorage, activeTab, tabs, scripting. host_permissions: <all_urls> (needed for captureVisibleTab + injecting on any prototype URL) and https://app.asana.com/*
  background.js        Service worker. The only file that talks to Asana. Also: captureVisibleTab, opening the report tab.
  content.js           Overlay in a closed shadow DOM: hover detection, composer card, markers, side panel, report HTML. Sleeps unless the origin is in activeOrigins.
  popup.html/.js       Connect Asana, choose project, toggle review for the current tab.
  report.html/.js      Renders the HTML report from storage; "Save as PDF" = window.print().
  icons/
```

Storage keys: `sync`: auth (`{kind: "oauth"|"pat", token, refresh_token?, expires_at?}`; a bare `token` string from 0.1.0 is migrated on read), me, workspaces, workspace, project, projectName. `local`: activeOrigins (string[]), `notes:<origin>` (Note[]), pendingReport (string), bmqDebug (opens the shadow root for tests).

Note shape (do not break; older notes in storage must keep loading):
`{ id, title, desc, labels[], element, selector, rel_x, rel_y, abs_x, abs_y, screenshot (jpeg data URL | null), meta{browser, viewport}, page_url, page_title, author_name, created, sent: null | {gid, url, at} }`

Asana calls used (background.js): `GET /users/me`, `GET /workspaces/{gid}/projects`, `GET /tasks?project=`, `POST /tasks`, `POST /tasks/{gid}/subtasks`, `GET /workspaces/{gid}/tags`, `POST /tags`, `POST /tasks/{gid}/addTag`, `POST /attachments` (multipart: parent, file). Outside `/api/1.0`: `/-/oauth_authorize`, `/-/oauth_token`, `/-/oauth_revoke`.

## Production work, in order

1. **Auth.** Keep Personal Access Token as the path for the internal team (fastest). Add Asana OAuth (`chrome.identity.launchWebAuthFlow`, PKCE, redirect `https://<ext-id>.chromiumapp.org/`) as the default for the public listing; store refresh token, refresh on 401. Popup shows which one is active and a Disconnect.
2. **Resilience.** Retry Asana calls on 429/5xx with backoff (honor `Retry-After`). Send is resumable: each note is marked sent the moment its subtask exists, so a failure mid-batch leaves the rest pending, never duplicated. Show per-note status in the panel (queued, sending, sent, failed + reason). Rate limit is 150 requests/min per user; pace attachments.
3. **Screenshots.** Keep the crop (element rect + 48px, dashed box, green dot). Handle DPR > 1, elements partly off screen (scroll into view before capture, then restore), fixed headers, iframes (skip with a clear message). Cap image at 1600px wide, JPEG 0.8.
4. **Anchoring.** `selectorFor` must prefer stable attributes: id, `data-testid`, `aria-label`, then nth-of-type path. If the element is gone on reload, fall back to abs coordinates and mark the marker as "approximate".
5. **SPA prototypes.** Watch `history.pushState`/`popstate`; re-render markers for the new path; notes are per origin, shown per path.
6. **Panel.** Filters (all / not sent / sent), edit a note before sending, reorder by drag is not needed. Keyboard: Esc closes, Cmd/Ctrl+Enter submits.
7. **Report.** Same content as today plus a cover line with project name and Asana parent link when sent. Print CSS for A4 and Letter.
8. **Options page** (`options.html`): default labels (editable list), default project, crop padding, JPEG quality, "attach screenshot" on/off, clear all local data.
9. **Localization.** `_locales/en` and `_locales/bn` via `chrome.i18n`. Extension name and description come from messages.
10. **Quality gates.** ESLint (no-undef, no-unused), Prettier. Playwright test that loads the unpacked extension in headless Chromium against a fake Asana server (see the pattern in `docs/TESTING.md`) and covers: connect, choose project, add two notes, send, report. Run on every change.
11. **Privacy.** Write `docs/PRIVACY.md` (also hosted somewhere public for the store listing): what is stored (notes, screenshots, Asana token) and where (the user's browser), what is sent (to Asana only, on Send), nothing else collected.
12. **Store readiness.** See `docs/PUBLISHING.md`. Version bump in `manifest.json`, changelog in `CHANGELOG.md`, zip of `extension/` only.

## Conventions

- Plain JS, no bundler, no frameworks. Files stay readable in the store review.
- Every user-visible string is a message in `_locales`.
- Never `innerHTML` with unescaped user text; use the `esc()` helper.
- Shadow DOM `mode: "closed"` in production; keep a debug flag to open it.
- Commit small. Message format: `area: what changed` (e.g. `send: retry on 429`).
