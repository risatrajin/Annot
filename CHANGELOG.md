# Changelog

## 0.2.0 — 2026-10-04

Second release. Reports first and only reports, the overlay in two languages,
and the report is now the same page the reviewer read before pressing the
button.

**Nothing has to be connected, and in this build nothing can be.** Settings has
five tabs and Connection is not one of them. Google Docs, Notion and ClickUp
are written and driven end to end by the suite alongside Asana, but Asana's
OAuth app and Google's are yours to register and Google has no token to paste
instead — so a Connection tab here would be a list where half the rows could
only explain themselves. It comes back the day there is a client id to fill in;
a reviewer who is already connected keeps the tab, because a connection nobody
can change is worse than one nobody can make. Everything below about the four
destinations is about code that is in this build and not reachable from it.

**The review, on one page.** *Read the review* lays every annotation down a
single sheet, and the report is now that same sheet on paper: the number on a
black disc down the margin with a thread running to the next, the labels across
the top, and the picture it was said about. It was a column of rounded cards on
grey, which is what the panel is and what a reader holding paper has no use
for. An annotation already in the tracker says so; one reviewer's name, browser
and screen size are said once on the cover instead of under every entry.

**Settings.** Who is reviewing across the top, five tabs over one pane. Anything
that is a choice between things you can see is shown as those things — marker
size as three discs, the pointer as the four pointers, how much page a picture
holds as the page dimmed around what is kept — rather than as a dropdown, which
is the one control that can show none of it. A field says its state in its
border and nothing else. Labels are reordered by dragging the handle in front
of them; Test and Add stand inside the fields they act on, and are not there
until there is something to act on.

**The keyboard.** One key each, no modifier: `n` writes a note on whatever the
highlight is around, `l` the list, `b` Browse, `d` every screen at once, `r` the
review, `?` a card saying all of it.

**Two languages.** Every word a reviewer reads is a key in `_locales`, in
English and Bengali, and the source carries the key and nothing else.

**The device wall** shows fourteen current devices, wraps to as many rows as it
needs, and Fit now fits both directions — it measured the height alone, and ten
of the fourteen stood off the right edge behind a sideways scroll nobody goes
looking for.

**Pictures are sharper**, three ways: a note written on the wall is
photographed with the wall back at 1:1, nothing is ever drawn larger than its
own pixels, and the lightbox's multiples are of the size the picture was on
screen rather than of its own pixel count — so 2× on a 2× capture is one image
pixel to one device pixel.

**Fixed**

- Four screens of English in a Bengali overlay. Every destination's connect
  steps, the box it asks you to paste into, the page its steps happen on and
  what it says when there is nowhere to send notes yet were written into the
  adapters rather than into `_locales` — and so were the two lines a note gives
  for why its marker is where it is, because `anchor.js` was never on the
  reconciler's list at all. The reconciler reads a whole sentence wherever it
  is written now, not only one a line is visibly about to show.
- The tour said the wall puts the page on "ten devices" while there were
  fourteen. There is no count in it now — the list grows and shrinks, and a
  number in copy nobody updates is a number that goes wrong.
- The sheet printed "No label" on an annotation that had none, which is a
  label saying there is no label. The report, which is the same page on paper,
  printed nothing — and nothing is what the row says best.
- Pressing a row for an annotation on another screen worked the second time
  and not the first. What was pressed is kept in storage across the navigation
  it causes, and that write was made and not waited for: `location.href`
  throws the content script's world away, and a `set` still in flight goes
  with it. And where the screen differs only by its hash, nothing loads at
  all, so nothing mounted to collect it either. The second press worked
  because by then it was no longer another screen.
- An annotation whose element the prototype no longer has anywhere did not
  look any different from one that was fine, and its card offered four things
  to do with it — edit it against nothing, photograph nothing, copy a
  reference to nothing, point at nothing. The card is two buttons now, Fixed
  and Remove, and the row wears a quiet "Gone" so a list can be answered
  without opening each one.
- On a note whose marker is a guess, "Point at it" sat in the middle of the
  sentence explaining why — breaking it across the button and leaving the last
  word on its own beside a control twice the height of the type. It is a line
  of its own under the reason now, and the reason itself is two lines rather
  than three.
- Pressing a row went to the right page and then did nothing at all — no card,
  no marker, no word about why. Three causes, all of them the same mistake
  about what a screen is. A trailing slash counted as a different screen, and
  every router adds or drops one a tick after it loads. The note was only
  opened if the address still matched on arrival, so a redirect the app took
  meant silence. And the card that did open was closed again by the app
  settling its own address, which arrives as a screen change — the reviewer saw
  it appear and vanish, which is indistinguishable from the press doing
  nothing.
- Pressing a row for a note on another screen could take the reviewer off the
  origin review was switched on for, and Annot was then simply gone — no bar,
  no panel, nothing but the toolbar icon to switch it on again. A screen is
  identified by its route, which has no origin in it, so a note written before
  the prototype's address changed sent the page to the address it remembered.
  It goes to that route on the origin it is already on.
- Settings said "there is more below" by fading the copy out into white,
  which reads as a broken sentence rather than as an edge — the scrollbar here
  is an overlay one that takes no width at all, so something had to say it. It
  is a hairline at the edge now, and the row cut in half by that edge is the
  signal every scrolling list already uses.
- Browse left the markers on the page. Browse is the page on its own, and a
  marker is a button: it covered the very thing it was written on, and
  pressing the page there opened Annot's card instead of doing what the page
  does.
- The cover claimed every annotation was written at one screen size when they
  were not. A note written on a phone records no desktop size — the device has
  already said it — and the cover read that absence as agreement, so a review
  of one desktop note and one phone note told the reader both were the
  desktop's.
