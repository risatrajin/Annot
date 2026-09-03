# Testing BMQ without touching real Asana

The suite lives in `test/` and never talks to Asana. It loads the real
extension into a headless Chromium against a fake Asana server, and asserts on
the exact HTTP calls that server received.

```bash
npm install
npx playwright install chromium   # once
npm test                          # whole suite, ~65 s
npx playwright test test/e2e/flow.spec.mjs   # one file
npm run fake-asana                # serve the fake by hand on :8787 and poke at it
```

Run it before every commit.

## The pieces

| File | What it is |
| --- | --- |
| `test/fake-asana.mjs` | Node HTTP server: the Asana REST endpoints `background.js` calls, the OAuth authorize/token endpoints, a static prototype page at `/demo/`, and a `/__test/*` control plane. Records every request. Rejects anything without a known `Authorization: Bearer` token. |
| `test/build.mjs` | Copies `extension/` to a temp dir and rewrites the `// --- bmq:config ---` block in `background.js` so the copy points at the fake server. The real source is never modified. |
| `test/fixtures.mjs` | Playwright fixtures: fake server + built extension per worker, a fresh Chrome profile per test, `seed()` for `chrome.storage`, `demo()` for the prototype page, `openPopup()` for the popup. |
| `test/demo/index.html` | The prototype under review. Stable ids and `data-testid`s, plus a tall section so scrolling can be tested. |
| `test/e2e/screenshots.spec.mjs` | Not assertions: drives the three onboarding steps and saves a PNG of each. Skipped unless `BMQ_SHOTS` names a directory — `BMQ_SHOTS=/tmp/shots npx playwright test test/e2e/screenshots.spec.mjs`. |
| `test/shim/shim.js` | A second destination adapter that exists only in test builds. It speaks a deliberately un-Asana-like protocol, so the contract suite can prove `background.js` holds nothing Asana-specific. |
| `test/e2e/*.spec.mjs` | The specs. |

## How it hangs together

1. **Fake Asana** starts on a random port. `PAT` (`1/test-personal-access-token`)
   is pre-registered; OAuth issues its own access and refresh tokens.
2. **Test build**: `buildExtension()` deep-merges the fake's URLs into the
   shipped `CONFIG`, and copies `test/shim/shim.js` into `destinations/` as a
   second adapter, registered the same way a real one would be.
3. **Chromium** is launched with `chromium.launchPersistentContext(profile, {
   channel: "chromium", headless: true, args: ["--disable-extensions-except=…",
   "--load-extension=…"] })`. `channel: "chromium"` selects the new headless
   mode — the old one cannot load extensions. The service worker comes from
   `context.serviceWorkers()[0]` (or the `serviceworker` event), and
   `chrome.storage` is seeded from inside it.
4. **The overlay** lives in a shadow root that is `closed` in production. Tests
   seed `local.bmqDebug = true`, which opens it, so ordinary Playwright
   selectors reach inside: `page.locator("#bmq-host").locator(".fab")`.
5. **The popup** is opened in a *background* tab via `chrome.tabs.create({
   active: false })`, so `chrome.tabs.query({ active: true })` still returns the
   prototype — the same thing the real popup sees.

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
- `popup.spec.mjs` — connect with a PAT, bad token is reported and not stored,
  project picker, turning review on for a site, disconnect.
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
- `destinations.spec.mjs` — the adapter contract, run against Asana and against
  the shim by the same destination-blind driver: interface shape, connect,
  containers, an idempotent parent, an item whose `BMQ ref:` survives a
  round trip, tag and attach. Then a whole batch sent through the shim, retry
  and resume through the shim, and the popup listing not-yet-ready
  destinations as disabled.
- `onboarding.spec.mjs` — install opens step 1; reopening resumes at the saved
  step; the destination picker; a closed OAuth window keeping the step; the
  admin-approval path and the note it copies; projects ordered by recency,
  searched, and the outcome sentence; an empty project list; the invite text;
  the practice site making zero API calls and finishing onboarding; and the
  three first-review hints appearing once each, one at a time.

Loading the extension into a fresh profile counts as an install, so every test
starts with the extension opening `onboarding.html` by itself. The `context`
fixture closes that tab and hands what happened to the `install` fixture.

The test build keeps production's retry budget but scales the extension's own
backoff down (`backoffMs: 60`, `maxBackoffMs: 240`), so the suite asserts the
shape of the backoff rather than sitting through 500 ms → 8 s for real.
`Retry-After` is honored exactly as Asana sends it, so that path is timed for
real.

Keep the suite fast — it runs before every commit.
