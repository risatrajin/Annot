# Every screen, in its four states

Empty, loading, error, done — for each surface the overlay has. Written from
what the code actually does, checked by `test/e2e/states.spec.mjs`.

There is no popup: the bar replaced it, and everything it held is on the bar or
in Settings. `?` says what the keys are. The surfaces are the bar, the panel, the composer, a note's card,
the report, Settings, Connect, the first-run modal, the history, the device
wall and the sheet.

| Screen | Empty | Loading | Error | Done |
| --- | --- | --- | --- | --- |
| **Bar** | Nothing to be empty of — it is either up or it is not. `Feedback` with no count. | None needed: it is built from what is already in memory. | Every action on it is wrapped, so a button that fails says so in a toast rather than doing nothing. | `Feedback (12)`, and the mode that is on is lit. |
| **Panel** | An illustration, *No notes yet*, and "Hover the page, click anything, write what should change." — centred in the list, with no box around it. | The list is drawn from memory; there is nothing to wait for. Sending shows per-note state in the rows. | The status line turns red and says what happened and what to do. Per-note failures show a **Failed** pill on the row. | The list, with the count in the header and the report or Send as the primary. |
| **Panel, narrowed** | *Nothing here* — and it says whether a search or a filter is what emptied it. No illustration: a filter is one press from being taken off, and a picture would make a moment out of a search. | — | — | The rows that match, with the count on each grouping heading. |
| **Composer** | Placeholder: *What should change*. Add is refused with "Say what should change, and this is a note." | **Capturing…** on the Add button while the screenshot is taken, with the card hidden. | `#cardErr` under the field. A refused capture still files the note and says the picture is missing. | The card closes, the row and the marker appear, the picture fills in behind them. |
| **Note card** | A note always has a title; a missing description, screenshot or label each say so as a quiet line rather than a gap. | **Retake** becomes disabled while a new picture is taken. | "No screenshot — the capture was refused when this note was written. Retake takes one now." | Everything the note has, with remove, edit, copy and Retake. |
| **Report** | The button is disabled when the list is empty, so the empty report cannot be reached. | The tab opens and renders from storage in one pass. | A report that cannot be stored says so in the panel's status line. | The document, with a cover line saying how many notes and what narrowed them. |
| **Settings** | Each tab says what it is for when it holds nothing — "Nothing is connected", "Reports only. Nothing is connected." Annotations cannot be empty: the nine lines and the three priority words are always there, and taking the last label away leaves the row that adds one. | **Testing…** on the writing-help test; the avatar shows a spinner while an upload is cropped. | Under the control that failed, in red, naming the control: "That setting did not save… Try it again." The name and picture are above the tabs, so a refusal from either is said there, once, whichever tab is open. | Who is reviewing across the top, one of four tabs under them, and the line saying whose this is at the end. |
| **Connect** | The list of destinations, each with its own mark and a **Connect** of its own. Nothing is greyed out: every one of them can be connected. | **Waiting…** for OAuth, **Checking…** for a token, **Loading…** for the project list. | `#cNote` under the step. A cancelled sign-in is "No problem, connect whenever you're ready." — an answer, not an error. | The project step, then Settings again, naming the tool and the project. |
| **Connect → project** | "There is nothing to send to yet." with a link to make one. | **Loading…** in the list. | The error in place of the list. | The chosen project, and what will appear in it. |
| **First run** | The one field, empty, with *Start reviewing* disabled until it holds a name that is not just spaces. | The button is disabled again while the name is saved. | "That name did not save… Try it again." | The bar it was already over, and the first step of the tour. |
| **History** | "Nothing yet. Notes you write show up here, per prototype." | Read from storage in one pass. | An unreadable entry is skipped rather than taking the list down with it. | One row per prototype, newest first, with counts and the builds it was reviewed at. |
| **Read the review** | Nothing showing is nothing to read: the button is disabled, so the empty sheet cannot be reached, and taking the last annotation away in there closes it. | Drawn from what is in memory. A picture still being taken fills in behind its entry when it lands. | An entry whose capture was refused says so in place of the picture. | The prototype's address over a hairline, then every annotation down the page with its number, its labels, what was said and the picture it was said about. |
| **Device wall** | Every device is on by default, so it cannot open empty; turning them all off leaves the dropdown, which is where they come back. | Each frame is a real page load, and each shows its own until it lands. | A site that refuses to be framed says so in that cell instead of showing an empty box. | The devices, at their own sizes, with the page in them. |

## What was missing

Nothing, which is not the answer I expected to write. Three things I went
looking for on the assumption they would be absent turned out to be there
already, and each is now held down by a test rather than by memory:

- **The panel's empty list** has two states, not one. A list with no notes says
  *No notes yet* and what to do about it; a list narrowed to nothing says *No
  note says "…"* and which of a search or a filter emptied it.
- **The report button is disabled with nothing to report**, so the empty
  document cannot be reached by pressing it.
- **Both connect paths have a loading state** — *Waiting…* for the sign-in,
  *Checking…* for a token, *Loading…* for the project list — and the first run's
  button is disabled until there is a name, including against a name of nothing
  but spaces.

One thing the audit corrected in itself: the bar is built before the first-run
modal opens, so it is there behind it. That is right — the modal is over the
page, and what it is over should be the thing the reviewer is about to use.

## What is deliberately absent

- **A loading state for the panel and the note card.** Both are drawn from what
  is already in memory. A spinner for something that is never slow is a spinner
  that flickers.
- **An empty state for the bar.** The bar is present or it is not; review
  switched off is the empty state, and that is the page with nothing on it.
- **An error state for the report tab.** It renders from storage in one pass
  with nothing to fail; a report that could not be *stored* says so back in the
  panel, before the tab is opened.