- A toast ran off the side of a narrow window. It steps clear of the panel,
  and below the width where the panel pushes the page there is nothing beside
  it to step into.
- Every picture ever taken on the device wall was of the wrong thing. The
  shutter hides Annot's furniture so none of it lands in the photograph, and
  it does that by hiding the host — which the wall lives inside. So the phone
  being photographed was hidden too, `captureVisibleTab` came back with the
  desktop page behind it, and the crop cut that at the device's coordinates.
- Pressing a device note's row took the reviewer to the right phone showing
  the wrong screen — where that note has no mark at all, since its element is
  not there. The frame goes to the note's screen now. A device note also went
  down the branch that leaves the page for another route, which sent the whole
  page to a phone's screen and shut the wall.
- "Point at it" on a note written on a device put the panel away and then had
  nowhere to point: the frame's click handler wrote a new note instead of
  ending the repoint, and what it recorded would have been the page's route
  and coordinates rather than the phone's.
- A device showed the marks for every screen at once. The page's markers have
  filtered by route from the start and the wall's never did, so a note written
  on one screen of a phone was drawn on whichever screen that phone had got to
  — and since its element is not there, each one sat at the coordinates it was
  written at, calling itself approximate, over a screen it has nothing to do
  with. Nothing repainted them when the frame's own route changed, either.
- The same thing inside the device wall. A scroll event does not cross a
  document boundary either, so nothing on the page heard a phone scrolling —
  and the frame's own listener was on its `window`, which a pane inside it
  never reaches. Marks sat still on the device while the screen moved under
  them.
- Pressing the row of a note written on a phone now opens the wall on that
  phone — and on that phone alone, with one frame loading rather than
  fourteen. It scrolled the desktop to the phone's coordinates, which are
  nothing out here, and said to press the phone on the bar instead.
- Markers stayed where they were on screen while the page scrolled under
  them. They are placed in document coordinates, which is right when the
  document is what scrolls — and most prototypes are app shells that scroll a
  pane inside themselves instead, so `scrollY` never changed, nothing told the
  overlay anything had moved, and a number sat still while the thing it was
  about slid away. Every scroll is heard now, not just the window's.
- And the picture put the page back wrong for the same reason: the shutter
  scrolls what it is photographing into view, and the restore only ever moved
  the window — so a reviewer's pane was left somewhere they had not put it.
- A new annotation no longer starts on a priority. The setting that picked one
  was offered on the reading that a reviewer working a backlog of "Should"
  should not have to say so forty times; what it did was put a judgment on
  annotations nobody had judged, and because it lives in `sync` it followed the
  reviewer between machines and survived reinstalling the extension. The
  starting label stays.
- A preference that changed itself. The choice rows in Settings stand in a
  pane that scrolls, and an up or down arrow meant for that pane walked the row
  under the focus instead — coming round, so from "none" one press backwards
  picked the last option. On the row that says what a new annotation starts as
  that option is Nice, so every annotation after it arrived already marked, and
  nothing said why. Left and right walk these rows now, and stop at the ends.
- A create is no longer repeated on a guess. A 5xx or a dropped connection
  says nothing about whether the destination made the thing, and none of these
  APIs takes an idempotency key to settle it — so a retry was a coin flip
  between recovering and writing the annotation twice. The retry asks the
  destination what it has between attempts instead, which is the only state in
  which trying again cannot duplicate anything.
- A destination that quotes the token it refused no longer gets to print it.
  The AI provider's half of that rule had `hideKey` from the start; the
  destination's half had nothing, and the credential there is a personal
  access token with the run of the account rather than a key in a masked
  field.
- Send obeyed nothing. The report has always been of what the list is showing;
  Send counted every note regardless, so a list narrowed to one still offered
  to send three, and a list narrowed to nothing still offered to send them all.
  The one action that cannot be taken back was the last one ignoring the
  filter.
- Narrow, the bar dropped the word "Browse" — the only way out of review and
  back to clicking the prototype — and kept the one naming the mode the switch
  was already showing.
- Overlay furniture was photographed into screenshots: a note taken after
  another came out with "Added." across it and the first note's marker in it.
- The report's numbers and its buttons were drawn in the colour of what they
  stood on, and a switch's knob was the colour of the track it had slid onto.
- A page that sets CSS `zoom` on `<html>` no longer moves the overlay with it,
  and the overlay no longer inherits a page's `dir="rtl"`.
- A page that stops every event at the document no longer leaves the overlay
  looking alive and doing nothing.
- After a 401 the panel says the sign-in has to be renewed instead of offering
  to try a batch that cannot succeed until it is.
- When the extension is reloaded or updated under an open page, the overlay
  stands itself down and leaves the page as it found it.
- "Clear list" and "Clear sent" are gone: ticking rows and pressing Remove is
  how a list is emptied, and that one is undoable.

**Connecting, on a real account**

- Notion, ClickUp and Google Docs read every page of what they ask for, not
  the first hundred. Each of those APIs pages at a hundred and expects to be
  asked for the rest; a fake holds three rows and agreed with the adapters. On
  a real account it cost the two things that matter most: the Drive folder or
  Notion page you keep reviews in was not in the list to pick, and — worse —
  the prototype's own parent could not be found on the second send, so the
  review landed in two places. The `Annot ref:` a half-sent batch resumes from
  reads the same pages, so an annotation past the first one was written twice.
  The fakes page now too, and with the paging taken back out both Notion and
  ClickUp make a second review beside the first.

**Connecting, on screen**

- Each destination that asks for a pasted credential now says how to get one,
  in steps above the box rather than a paragraph under it, with a button that
  opens the page those steps happen on. Notion's carry the half nothing in
  Notion asks for — a page has to be shared with the integration — which was
  the difference between a list of pages and an empty one with no reason given.
