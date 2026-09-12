# Annot — user flow audit

The first audit (`docs/AUDIT.md`) went control by control. This one walks the
journeys: what a reviewer actually does, in order, from installing Annot to
handing the report over. Every flow below was driven in the harness.

Verdict: the main journey is clean end to end — first run, first note, connect
mid-session, send, report, come back tomorrow. Three flows are broken, and two
of those lose work. Every one of them is a flow that a real prototype review
runs into on day one: a second tab, a single-page app, and a prototype in an
iframe.

## Severity

| | Finding | Flow |
| --- | --- | --- |
| ~~P1~~ | ~~A second tab on the same site overwrites the first tab's notes~~ — fixed | `tabs.spec.mjs` |
| ~~P1~~ | ~~Route changes in a single-page prototype leave the wrong markers on screen~~ — fixed | `routes.spec.mjs` |
| ~~P2~~ | ~~A prototype inside an iframe cannot be reviewed at all, and says nothing~~ — fixed | `routes.spec.mjs` |
| ~~P2~~ | ~~A marker whose element is gone is drawn as if it were exact~~ — fixed | `routes.spec.mjs` |
| ~~P3~~ | ~~Closing the panel while Browsing leaves no way to open it again~~ — fixed | `keeps.spec.mjs` |
| ~~P3~~ | ~~Sent notes stay in the list forever~~ — fixed, "Clear sent" | `keeps.spec.mjs` |
| ~~P3~~ | ~~Nothing mentions the report until the panel is opened~~ — fixed, the first run's fourth step says it | `tour.spec.mjs` |

## Second pass — the bar, the tour, the history

Everything above was audited against a build with a plate-chain bar, a notes
chip and a gear on it. That bar is gone, Settings and the history live in the
panel header, and the first run now walks four steps. The journeys were driven
again.

| | Finding | Flow |
| --- | --- | --- |
| ~~P1~~ | ~~Opening any dialog during the first run's tour ends it for good~~ — fixed | `tour.spec.mjs` |
| ~~P3~~ | ~~Settings and the history cannot be reached while Browsing~~ — fixed | `history.spec.mjs` |

### The tour died behind a dialog — P1, fixed

`asDialog` clears the coach bubble, which is right for a one-line hint: a hint
has nothing to say behind a dialog. The tour uses the same bubble, so opening
Settings in the middle of it cleared the step away and nothing brought it back.
The tour was over, with no way to it short of reloading the page. The same held
for the device dropdown and for the composer the first step asks you to open.

Covered away and lost are different things. `resumeTour()` paints the step
again when the thing covering it goes — a dialog closing, a card closing, the
dropdown closing — and the step is still put away while they are up, because a
bubble floating over a dialog is two things asking at once.

### Settings and the history in Browse — P3, fixed

Both are in the panel header, and Browse closed the panel, so neither could be
reached without leaving Browse.

Browse closed it for a reason that had expired: a chip on the bar used to be
the only way to reopen the panel, so one left open in Browse could be
stranded. That chip is gone — Feedback opens the list now — and closing the
panel on the way into Browse was taking the only door to Settings and the
history with it. Browse leaves the panel as it finds it. Anyone who wants the
whole page back closes it themselves, which is one press and their choice.

### Walked and clean

- The panel header holds at 1280, 640 and 420px — nothing overflows, and the
  title gives way from 172px to 68px rather than pushing the icons out.
- The ✕ switches review off and it stays off through a reload; the tour
  remembers which step it was on for next time.
- Report is refused with nothing to report, and refused again when a search
  has hidden everything — "Report these 0" rather than a report of nothing.
- The first note written in a device frame opens the composer over the wall,
  records the device, and the list opens over the wall rather than under it.
- Closing the list leaves an open note card alone, and Feedback brings the
  list back.
- Escape answers one thing at a time with pointing and the wall both up.
- With nothing connected, no tool is named anywhere, there is no Send, and
  connecting is two presses from the list.

### On the instruments

Three findings in this pass were the probe's fault, not the build's: a coach
bubble read as "behind the wall" because it takes no pointer events, hidden
controls read as "outside the bar" because a hidden element's box is at 0,0,
and the panel read as "under the wall" because it was measured mid-slide. A
flow audit measures the measuring as well.

## 1. First run to first note — works

Install, open the prototype, click the toolbar icon. The name modal comes up
over the page, the avatar draws itself as the name is typed, "Start reviewing"
brings up the bar, and a one-time bubble says review is on. Click anything,
write, add: the panel opens by itself with the note in it and a second bubble
saying what to do next. Nothing is asked twice, and nothing has to be
connected.

One gap: **the report is never mentioned until the panel is open.** The whole
product works with no tool connected, and the way you get value out of it is a
button the first-timer has not seen yet. The first bubble could say it.

## 2. Connecting a tool mid-session — works

Settings → Destinations → Connect → pick the tool → paste a token or run OAuth
→ choose a project → Done. Done returns to Settings, closing Settings returns
to the page, **and the panel that was already open has already changed its
primary button to "Send 1 to Asana"** with the copy underneath naming the
project. No reopening, no reload. Notes written before connecting are sent
like any other.

## 3. Writing and refining — works

