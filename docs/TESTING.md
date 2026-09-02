# Testing BMQ without touching real Asana

Pattern used while building the starter. Reproduce it in `test/`.

1. **Fake Asana** (`test/fake-asana.mjs`): a tiny Node HTTP server on a local port that answers the endpoints in `background.js` (`/users/me`, `/workspaces/:gid/projects`, `/tasks?project=`, `POST /tasks`, `POST /tasks/:gid/subtasks`, `/workspaces/:gid/tags`, `POST /tags`, `POST /tasks/:gid/addTag`, `POST /attachments`) and records every call. Reject any request without `Authorization: Bearer <test token>`.
2. **Test build**: copy `extension/` to a temp folder and replace the API base URL with the fake server's URL (a single constant at the top of `background.js`).
3. **Playwright** with `chromium.launchPersistentContext` and `--headless=new --disable-extensions-except=<dir> --load-extension=<dir>`. Get the service worker with `context.serviceWorkers()[0]` (or wait for the `serviceworker` event), then seed `chrome.storage` from inside it: token, me, project, `activeOrigins: [origin of a local demo page]`.
4. Drive the overlay through the shadow root: `page.locator("#bmq-host").locator(".fab")`, hover → expect the tag text, click → fill `#t`, `#d`, chip, `[data-act="add"]`, expect a marker and a panel item; `[data-act="send"]` → expect items marked sent; read the fake server's call log and assert order: parent task → subtask → tag → attachment (multipart).
5. Report: click `[data-act="report"]`, find the page whose URL ends in `report.html`, assert `section.note` count.

Keep this suite fast (under 30 s) and run it before every commit.