- Pressing a destination answers in the same frame. It sent two messages to a
  service worker that may be asleep with nothing on screen between the press
  and the answer, so the row looked dead for as long as it took to wake up;
  the row says what it is doing, and `choose` hands the settings back with it.
- A card that steps in for one already standing no longer plays an entrance of
  its own. It is the same card showing a different step, and growing a second
  one where the first was is two animations for one thing.
- Notion's mark is the Notion mark.

**Hardened for the store**

- `report.html` is no longer web-accessible. It is opened by the extension with
  `chrome.tabs.create` and never by a page, and listing it let any site both
  frame it and prove Annot was installed.
- The service worker answers only Annot's own pages and content scripts
  (`sender.id`), which is what keeps that true if `externally_connectable` is
  ever added.
- A priority's class name comes from the fixed three and nothing else. A label's
  always did; a priority was going into the attribute on the strength of being
  Annot's own word, which it is until a note from another build says otherwise —
  and the report is an extension page.
- A new adversarial pass covers the case the others did not: the prototype
  under review as the attacker. Its title, the words its elements say and the
  address it is at are all copied into the annotation without being asked, and
  printed in a tab at the extension's own origin.

## 0.1.0 — 2026-09-11

First release, unlisted on the Chrome Web Store.

- The notes panel is rebuilt to its own Figma (Mavcil 85-1051): a grey tray
  with the title, the four tools and the search on it, and one white card under
  them holding the list. A row is now a label tile beside its body, the tiles
  strung together by a short connector; the body carries the note's number, the
  device it was written on and the day, then the title. Pressing a tile is how
  a label is chosen — a note with none shows a +. The five labels Annot ships
  with have a picture of their own.
- The All / Must / Should / Nice chips are gone. The filters and the order are
  behind the sift button beside the search, which carries a dot when the list
  is narrowed or reordered.
- Black is the panel's primary now, the way it already was on the composer and
  the note card.
- Resolving a note is gone: the tick beside every row, Resolve/Reopen on the
  selection bar, `r` on the keyboard, the "Open first" order, the check on the
  note's card, the resolved counts in the panel header and in the history, and
  the report's "Resolved" section. A review says what should change; whether it
  was changed is answered where the notes were sent, not by a second tick kept
  in one browser that nobody else can see. Notes written before this still
  carry `resolved`, `resolvedBy` and `resolvedAt` and load like any other note
  — nothing reads them now but `touchedAt`, which still counts the time one was
  resolved as a time that note was touched.
- Browse no longer closes the notes panel. It closed it because a chip on the
  bar used to be the only way to reopen it, and a panel left open in Browse
  could be stranded; that chip is gone, and closing the panel was taking the
  only way to Settings and to the history with it. Anyone who wants the whole
  page back closes it themselves.
- A dialog opened during the first run's tour used to end it: the step was
  cleared away behind the dialog, the way a one-line hint is, and nothing
  brought it back. It waits behind a dialog, a card or the device dropdown
  now, and comes back when they go.
- The panel header has a clock: everything reviewed in this browser, one row a
  prototype, with its counts, when it was last worked on and which builds it
  has been reviewed at. A row that is not the one in front of you offers to
  open where that review was left. Nothing new is stored for it — every note
  already stamps when it was written, changed, resolved and sent, so the list
  is a reading of what the notes remember rather than a record kept beside
  them.
- Four things that had to keep clear of the notes panel still assumed it was
  380 wide, which stopped being true when it was made to give way on a small
  window: a toast slid too far, and note cards and coach bubbles were pushed
  further left than they needed to be. The measurement is published once now
  and read by the CSS as well as the code.
- Nothing in the bar can spill out of it any more. On a narrow window an icon
  used to end up over the Feedback label and eat its clicks. What is given up,
  in order, is Browse — the switch beside it already says which mode is on —
  and then the desktop/mobile pair, because the device wall wants a window it
  can put ten frames in. The switch and the ✕ never go.
- The first run walks through four steps: write one, there it is, and every
  screen, when the list is done. Each one gets out of the way the moment the
  reviewer does the thing it is about — a note written, Feedback pressed, the
  devices opened — so it is a tour that is used rather than watched. Next
  carries the two that are read rather than done, and Skip ends it. It runs
  once, and not at all for an install that has been reviewed on before.
- The bar holds its ground on a narrow window. Zooming a page is narrowing it
  in the units the overlay is written in, and the bar was centred in what the
  panel left without being held there: at 150% it went off the left edge, and
  at 200% it sat under the panel. It is kept inside what is free now and
  narrows to fit, the panel gives way too rather than taking three quarters of
  a small window, and the label that goes first is the mode that is off — the
  lit one keeps its count.
- The bar is its own Figma again (Mavcil 73-245): one pill standing on the
  bottom edge of the page, with a concave tail flaring out of each corner,
  Browse and Feedback either side of the switch, and the viewport pair and ✕
  on the right. Hovering an icon grows a disc under it.
- Pressing Feedback brings the notes panel with it, and brings it back after
  the panel's own ✕ has closed it — the switch does the same, and Browse puts
  it away. There is no notes chip any more, so the count rides in the
  Feedback label.
- The bar no longer carries the avatar, the name or the settings gear. The
  name and picture are Settings → Profile, and Settings is the panel header's
  gear. The plate chain, its SVG union outline and renaming in place went with
  them — about two hundred lines of geometry for a shape that is now one
  rounded rectangle.
- A toast no longer takes clicks. It is something to read, and the sticky one
  that says what "Point at it" is waiting for sat over the bottom of the page —
  which is exactly where a note near the foot of a long page is pointed at.
