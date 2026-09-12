# Annot — UI and motion audit

Every surface was rendered at 2x, measured, and its computed styles read. This
one is about how it looks and how it responds: layout, stacking, hover, focus,
pressed states, and what moves.

Verdict: the surfaces themselves are right — the type, the colour, the radii
and the spacing follow `docs/DESIGN.md`. What is missing is everything between
states. One layout fault is worse than cosmetic: **with the notes panel open,
the bar's notes chip is not just hidden behind the panel, it is behind the
"Clear list" button** — aiming at the chip empties the list.

## Severity

| | Finding |
| --- | --- |
| ~~P1~~ | ~~The panel covers the bar~~ — fixed: the bar centres in what is free (`ui.spec.mjs`) |
| ~~P2~~ | ~~Panel rows are `div`s with click handlers~~ — fixed: the row is a button (`ui.spec.mjs`) |
| ~~P2~~ | ~~Focus rings are Chrome's default blue~~ — fixed: ink ring, lime halo (`ui.spec.mjs`) |
| ~~P3~~ | ~~No pressed state on any button~~ — fixed |
| ~~P3~~ | ~~Nothing animates~~ — fixed (`ui.spec.mjs`) |
| ~~P3~~ | ~~The hover highlight jumps between elements~~ — fixed (`ui.spec.mjs`) |

## 1. The panel covers the bar — measured

The bar is `position: fixed; left: 50%` on the whole viewport, `z-index:
2147483002`. The panel is fixed to the right, 380px wide, the same z-index —
and later in the DOM, so it paints on top.

Driven, with one note in the list: bar box `x: 314, width: 652` (so it ends at
966), panel box `x: 900`. `elementFromPoint` at the centre of the notes chip
returns the panel's `.btn-t` — "Clear list". The chip is not merely covered:
the click lands on the one control that empties the list.

Cards already dodge the panel (`place()` keeps 380px clear). The bar does not.

## 2. Keyboard cannot reach a note

A panel row is a `<div>` with an `onclick`. It has no `tabIndex`, no `role`,
and no key handler, so a keyboard cannot open a note from the list — the only
route is the marker on the page, which is a real `<button>`.

The resolve check inside the row is a button, so it is reachable; the row
around it is not. (Resolving has since been taken out; the row's own checkbox
is what sits there now, and it is a button too.)

## 3. Focus looks like a browser, not like Annot

Measured on a focused control: `.card .btn-p`, `.card .chip` and `.card .x`
all show `auto 1px rgb(0, 95, 204)` — Chrome's default blue. The bar's icons
show `solid 2px rgb(153, 255, 93)`, which is Annot's. Two focus languages in one
overlay, and the more common one is the browser's.

Inputs are the exception: they already take a 2px lime outline.

## 4. Nothing acknowledges a press

There is exactly one `:active` rule in the overlay. Buttons change on hover and
then jump straight to their result. A press on "Add to list", "Send", a label
chip or a filter has no moment of its own.

## 5. Nothing moves

The complete list of motion in the product today: the bar's Browse/Feedback
knob, the icon colour fades, the mic's pulse ring, the word-by-word fade of
dictated text, and the shake on a composer that refuses to be discarded.

Everything else is instant:

- **The bar** appears fully formed the moment review is switched on.
- **The panel** appears and disappears with no travel, even though it slides
  in from an edge conceptually.
- **Cards** — composer, detail, editor — appear at full size next to the
  marker they belong to.
- **Modals** and their backdrop cut in and out.
- **Toasts** appear and are removed mid-sentence, with no fade.
- **Markers** pop into existence, including the one that has just been added,
  which is the one moment the eye wants to follow.
- **The discard row and the Tidy offer** appear at full height, pushing the
  buttons under them down in a single frame.

For a product whose whole surface is an overlay on someone else's page, this
is what makes it feel bolted on: nothing arrives, everything is suddenly
there.

## 6. The hover highlight jumps

`.hover` is repositioned by setting `left/top/width/height` with no
transition, so moving between two elements teleports the box. Travelling
between them — the way an inspector does — reads as one object following the
cursor rather than a box being redrawn.

## What is right, and should not be touched

- Type, colour and radii match `docs/DESIGN.md`; lime appears only on the
  primary action, the switch, the markers and the avatar.
- The bar's union outline holds at any name length, with its two shadows.
- The panel's hover state, the filter chips' pressed state, the resolve
  tick's hover (since removed with resolving), and the marker's hover scale.
- Inputs already carry the lime focus ring.
- Reduced motion is already respected by the three animations that exist, and
  anything added has to do the same.

## Fix order

1. The bar clears the panel — and travels when the panel opens and closes.
2. Rows are buttons: focusable, Enter and Space, one focus language.
3. A Annot focus ring everywhere, and a pressed state on every button.
4. Motion: the bar, the panel, cards, modals, toasts, new markers, the hover
   highlight, and rows that open. All of it off under
   `prefers-reduced-motion`.

## What the motion is, now that there is some

| Surface | Arrives | Leaves |
| --- | --- | --- |
| Bar | rises 10px, 300ms | with the overlay |
| Panel | slides in from its own edge, 260ms | slides back out, 200ms |
| Cards (composer, detail, editor) | grows from 96%, 180ms | at once |
| Modals | backdrop fades, box grows, 160/220ms | at once |
| Toast | rises from 66px, 200ms | fades, 180ms |
| A new marker | drops in with a slight overshoot, 300ms | at once |
| Hover highlight | travels between elements, 120ms | hidden at once |
| Discard row, Tidy offer, coach bubble, iframe cover | grow or fade in | at once |

Two rules hold it together: only a marker that has not been drawn before
animates, so a repaint does not make every marker land again; and a repaint of
the panel is not an opening, so it does not slide in every time a note
changes. Everything above is off under `prefers-reduced-motion`, which
`ui.spec.mjs` checks by emulating it.
