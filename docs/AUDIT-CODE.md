# Annot — bug, security and code audit

Three passes over the extension: what is wrong, what could be abused, and what
will be hard to keep working. Findings that were driven in the harness say so.

Verdict: no way in from a hostile page to the reviewer's credentials or to the
extension's own privileges. The credential work holds up — OAuth is PKCE with
the `state` checked, nothing is logged anywhere in the extension, and
`settings()` strips both the destination credential and the API key before the
overlay ever sees them. What the audit did find is one real escaping hole, a
handful of hardening gaps, and a content script that has grown to 2,491 lines
with an inconsistent hand on the escape helper.

## Severity

| | Finding | Kind |
| --- | --- | --- |
| ~~P1~~ | ~~A label is written into the page unescaped~~ — fixed (`hardening.spec.mjs`) | bug + security |
| ~~P2~~ | ~~A label becomes a CSS class~~ — fixed (`hardening.spec.mjs`) | bug |
| ~~P2~~ | ~~`send()` has no guard~~ — fixed: one catch, one sentence | bug |
| ~~P2~~ | ~~Any page can stand Annot down with one `annot:claim` event~~ — fixed: the claim is signed (`bar.spec.mjs`) | security |
| ~~P3~~ | ~~`target="_blank"` with no `rel`~~ — fixed | security |
| ~~P3~~ | ~~An iframe's `src` becomes a link with no scheme check~~ — fixed: `safeUrl()` | security |
| ~~P3~~ | ~~Screenshot data URLs go into the report unvalidated~~ — fixed: `safeShot()` | security |
| ~~P3~~ | ~~An iframe that resizes or loads late keeps the cover it had~~ — fixed (`routes.spec.mjs`) | bug |
| ~~P3~~ | ~~Per-mount state is never reset~~ — fixed: `unmount()` clears it | bug |
| **P3** | `content.js` is 2,491 lines; `openSettings` alone is 246 | code |
| ~~P3~~ | ~~The composer and the editor duplicate their fields, chips and discard row~~ — fixed: `noteFields()`, `wireChips()`, `askFirst()` | code |
| **P3** | No linter, so none of the above was going to be caught mechanically | code |

## Bugs

**A label is not escaped.** Two places write a reviewer's label straight into
markup: the composer's chips (`data-l="${l}"` and the text) and the note's
detail card. Driven, with `x"><img src=x onerror="document.title='PWNED'">`
saved as a label in Settings: opening a composer set the document title. It
runs in the page's world, not the extension's, and the only person who can
write a label is the reviewer themself — but it is a straight escaping miss in
a file where `esc()` is used everywhere else, and a label containing a plain
`"` or `&` already breaks the markup for everyone.

**A label is also used as a class.** `class="pill ${l.toLowerCase()}"` means a
two-word label is two class names, and a label called "sent", "failed",
"must" or "where" takes the styling of a state it has nothing to do with.

**`send()` is unguarded.** `chrome.runtime.sendMessage` rejects when the
extension has been reloaded or updated under an open tab
("Extension context invalidated"). There are 23 call sites; four have their
own `.catch`, the rest reject into nothing. The overlay's own failure copy
already exists — it just is not reached.

**An embedded page's cover does not follow it.** `renderFrames()` measures on
render and on resize. An iframe that loads late, or one whose height the page
changes, keeps the cover it had, in the wrong place.

**Per-mount state outlives the mount.** `drawn` (which markers have landed),
`liveStatus` and `undone` are module-level and never cleared by `unmount()`,
so switching review off and on again in the same tab leaves a new note's
marker with no arrival, and an old send's status in memory.

## Security

The parts that hold:

- **Credentials.** The destination credential and the writing-help API key are
  read in `background.js` and `writing.js` and nowhere else. `settings()`
  returns neither — the key is swapped for `hasKey`, and there is a test for
  it. Nothing anywhere in `extension/` calls `console.*`, so nothing can be
  logged by accident.