- How much page a picture holds is a setting now (Settings → Reports): just
  the element, with some page around it, or the whole screen. Every picture
  was taken the middle way, which padded a 40px icon up to a 520×280 box and
  cropped a layout problem down to something that could not be read. It is one
  setting rather than a choice on every note — a reviewer's notes on one
  prototype are mostly the same kind of note.
- The element a note is about sits on a ring of white in its picture, rather
  than being separated from the dimmed page by a hairline. A small control —
  an icon, a button — read as part of the dim once the picture was shrunk into
  a report; now it is found at a glance, and still at thumbnail size.
- Send says what it is about to do before it does it — how many notes, into
  which parent, in which container, on which destination. It is the one thing
  here that leaves the browser and cannot be taken back.
- A half-finished batch offers "Try them again" as a button, rather than
  telling the reviewer to press Send a second time.
- A note records the build it was written against. The row says so when it is
  not the build being looked at, the report says it under each note, and the
  list can be put in build order — which appears once the notes have seen more
  than one build. Nothing new is stored: the history is what the notes
  remember.
- The device wall can be turned on its side. Every device swaps its numbers,
  and so does the label a note records: a note written at 852×393 is not a
  note about 393×852.
- The frames can be made to scroll together, which is the point of putting
  them side by side.
- One device can be looked at on its own, from its own caption, and Zoom's
  "Fit" now fits what is on the wall rather than the tallest device there is.
- Notes written on the same thing are gathered into one marker with their
  count on it, and pressing it opens a small list to pick from. They used to
  stack until only the last number could be read or pressed.
- The markers can be put away from the panel's header without leaving
  Feedback: the page is still hovered and notes can still be written, which
  is the difference between this and Browse.
- A note whose selector no longer matches anything is found by what its
  element said when the note was written, rather than dropping straight to the
  coordinates it was written at — which, after a rebuild, are usually a
  different part of the page. Only ever when one element says it: two saying
  the same thing is not a way to tell them apart. The marker is still marked as
  a guess, and now says which of the two kinds it is.
- A note that has lost its element can be pointed at one again. "Point at it"
  on the note waits for one click on the page and rewrites everything that
  says where the note belongs, leaving what it says and the picture of what it
  was written on alone. It says what it is waiting for until it is answered,
  and Escape calls it off.
- The report is of what the panel is showing. A filter and a search are how a
  reviewer says which notes they mean, and the report quietly included the
  other four; now the button says "Report these 3 (PDF)" and the report's
  cover says "3 of 7 notes" and what narrowed it.
- The report puts what is still open above what has been dealt with, under a
  "Resolved" heading of its own. They were mixed into the same run, so a
  reader had to read every note to find out which was which.
- A report can be saved as one self-contained HTML file — every picture in it
  is already a data URL — so it can be sent to someone who has no Annot. The
  bundled font and the report's own two buttons are left out of that copy,
  because neither works away from the extension.
- A new note opens already carrying the labels the last note on this prototype
  had, so a pass over ten screens is not ten trips to the same menu. It shows
  in the line at the top of the card, and closing an untouched composer still
  asks nothing. Priority is not carried: how badly one thing is wanted is a
  judgment about that thing, and having none is a real answer.
- A picture can be pasted into a note — a design the build should have
  matched, a screenshot from somewhere else. It is scaled down and re-encoded
  before it is stored, shows under the field while the note is being written,
  and appears on the note and in the report. It can be pasted into a note that
  is already written, and taken off again.
- The card offers lines already written on this prototype, newest first and
  each only once, and puts the picked one in at the cursor. A review repeats
  itself, and this offers what was actually written rather than a list of
  generic lines somebody would have to author and keep. The tool is only there
  once there is something to offer.
- The panel has a search box. It reads everything a row shows — title,
  description, the element, who wrote it, the screen, the priority, the
  labels — and every word typed has to be somewhere in it, so two words narrow
  the list rather than being looked for as a phrase. Escape in the box clears
  it and gives the whole list back.
- The list can be put in an order: as written, by priority, by screen, or open
  first. Every order but "as written" says what it grouped by above each run
  of rows, with a count of what is shown. A note keeps the number it has on
  the page whatever the list is showing.
- Notes can be ticked in the panel and handled together: one label added to
  all of them, all of them resolved — or reopened, when every ticked one is
  already resolved — and all of them removed, as one action with one undo.
- The list is walked with the arrow keys, ticked with space, resolved with r
  and opened with Enter, and "/" reaches for the search box. The focus stays
  where it was through the repaint each of those causes.
- Editing a note opens the card it was written in — one field, the labels and
  priority in blue, the mic, and a black Save — rather than a form of its own
  with a title box, a description box and rows of chips. Tidy is there, on the
  one field.
- On a note's card, who wrote it moved above the number, and resolving moved
  out of it: that belongs to the list, where a reviewer works through notes one
  after another. A note resolved there still says so on its card.
- The picture in a note opens full window when you press it: fitted to the
  screen, its own pixels on a second press, arrows between the before and the
  after when there are two, and Escape or a press anywhere off it to close. A
  screenshot that could only be seen at 324 by 202 was evidence nobody read.
- Screenshots are kept at better quality and at the density of the screen they
  were taken on, up to 2400 across — worth zooming into now that you can.
- A note's picture is a spotlight: the element as it really is, the rest of the
  page dimmed around it. The dashed box and the green dot had to be looked for,
  and were lost when a report shrank them.
- The picture is framed on where the element is when the shutter goes, not
  where it was when the note was started, and an element off the bottom of the
  screen is scrolled to first and the page put back after. A page that moved in
  between — a lazy image, a sticky header, a click that scrolled a button into
  view — was leaving the crop around whatever had moved into those coordinates.
