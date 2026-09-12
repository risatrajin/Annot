# Annot — UX audit

Every control on every surface was driven in the harness (headless Chromium at
2x, the same build the suite runs), and the code behind each one read. This is
what is broken, what is missing, and what is silent. Findings are ordered by
what a reviewer would actually hit first.

Verdict: the happy path is solid — hover, click, write, list, resolve, report,
send all work, and nothing is a dead control. What is missing is everything
around the edges: a written note can be thrown away by a stray click, four
failures happen in silence, and two modals cannot be closed the way anyone
would try first.

## Severity

| | Finding | Where |
| --- | --- | --- |
| ~~P1~~ | ~~A typed note is discarded by a click on the page~~ — fixed | `keeps.spec.mjs` |
| ~~P1~~ | ~~Escape discards a typed note the same way~~ — fixed | `keeps.spec.mjs` |
| ~~P1~~ | ~~Escape does not close a modal unless focus is inside it~~ — fixed | `dialogs.spec.mjs` |
| ~~P1~~ | ~~Clicking the backdrop does not close a modal~~ — fixed | `dialogs.spec.mjs` |
| ~~P1~~ | ~~"Add to list" with an empty title does nothing~~ — fixed | `keeps.spec.mjs` |
| ~~P1~~ | ~~No way to edit a note after writing it~~ — fixed | `keeps.spec.mjs` |
| ~~P2~~ | ~~A failed screenshot is silent~~ — fixed | `failures.spec.mjs` |
| ~~P2~~ | ~~A failed save is silent~~ — fixed | `failures.spec.mjs` |
| ~~P2~~ | ~~A failed preference or version write is silent~~ — fixed | `failures.spec.mjs` |
| ~~P2~~ | ~~A failed rename is silent~~ — fixed | `failures.spec.mjs` |
| ~~P2~~ | ~~Clicking the toolbar icon on a page Annot cannot review does nothing~~ — fixed | `failures.spec.mjs` |
| ~~P2~~ | ~~Remove is instant and irreversible; Clear list asks~~ — both are undoable now; Disconnect still instant | `keeps.spec.mjs` |
| ~~P2~~ | ~~Opening a note from another page navigates away without warning~~ — fixed | `lifecycle.spec.mjs` |
| ~~P2~~ | ~~Modals are not dialogs: no role, no focus, no trap~~ — fixed | `dialogs.spec.mjs` |
| ~~P3~~ | ~~The panel's status line is not announced~~ — fixed | `failures.spec.mjs` |
| ~~P3~~ | ~~No filter for sent / not sent~~ — fixed | `lifecycle.spec.mjs` |
| ~~P3~~ | ~~The report page's empty state is unstyled plain text~~ — fixed | `dialogs.spec.mjs` |
| ~~P3~~ | ~~A panel row does not say which page its note is on~~ — fixed | `lifecycle.spec.mjs` |

## 1. Losing work

**A click on the page throws away what was typed.** `onClick` closes the open
composer and opens a new one wherever the cursor landed. Type four sentences,
click to check something, and they are gone — no prompt, no draft, no undo.
Verified: filled the title, clicked another element, the field came back
empty.

**Escape does the same.** Closing an empty composer with Escape is right;
closing one with a written title and description is not.

**Remove is instant.** A note's "Remove" deletes it with no confirmation and
no undo, while "Clear list" — the same act, in bulk — does ask. One of the two
is wrong; the cheap fix is to make Remove undoable rather than to add a second
dialog. "Disconnect" is also instant, and it drops a credential.

## 2. Modals that will not close

Both the Settings and Connect modals listen for Escape **on the modal
element**. Nothing inside them is focused when they open, so the key never
reaches them: pressing Escape immediately after opening Settings does nothing.
Clicking the dimmed backdrop does nothing either. The only exit is the ✕.

Verified: opened Settings, pressed Escape — still open. Clicked at (20,20) on
the backdrop — still open. Clicked into the name field, pressed Escape — closed.

Focus is the same story: after opening Settings the focus is still on the
bar's gear button, and one Tab moves to the bar's Browse/Feedback switch —
into the page behind the dialog, not into it. No `role="dialog"`, no
`aria-modal`, no focus trap, no restore on close.

## 3. Silence where there should be a sentence