- **OAuth.** PKCE with S256, a random `state`, and the `state` compared on the
  way back before the code is exchanged. Redirect is the extension's own
  `chromiumapp.org` URL.
- **No token in a URL.** Everything goes in headers, through one `ctx.http`.
- **No page can talk to the service worker.** `externally_connectable` is not
  set, so a page cannot send messages; only Annot's own content script can.
- **The report page cannot execute what it renders.** It is an extension page,
  so its CSP blocks inline script, and the HTML is swapped in with
  `innerHTML`, which does not run `<script>`.

What to harden:

**Any page can switch Annot off.** The overlay stands down when it sees a
`annot:claim` event on the document — that is how a newly injected instance
retires the old one. A page can dispatch the same event: driven, one line of
page script removed the bar. Denial of service only, on a page the reviewer is
already choosing to review, but it is a control the page should not have.

**`target="_blank"` without `rel="noopener noreferrer"`.** The "Open in
Asana ↗" link on a note hands the opened tab a handle to the page it came
from.

**An iframe's `src` becomes a link.** The cover over an embedded page offers
"open in its own tab" using the frame's own `src`. It is escaped, so it cannot
break out of the attribute, but nothing checks the scheme: a page can make
that link a `javascript:` or `data:` URL.

**Screenshot data URLs go into the report unescaped.** `it.screenshot` and
`it.after` are interpolated into `src="..."` in the report's HTML without
`esc()` and without checking they are `data:image/`. They are Annot's own canvas
output today, so there is no path to abuse them — but the report is rendered
in an **extension page**, which is the one place in this product where an
`<img onerror>` would run with the extension's privileges. It should be
escaped and checked because of where it lands, not because of where it comes
from.

## Clean code

**`content.js` is 2,491 lines** and holds the bar, hover detection, the
composer, the editor, the detail card, the panel, the settings modal, the
connect flow, dictation, screenshots, the report HTML and the coach bubbles.
`avatar.js` and `loops.js` already prove the pattern for splitting it: plain
files loaded before it, talking through one global. The obvious cuts are the
report builder, the settings modal, and the connect flow.

**`openSettings` is 246 lines** — six sections of markup and their wiring in
one function. Each section is independent; each could be its own function
returning markup plus a `wire(m)`.

~~**The composer and the editor are near-duplicates.**~~ Fixed: `noteFields()`
is the markup, `wireChips()` the behaviour, and `askFirst()` the "say what
will be lost and offer both answers" row — which the editor, the composer,
Disconnect and "Remove everything" all now share.

~~**`pathOf` is now an alias for `routeOf`**~~ — gone.

**No linter.** `CLAUDE.md`'s production item 10 asks for ESLint and Prettier;
neither is set up. Every finding in the bugs section above is the kind a
linter or a review checklist catches for free.

**What is good and should be kept:** one `esc()` helper (used everywhere but
the two places above), the adapter boundary, `commit()` as the only writer of
notes, `ctx.http` as the only caller of a destination, and 134 end-to-end
tests that made every one of these findings safe to go and check.

## Fix order

1. Escape labels, and stop using them as class names.
2. Guard `send()` once, so every call site reports instead of rejecting.
3. Make `annot:claim` something only Annot can say.
4. `rel="noopener noreferrer"`, a scheme check on the frame link, and escaped,
   validated data URLs in the report.
5. Reset per-mount state; keep the covers on embedded pages up to date.
6. ~~Share the composer and editor's fields.~~ Done.
7. **Still open: split `content.js`.** It is 2,565 lines. The cuts are the
   report builder, the settings modal and the connect flow, each with
   `avatar.js`'s shape — a plain file loaded first, talking through one
   global. Worth doing when the next feature lands in one of them, rather than
   as a move of its own with 140 tests to re-point.
8. **Still open: ESLint and Prettier** (`CLAUDE.md` item 10). Every bug in the
   first section is the kind a linter catches for free.