- Pressing a marker again opens the note in its own design: 372 wide with 10px
  corners, the note's number and its labels over the title, the picture it was
  written with, and one row of actions — remove, edit, copy the reference, mark
  it resolved, and Retake as the black pill on the right. Everything the old
  card could do it still does; the buttons became the icons from the design,
  and resolved is now the check among them rather than a checkbox.
- A marker that is not sure where it belongs is muted, not dashed. The dashed
  border read as a cog on a 30px circle, and as a broken one inside a device
  frame, where the wall scales it down.
- A note written on a device is marked on that device and nowhere else. Its
  marker was also being drawn on the desktop page, at the coordinates it had
  inside a 384-wide phone, which put its number in the sidebar. Opening it from
  the list on the desktop now says which phone it was written on and opens in
  the middle of the screen instead of somewhere arbitrary.
- The marker that follows the composer while a note is being written on a
  device is no longer drawn over the wall. It is placed in page coordinates,
  so on the wall it appeared on whichever phone happened to be at those pixels
  — a note being written on one phone showing its number on another. It was
  meant to be hidden all along; the marker's own `display` was overriding the
  browser's `hidden`.
- Opening the device wall puts the page's own markers away. They were left up,
  drawn in page coordinates, so a note written on the desktop page floated over
  whichever phone happened to be at those pixels — or in the gap between two of
  them — and a note taken on a device could appear twice, once on its device
  and once as a leftover. Closing the wall has always repainted; opening it now
  does the same. The covers over embedded pages go with them.
- A marker on the device wall is drawn on the element the note was written on,
  the same as on the page: it was drawn at the coordinates the note recorded,
  which is right until the prototype grows a banner or the frame is reloaded
  onto a page that has moved on. A note whose element is not on that device any
  more now falls back to those coordinates and says it is a guess, instead of
  quietly pointing at whatever is there now.
- A note stays on the thing you clicked on pages that show the same screen more
  than once — a device preview with five phones side by side, a component in
  three states. The marker was going to the first copy in the page, because the
  selector it was found by matched all of them. A selector now goes on walking
  up the page until exactly one element answers to it, a note records the box
  it was written on so the next load can tell the copies apart, and while you
  are still on the page it was written on nothing is looked up at all: the
  element itself is kept. A note too old to have a box, on a page where several
  copies still answer, goes back to the coordinates it was written at and says
  it is a guess rather than picking one.
- Edit opens on the note as it stands. The title field was coming up empty, so
  every edit began by deleting the title, Save refused until it was retyped,
  and Cancel always asked about changes no one had made.
- A note opened from a device frame appears beside its own marker instead of
  at the page coordinates under the wall, no longer calls itself approximate
  when the element is right there in the frame, and retakes its screenshot
  against that device.
- A recording longer than a minute is no longer thrown away. The hidden page
  that holds the microphone was closed after sixty seconds of quiet, and a
  recording is quiet — so anything said past the minute mark vanished with it,
  without a word on screen. It now asks whether anyone is still speaking before
  it closes, and the two-minute ceiling closes the recording off and keeps it
  instead of only sending a message about it.
- Speaking into a note counts as work worth keeping. Pressing "Add to list"
  mid-sentence writes down what you said and puts it in the note instead of
  discarding it; a page that changes screens leaves the card standing; and
  closing one asks first. Escape stops a recording, and will not close the card
  while words are still on their way back from the provider.
- Two notes cannot fight over one microphone. A second note pressing record
  used to be handed the first one's audio; it is now told to finish that one.
- What the mic is doing is announced to a screen reader, not only shown —
  "Listening…", "Writing down what you said…" and every error.
- Dictation stops at the same length limit typing does, and says when it had to.
- A key added in another tab or on another machine reaches this one: the mic
  becomes a recorder there and then, and says so, instead of staying a signpost
  until the page is reloaded.
- The mic records again, and this time it works in every browser. Annot captures
  the audio itself and the provider you already gave a key to writes it down —
  press to start, press to stop, and the words land in the note. It never goes
  near the speech API Brave switches off, which is why it works there, and it
  works on http prototypes too.
- Seven providers to choose from, not three: OpenAI, Google Gemini, Groq,
  Mistral, Kimi (Moonshot), DeepSeek and Anthropic. Four of them can hear —
  OpenAI, Gemini, Groq and Mistral — and Groq's Whisper is the cheapest and
  fastest way to get a spoken note written down. The ones that take no audio
  say so where you pick them, so the mic is never a button that fails.
- "Google" is called Google Gemini now, which is what it always was.
- One key, three things. The switch in Settings → Writing help now buys Tidy,
  Summarize and the mic together; there is no second switch to find. Claude
  takes no audio, so an Anthropic key leaves the mic as a signpost and Settings
  says so.
- The card the mic opens without a key now says what the mic would be with one
  — that it records and writes the note for you — and has a button straight to
  the switch. There was no way to find out from the mic itself that the other
  half existed.
- The microphone is asked for once, on a page of Annot's own, and never again on
  any site — and only ever when there is a key that can turn a recording into
  words. Without one, nothing is opened and nothing is recorded.
- Dictation without a key is still your computer's own.
  There is no speech recognition in the extension: the mic under a note puts
  the cursor in the field and tells you which keys start dictation here — fn twice on a Mac, Win + H on
  Windows, and on anything else that your system's dictation will land in the
  field. What it types is typing, so it goes into the note like anything you
  wrote by hand, and Cmd/Ctrl+Enter still sends it.
