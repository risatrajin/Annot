# BMQ — UX audit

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
| **P1** | A typed note is discarded by a click on the page, with no warning | [content.js:1202](../extension/content.js#L1202) |
| **P1** | Escape discards a typed note the same way | [content.js:1167](../extension/content.js#L1167) |
| **P1** | Escape does not close a modal unless focus is already inside it | [content.js:820](../extension/content.js#L820), [content.js:1033](../extension/content.js#L1033) |
| **P1** | Clicking the backdrop does not close a modal | same |
| **P1** | "Add to list" with an empty title does nothing and says nothing | [content.js:1290](../extension/content.js#L1290) |
| **P1** | No way to edit a note after writing it | detail card, [content.js:1518](../extension/content.js#L1518) |
| **P2** | A failed screenshot is silent — the note is saved without one | [content.js:1293](../extension/content.js#L1293) |
| **P2** | A failed save is silent, and the note is gone on reload | [content.js:335](../extension/content.js#L335) |
| **P2** | A failed preference or version write is silent and reverts on reload | [content.js:345](../extension/content.js#L345), [content.js:805](../extension/content.js#L805) |
| **P2** | A failed rename is silent | [content.js:675](../extension/content.js#L675) |
| **P2** | Clicking the toolbar icon on a page BMQ cannot review does nothing | [background.js:109](../extension/background.js#L109) |
| **P2** | Remove and Disconnect are instant and irreversible; Clear list asks | [content.js:1534](../extension/content.js#L1534), [content.js:1711](../extension/content.js#L1711) |
| **P2** | Opening a note from another page navigates away without warning | [content.js:1710](../extension/content.js#L1710) |
| **P2** | Modals are not dialogs: no role, no focus, no trap | overlay-wide |
| **P3** | The panel's status line is not announced | [content.js:1699](../extension/content.js#L1699) |
| **P3** | No filter for sent / not sent | [content.js:1690](../extension/content.js#L1690) |
| **P3** | The report page's empty state is unstyled plain text | [report.js:2](../extension/report.js#L2) |
| **P3** | A panel row does not say which page its note is on | [content.js:1694](../extension/content.js#L1694) |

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
- **Resolve from the marker.** Small, but the marker is where the eye is.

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
  draws its own dialogs; it also blocks the page and looks nothing like BMQ.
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
   pages BMQ cannot review, and the panel's status line announced.
4. **The rest** — sent/not-sent filter, report empty state, the missing labels
   and the page a note belongs to.