Hover, click, dictate or type, Tidy, priority, labels, add. Then edit it,
retake its picture, filter the list by priority or by sent. The number on a
row is the reviewer's number and does not move under a filter. (Resolving was
walked here too, and has since been taken out.)

## 4. Send — works

Queued → sending → sent, per note, persisted as each one lands. A failure
mid-batch leaves the rest pending and never duplicates. Pressing Send again
finishes the job. Errors say what happened and what to do.

## 5. Report and handoff — works

The report opens in its own tab, sections by page, priority groups, before and
after pictures, the version. Save as PDF prints it. Nothing is uploaded.

## 6. Coming back tomorrow — works

Review stays on for the site. The bar comes back on its own, the count on the
chip says how many notes are waiting, the notes and their state are all there.
Switching review off and on again keeps everything.

## 7. Two tabs on the same site — fixed

*Was: broken, and losing notes.*

Open the prototype in two tabs. Both have the bar. Write a note in tab A: tab
B never hears about it — its count still says nothing and its panel is empty.
Then write a note in tab B, and **tab B saves its own stale list over tab A's**.
Reload tab A and the note it wrote is gone.

Driven: A writes one note (A shows 1, B shows 0), B writes one note (B shows
1, not 2), A reloads and shows 1 — B's note. A's is gone for good.

Nothing listened to `chrome.storage.onChanged`, and `persist()` wrote the
whole array. Two tabs on the same prototype is not an exotic case — it is what
happens when a reviewer opens a page in a new tab to compare it with another.

Now every change goes through `commit()`, which re-reads the stored list,
applies the change to that and writes it back, and both tabs repaint from
`storage.onChanged`. Covered by `tabs.spec.mjs`.

## 8. A single-page prototype — fixed

*Was: broken, with markers over content they had nothing to do with.*

Markers are filtered by `location.pathname` at render time, and nothing
re-renders when the route changes. Push a new route and the old route's
markers stay exactly where they were, over content they have nothing to do
with. Go back, and they are still there — right by accident.

Driven: one note on `/demo/index.html`, `history.pushState` to `/demo/other`,
marker still on screen.

Notes also keyed on `pathname` alone, so `#/pricing` and `?tab=pricing` — the
two commonest prototype routers — were the same page as far as Annot was
concerned.

A screen is now the whole address after the origin, and route changes are
watched for: `popstate` and `hashchange` are events, the page's own
`pushState` is not visible from a content script at all, so the Navigation API
covers it where Chrome has it and a cheap string comparison on a timer covers
it where it does not. Covered by `routes.spec.mjs`.

## 9. A prototype inside an iframe — fixed

*Was: nothing happened at all, silently.*

The content script is top-frame only (`all_frames` is not set), so inside an
embedded prototype there was no highlight, no click, no note — and no
explanation either, because nothing in the frame was listening to say one.

The pointer cannot be intercepted over a frame, so Annot now covers each one
while review is on: a dashed cover carrying "Embedded page · open in its own
tab ↗", and a click on it writes a note about the frame itself. Browse takes
the covers away, because Browse is for using the page.

## 10. The page changed under the notes — fixed

`locate()` falls back to the note's absolute coordinates when the element is
gone, which is right, but the marker used to be drawn exactly like any other.
It is now dashed and says "approximate" on hover, and the note says the same.

## 11. Reviewing at phone width — works

The bar's mobile button narrows the document to 390px and dims the rest.
Clicking, writing and capturing all work there: the crop comes back the right
size, and the note carries the narrowed viewport in its metadata.

## 12. Browsing rather than reviewing — fixed

Switching to Browse stops the highlighting, which is the point. The notes chip
is hidden in Browse, and the panel used to be able to stay open with no way to
reopen it once closed. Browse closed the panel with the switch for a while
after that; see the P3 above for why it no longer does.

## 13. A review that runs for weeks — fixed

Sent notes used to stay in the list forever, with only Clear list — which
takes everything — to empty it. "Clear sent" now takes the ones that have
already gone somewhere and leaves the rest, and it is undoable like every
other removal.

## 14. Turning it off and taking the data back — fixed

Per site: Clear list, or Clear sent. Per tool: Disconnect. Everything at once:
Settings → This browser → "Remove everything Annot has stored", which clears
both storages and takes the overlay down with it. `docs/PRIVACY.md` says so.

## Fix order

1. **Two tabs** — listen to `chrome.storage.onChanged` for this origin's notes
   and re-render; merge rather than overwrite on write.
2. **SPA routes** — watch `pushState`/`replaceState`/`popstate`/`hashchange`,
   re-render markers, and key notes on the whole route rather than `pathname`.
3. **Iframes** — inject into frames, or say plainly that an embedded prototype
   has to be opened in its own tab.
4. **Approximate markers** — draw a marker whose element is gone differently,
   and say so on its note.
5. **Browse** — keep the chip, or close the panel with the switch.
6. **Clear the sent ones**, and a clear-everything in Settings.

## What is left

Only the first-run copy: the coach bubble that says review is on could also
say that a report is how the notes come out, since nothing else mentions it
until the panel is open. Everything else on this list is fixed, with tests:
`tabs.spec.mjs`, `routes.spec.mjs` and the additions to `keeps.spec.mjs`.