- Which keys start dictation is a guess, and the mic asks rather than assuming.
  macOS offers four dictation shortcuts and separately lets the Globe key be
  rebound, so "press fn twice" can open the emoji picker instead. No extension
  can read that setting, so the first press opens a card that says what the mic
  does and asks which shortcut is yours, with the line changing as you pick.
  After that the mic goes straight to the field, and "Not these keys?" under it
  opens the card again. Settings → Voice holds the same choice.
- The dictation card says plainly that neither it nor the mic starts anything,
  and that picking a shortcut in Annot does not change the shortcut on your
  machine — it only tells Annot what to remind you of. Both were readable the
  other way round, which meant picking the keys you wanted, pressing them, and
  getting nothing. macOS ships with dictation switched off, and the card now
  says where that switch is too.
- The shortcut is shown as keys, not just described: fn, ⌃, ⌘ and the rest
  appear as key caps beside the words, one cap per press, and the keys you type
  yourself become caps the same way. The words stay — a screen reader would
  read ⌘ as "place of interest sign" — so the caps are hidden from it and the
  sentence carries the meaning.
- The presets are only what a system ships with, so the last one is a field:
  pick "Some other keys" and type what you actually press — fn + K, Ctrl + Alt
  + D, whatever it is — and that is what the line says back. Typed rather than
  recorded, because the fn key sends no keystroke a browser can catch, and it
  is the commonest answer of all.
- The first note you write says how to dictate without being asked, once, so it
  is possible to find out at all. After that the line only appears when the mic
  is pressed, and goes as soon as you type or after six seconds.
- Gone with it: the offscreen document Chrome's recogniser ran in, the page that
  asked for the microphone, the grey interim words while it listened, and the
  dictation language in Settings — the operating system already knows what
  language you speak, and none of the audio was ever Annot's to handle.
- What settled it: Brave, which is what Annot is reviewed in, ships Chrome's
  speech API with Google's backend switched off. It exists, it passes every
  feature check, and then it dies with a network error a second in — on every
  site, with nothing to turn back on. A mic built on it looks healthy and is
  not, and there is no way to tell beforehand.
- Escape closes whatever is actually on top: a dialog over the device wall was
  leaving itself open and closing the wall behind it, and a dialog whose focus
  had wandered could not be closed with Escape at all.
- A button on the bar that fails now says what went wrong, rather than looking
  like it did nothing.
- The bar's icons are outlines at rest and fill in — the design's own filled
  drawings, cross-faded with a small lift — on hover and while what they stand
  for is on.
- The notes icon and its count moved inside the Browse/Feedback plate, behind
  a hairline, and the count is a number beside the icon rather than a badge
  over it. The icon fills with Feedback and empties in Browse.
- The bar ends with a ✕ that switches review off for the site.
- A note written on a device now keeps its marker on that device, where it was
  written, and the marks scroll with the frame. They were being drawn on the
  page behind the wall, which put a note's number over whichever device
  happened to be at those pixels.
- The mic is always in the composer's toolbar.
- The composer is the Figma design: a 320px card with the grip and ✕ across
  the top, what has been picked in blue under them, one field, a hairline, and
  a row of tools — labels, priority, the mic — beside a compact "Add to list".
  Tidy is not on it: a note is written here and tidied where it is edited.
- The grip drags the card out of the way, and what is written comes with it. What is
  picked reads back at the top of the note. The first line written is the
  note's title, everything under it the description — so a note is one thing
  to write rather than a form to fill in.
- The wall's device dropdown is a checkbox list: white names, a lime tick for
  what is shown, and a name that stays readable when it is not. It stays open
  while several are switched, has a close button of its own, and closes on a
  click outside — which it was doing on every click, including its own rows.
- A device arriving on the wall or leaving it is animated rather than blinking
  in and out of the row.
- Four more devices — Galaxy S24 Ultra, Galaxy A55, Pixel 9 Pro XL and an
  iPad Pro 13" — and the two Galaxy Z Fold shapes now sit together after the
  phones.
- The mobile button opens every screen at once; desktop closes it. The picker
  over the bar is gone, and so is narrowing this page to a phone width — which
  could only ever apply a width, and left the page's own breakpoints answering
  the window. Which devices are on the wall is a dropdown in its own header.
- The device wall is for reviewing, not only looking: hover and click work
  inside every frame, and a note written there records which device it was
  written on — shown on the row, the note and the report. The bar and the
  panel stay in front of the wall rather than being covered by it.
- The device list scrolls inside its card, so "See every screen at once" is
  always reachable.
- "See every screen at once": every device in a frame of its own size, side by
  side, live. A frame is a real viewport, so the height applies and the page's
  own breakpoints answer it — which narrowing the document could never do.
  Zoom to fit or to a fixed scale, reload them all, and a site that refuses to
  be framed says so in its own cell.
- The device list is current: a Galaxy Z Fold in both shapes, Galaxy S24,
  iPhone SE, 15, 16 Pro and 16 Pro Max, Pixel 9, iPad mini and iPad Air.
- The bar's mobile button asks which phone: six devices with Chrome's own
  numbers, from 360×740 to 768×1024, over the bar, with the choice kept in
  sync. A layout that holds at 430 can still break at 360, so one size was
  never enough. Only the width can be applied — an extension cannot change the
  window's height — so the height is drawn across the page as the fold, and a
  note written at a phone size records the device and both numbers.
- With nothing connected, nothing names a tool: the "Send to … automatically"
  switch is not there at all, and disconnecting one tool stops the copy
  referring to it. Annot works with more than one destination, and the core no
  longer says "Asana" anywhere.
- Settings reads as one form again: air under the card's title, a rhythm
  between a label and the control above it, footnotes left-aligned inside a
  section, and every on/off is the same switch — the native checkboxes are
  gone.