Four failures produce no message at all:

1. **Screenshot.** `screenshot()` returns `null` when Chrome refuses the tab
   capture, and the note is added anyway. The reviewer finds out when the
   report has no picture.
2. **Saving notes.** `persist()` awaits a storage write nobody catches. If it
   throws, the note is on screen and not on disk — it disappears on reload.
3. **Preferences and version.** `savePrefs` ignores a failed write
   (`if (r?.ok)`), `saveVersion` does not catch at all. The control shows the
   new value; the next reload shows the old one.
4. **Rename.** `if (r?.ok) me = r.me` — a rejected rename leaves the old name
   with no explanation.

And one outside the page: **clicking the toolbar icon on a `chrome://` page,
the Web Store, or a PDF returns early** and shows nothing. To the reviewer the
extension is broken.

Against that, the failures that *are* handled read well: send, mic, retake,
API key test, avatar too large, clipboard refused, connect cancelled, admin
approval. The pattern exists — four places just skipped it.

## 4. Actions that are missing

- **Edit a note.** Nothing can be changed after it is written: not the title,
  not the description, not the labels, not the priority. The only recovery is
  Remove and start again — which also loses the screenshot. This is the
  biggest hole in the product, and `CLAUDE.md`'s own production list asks for
  it.
- **Filter by sent / not sent.** The panel filters by priority only.
- **Close the bar from the bar.** Only the toolbar icon toggles it; nothing on
  the bar itself says so.
- **Undo.** For Remove, for Clear list, for a discarded composer.
- ~~**Resolve from the marker.**~~ Void: resolving was taken out.

## 5. Empty states

Good: the panel with no notes, a filter with nothing under it, a destination
with no projects (with a link to make one), a search with no match, Settings
with nothing connected.

Weak:

- **The report page with no report** is unstyled plain text in a different
  font — the one screen that looks like a bug rather than a state.
- **A note with no screenshot** shows nothing where the picture would be; it
  should say the capture failed, especially once the capture can fail silently.
- **Notes that all live on other pages** leave the page with no markers and no
  explanation, while the panel shows rows that navigate away when clicked.

## 6. Keyboard and screen readers

- Cmd/Ctrl+Enter submits the composer. Escape closes cards, and stops the mic
  first. Both good.
- No dialog semantics anywhere, so a screen reader announces a modal as a stack
  of buttons in the page.
- The panel's status line — "Talking to Asana…", "Report opened, and 3 notes
  sent" — is a plain `<p>`. Nothing is announced.
- The bar's icon buttons carry `title` but the viewport pair has no
  `aria-label`; "Desktop width"/"Mobile width" only reach a mouse.

## 7. Copy and consistency

- "Clear list" is the only native `confirm()` in a product that otherwise
  draws its own dialogs; it also blocks the page and looks nothing like Annot.
- The report header prints the prototype URL as text. It is the one thing a
  reader will want to click.
- Panel rows show `element · author · time` but never the page, even though
  clicking one can navigate to a different page.

## Fix order

1. **Losing work** — keep a written composer through a click, an Escape and a
   navigation; make Remove undoable; edit a note.
2. **Modals** — Escape and backdrop close, focus moves in and is trapped, focus
   returns on close, dialog semantics.
3. **Silence** — a line for every one of the four failures, a badge for the
   pages Annot cannot review, and the panel's status line announced.
4. **The rest** — sent/not-sent filter, report empty state, the missing labels
   and the page a note belongs to.

## What was left alone, on purpose

- **No close button on the bar.** The Figma design has none, and the toolbar
  icon toggles review off. Adding a ✕ would be a control the design does not
  have, so the fix here was to leave it and say so.
- ~~**The bar shows no note count.**~~ Asked for, and added: a badge on the
  chip itself, because the chip has to stay a circle for the union outline to
  hold.
- ~~**A resolved note cannot be resolved from its marker.**~~ Void: resolving
  was taken out, so there is nothing to reach from the marker.

## Everything above is now either fixed or listed here

Fixed in `ec33d75`, `289a72b`, `32f3979`, `bed94fc` and this commit, each with
tests: `keeps.spec.mjs`, `dialogs.spec.mjs`, `failures.spec.mjs`, and the
additions to `lifecycle.spec.mjs`.