- Writing help is one switch — "Use my own API key" — instead of a menu with
  an option that could not run. Chrome's built-in on-device model is gone: it
  is unavailable on the machines Annot is used on, and a choice that only ever
  explains why it cannot work is worse than no choice. Anyone left on it lands
  back on off.
- Chrome's built-in AI was being looked for in the service worker, where those
  APIs do not exist, so a Chrome that has it was told it had none. The overlay
  checks its own window and runs the model there. Settings now says what
  built-in AI is, and when it cannot run there is no Tidy and no summary
  rather than buttons that only explain themselves.
- Fixed clicking doing nothing, with "Cannot read properties of null" in the
  console, on pages that put an element outside `<body>`: working out a
  selector walked up to `<html>` and read its parent. Describing what was
  clicked can no longer cost the reviewer the click either.
- Fixed a second bar appearing when the toolbar icon is pressed while the page
  is still loading: mounting is asynchronous, and two overlapping mounts each
  built an overlay.
- The cover over an embedded page follows it when the page resizes it or it
  loads late, instead of staying where the frame used to be.
- Fixed a label being written into the page as markup rather than text, and a
  label being used as a CSS class (so "Copy edit" was two classes and a label
  called "sent" took a state's styling).
- A page can no longer switch Annot off: the claim an overlay makes when it
  takes over a page is signed with a token from extension storage.
- Links out of Annot carry rel="noopener noreferrer", an embedded page's link is
  only offered when it is http(s), and the report only renders pictures Annot
  itself made.
- A message to the extension that cannot be delivered — because Annot was
  reloaded under an open tab — says so instead of failing silently.
- Motion: the bar rises in, the panel slides in and out, cards and modals grow
  from where they belong, a new marker drops onto the page, toasts fade rather
  than vanishing mid-sentence, and the hover highlight travels between
  elements instead of teleporting. All of it is off under
  prefers-reduced-motion.
- The bar moves out from under the notes panel when it opens. It used to sit
  behind it, with the panel's "Clear list" exactly where the notes chip
  appeared to be.
- A note can be opened from the list with a keyboard: the row is a button
  rather than a div with a click handler.
- One focus ring for the whole overlay — ink with a lime halo — instead of
  Chrome's blue on everything but the bar. Every button answers a press.
- "Clear sent" empties the notes that have already been sent and leaves the
  rest, so a prototype reviewed every week stops becoming a history.
- Settings has a "This browser" section that removes everything Annot has
  stored, in one press, with the overlay going with it.
- Switching to Browse closes the notes panel instead of stranding it open
  with no way to reopen it.
- An embedded prototype is no longer a dead area of the page: Annot lays its own
  cover over each iframe while review is on, saying the embed has to be opened
  in its own tab to be reviewed, and letting a note be written about the frame
  itself. Browse takes the cover away again.
- A marker whose element is no longer on the screen is drawn dashed and says
  it is approximate, on the marker and on its note.
- Single-page prototypes work: changing screen without a page load takes the
  old screen's markers away and brings the new screen's back. A screen is the
  whole address, so `#/pricing` and `?tab=pricing` are screens of their own,
  in the panel and in the report's sections.
- Two tabs on the same prototype no longer overwrite each other. A note
  written in one appears in the other straight away, and every change —
  adding, editing, resolving, removing, sending, undo — is applied to what is
  on disk rather than to whatever that tab happened to be holding.
- The bar's notes chip carries the count, so the number of notes on a site is
  visible without opening the panel.
- The panel filters by Not sent and Sent as well as by priority, and a note
  from another page says which page, instead of navigating there unannounced.
- Disconnecting a tool asks first, since it drops a credential.
- The report tab explains itself when there is no report waiting, and the
  prototype's address in the report header is a link.
- Failures that used to be silent now say what happened: a screenshot Chrome
  refused (and the note says it, with Retake to fix it), a note the browser
  would not save, a setting or version that would not stick, and a name that
  could not be saved.
- Clicking the toolbar icon on a page Annot cannot review marks the icon and
  says why, instead of doing nothing.
- The panel's status line is announced to screen readers, and the bar's
  viewport buttons have labels.
- Settings and Connect close on Escape and on a click outside them. They now
  take the focus when they open, keep Tab inside while they are up, and give
  the focus back to whatever opened them. All three modals are real dialogs to
  a screen reader.
- Notes can be edited after they are written: title, description, priority and
  labels, with Tidy and the mic available the same way. What records where the
  note was written — the element, the picture, the position — is left alone,
  and the note says when it was last edited.
- A written note is no longer thrown away by a stray click: clicking the page
  keeps the composer and says so. Escape and ✕ ask before discarding one, and
  still close an empty one without a question.
- "Add to list" with no title says what is missing instead of doing nothing.
- Remove and Clear list are undoable from the panel, and Clear list no longer
  puts a browser dialog over the page.
- Reports of a review that crossed pages are split into one section per page
  path, with the priority groups inside each. A review of one page reads as
  it did.
- A "Version" for the site, typed once in Settings and carried on every
  report from it, so a reader knows which build the notes are about.
- "Copy reference" on a note puts one quotable line on the clipboard:
  `#3 · Card "Chase" · northwind.app/pricing`.
- Fixed the panel header's gear, which was drawing as a filled square: the
  icon mask was only applied to the bar's icons.
- "Retake screenshot" on a note: it scrolls to the element, takes a fresh
  picture and keeps the first one, then puts the page back where you left it.
  The note and the report show before and after side by side.
- Notes can be resolved: a check on the panel row and on the note itself,
  which records who resolved it and when. Resolved notes carry a check into
  the report, and the report header says how many of how many are done.
- Notes carry a priority — Must, Should or Nice, or none at all. The panel
  filters by it, and the report groups by it with what is wanted most first.
- Voice to text in a note: a mic under the description, which hands off to the
  dictation the machine already has.
- Settings: one modal with Profile, Writing help, Destinations and Reports, all
  kept in sync storage. Upload a picture, change your name, choose default
  labels, page size, whether reports carry screenshots and your name.
- Writing help, off by default: a "Tidy" button under a note's description that
  offers a clearer version to take or leave, and "Summarize for changelog" on
  the panel. Chrome's built-in AI runs on the device; your own API key goes to
  the provider you pick. Nothing is ever sent without a click.
- Connecting a tool moved into Settings, and can now send pending notes
  automatically when you make a report.
- Avatars use DiceBear's "Loops" style instead of "Glyphs", drawn duotone in
  the design system's lime and ink rather than the style's twelve hues.
- Fixed the pale outline around the bar's round plates: they shared a class
  name with the composer's label pills and were inheriting a 1px border.
- The bar's outline is measured sub-pixel and drawn on the pixel grid, so its
  edges are crisp and no pale seam runs through a neck. It also carries the two
  drop shadows the union has in the design.
- The avatar no longer draws a white ground, which showed as a white ring
  inside the bar's dark chip.
- Fixed a second bar appearing after the extension is reloaded. The old
  overlay is now stood down and swept up by the new one, instead of both
  sitting on the page with the dead one still swallowing clicks.
- The bar is the design's boolean union: pill plates joined by a slim bridge,
  every join a concave fillet, drawn as one measured SVG outline so it holds at
  any name length. The note chip is a lime glyph with no number.
- Desktop and mobile work. Mobile narrows the page to 390px and dims the rest,
  so a layout can be reviewed at phone width; the selected one is lime and the
  icons lift on hover.
- Clicking the toolbar icon again closes the bar, and closing it undoes mobile
  width, leaving the page as it was found.
- Click your name on the bar to change it there. Enter or clicking away keeps
  it, Escape puts it back, and the avatar follows as you type.
- Plus Jakarta Sans throughout, bundled under the OFL rather than fetched from
  Google Fonts, which would be the third-party request Annot does not make.
- No popup. Clicking the toolbar icon switches review on for the site you are
  on, and a bar appears at the bottom of the page: avatar and name, a
  Browse/Feedback switch, a settings gear, and the note count. Settings — your
  name, where notes go, disconnect — moved into a modal on the bar.
- Every reviewer gets an avatar, generated from their name: DiceBear's "Glyphs"
  style, vendored under CC BY 4.0 and drawn locally, so it works offline and
  fetches nothing. It shows in the popup, in the name modal as you type, and on
  a note's detail card.
- The popup can change the reviewer's name: Edit, type, Save.
- The first run happens on the prototype itself. Nothing opens on install; the
  first time review is switched on, the overlay asks who is reviewing in one
  modal over the page. A name in `sync.me` is what "set up" means, so it is
  asked once, ever. `onboarding.html`, the bundled practice site and the
  practice mode in the overlay are gone.
- Reports first. Onboarding is now: your name, then the practice site. Nothing
  to connect. The panel leads with "Report with screenshots (PDF)" and offers
  "Send to a tool instead"; Send appears only once a tool is connected and a
  project chosen. Connecting is its own optional flow on the same page
  (connect, project), reachable from the popup, the panel, and the end of
  practice. Disconnecting a tool keeps the reviewer's name. Old three-step
  onboarding state is mapped on read.
- First run is a three-step page (`onboarding.html`): connect, project, try it.
  It opens on install and from the popup, and resumes at the step you left,
  never from the start. A closed OAuth window keeps the step; a workspace that
  gates apps behind an admin gets an explanation and a note to copy.
- Step 3 is a bundled practice site with the real overlay in practice mode:
  three coach marks dismissed by doing the thing, and a Send that previews the
  batch instead of creating anything.
- Three one-time hints in a real review — review is on, first note, first send —
  each shown once and never two at a time.
- The popup after setup is one status line: Connected · project · Change.
- Destinations are adapters. `background.js` is now destination-neutral —
  pacing, retries, credential renewal, the resumable send and panel status live
  there and nowhere else — and Asana is the first adapter, in
  `destinations/asana.js`. Storage moved to `sync.destination = {kind, auth,
  container}`; 0.1.0 and 0.2.0 shapes are migrated on read.
- The popup asks where notes should go before asking you to connect.
  Destinations that are not ready yet are listed and disabled.
- Asana OAuth (PKCE, `chrome.identity.launchWebAuthFlow`) as the default way to
  connect; personal access token kept as the fallback for internal teams. The
  popup says which one is in use. Access tokens refresh on their own and on a
  401; disconnect revokes with Asana. A 0.1.0 `token` in storage is migrated.
- Overlay shadow root is closed in production (`local.annotDebug` opens it).
- Playwright suite against a fake Asana (`test/`), run before every commit.
- Asana calls retry on 408/429/5xx and on network errors, honouring
  `Retry-After` and backing off exponentially otherwise. Requests are paced
  under Asana's 150/minute limit and attachments are spaced apart.
- Send is resumable. A note counts as sent the moment its subtask exists, one
  failure no longer strands the rest of the batch, and every subtask carries a
  `Annot ref:` line so pressing Send again never creates it twice.
- The panel shows each note as queued, sending, sent or failed, with the reason
  on the row.
- Fixed: a composer whose screenshot was still being captured could close the
  next composer the reviewer had already opened.

## 0.1.0
Starter: hover/click notes, side panel, send to Asana (PAT), cropped screenshots as attachments, HTML report with Save as PDF.
