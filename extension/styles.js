// The overlay's stylesheet, in one place because it is one stylesheet: it is
// registered on a closed shadow root, so nothing the page loads reaches it and
// nothing here reaches the page. Kept out of content.js because 650 lines of
// CSS in the middle of the script that uses it is 650 lines a reader of either
// has to scroll past.
//
// Loaded before content.js by the manifest, and handed over the same way
// avatar.js hands over its renderer: one name on the isolated world's global.
// `npm run unused-css` reads this file against content.js and should print
// none.
(function (root) {
  "use strict";

  const css = `
    :host { all: initial; --annot-font: "Annot Inter", Inter, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; }
    /* Motion: one curve and two durations, everywhere. Fast is a state
       changing under the pointer — a hover, a press, a colour. Normal is
       something arriving or leaving. Anything else was a number somebody
       picked once, and there were twelve of them. */
    :host { --annot-ease: cubic-bezier(.22,.9,.3,1); --annot-fast: 120ms; --annot-slow: 200ms; --annot-step: 40ms; }
    /* The overlay's own size, which the reviewer sets in Settings. Declared
       here so everything that reads them has a value before anything is
       stored, and so a build with no preferences looks exactly as it did. */
    :host { --annot-mark: 30px; --annot-wide: 380px; --annot-text: 1; }
    /* Antialiased rather than the browser default. Subpixel antialiasing is
       tuned for dark-on-light; the bar, the note card, the device wall and the
       lightbox are all light-on-dark, where it puts colour fringes on the
       strokes and reads as a font that has broken. */
    * { box-sizing: border-box; font-family: var(--annot-font); -webkit-font-smoothing: antialiased; -moz-osx-font-smoothing: grayscale; }
    button { cursor: pointer; }

    /* One focus language for the whole overlay. Chrome's own blue ring was
       showing on everything except the bar, which had a lime one. Ink reads on
       the lime primary and on the dark bar; the lime halo reads on white. */
    :where(button, input, select, textarea, a, [tabindex]):focus-visible {
      outline: 2px solid #292524;
      outline-offset: 2px;
      box-shadow: 0 0 0 5px rgba(168,162,158,.6);
    }
    .bar :where(button, [tabindex]):focus-visible { outline-color: #ffffff; box-shadow: 0 0 0 5px rgba(255,255,255,.28); }

    /* A press should be felt. Nothing here moves far enough to shift a layout. */
    :where(.btn-p, .btn-s, .btn-t, .chip, .opt, .dest, .x, .ico, .link):active { transform: scale(.97); }
    :where(.btn-p, .btn-s, .btn-t, .chip, .opt, .dest, .x, .link) { transition: transform var(--annot-fast) var(--annot-ease), background var(--annot-fast) var(--annot-ease), color var(--annot-fast) var(--annot-ease), border-color var(--annot-fast) var(--annot-ease); }
    /* Motion. Everything arrives from where it belongs; nothing travels far,
       and nothing takes longer than a glance. All of it is off under
       prefers-reduced-motion, at the end of this stylesheet. */
    @keyframes annot-rise { from { opacity: 0; transform: translateY(10px) } to { opacity: 1; transform: none } }
    @keyframes annot-pop { from { opacity: 0; transform: scale(.96) translateY(6px) } to { opacity: 1; transform: none } }
    @keyframes annot-fade { from { opacity: 0 } to { opacity: 1 } }
    @keyframes annot-panel-in { from { transform: translateX(100%) } to { transform: none } }
    @keyframes annot-panel-out { from { transform: none } to { transform: translateX(100%) } }
    /* Bottom, not transform: the toast is centred with one already, and the
       shifted variant moves it again to clear the panel. */
    @keyframes annot-toast-in { from { opacity: 0; bottom: 66px } to { opacity: 1; bottom: 80px } }
    @keyframes annot-drop { 0% { opacity: 0; transform: scale(.4) } 60% { transform: scale(1.14) } 100% { opacity: 1; transform: none } }

    .layer { position: absolute; top: 0; left: 0; width: 0; height: 0; z-index: 2147483000; }
    /* The highlight travels between elements rather than teleporting — but
       not on the way in, or it would fly across the page from wherever it was
       last. */
    .hover.fixed { position: fixed; }
    /* The section under the pointer breathes while it is being pointed at, so
       what a click is about to take is never in doubt. It is the second loop
       in the overlay and it breathes at the mic's rate: the two of them are
       the only things here that repeat, and two rates would be two languages.
       Under prefers-reduced-motion it stops, like everything else. */
    @keyframes annot-breathe { from { background: rgba(168,162,158,.10) } to { background: rgba(168,162,158,.24) } }
    .hover { position: absolute; border: 2px solid #292524; border-radius: 6px; background: rgba(168,162,158,.14); pointer-events: none; z-index: 2147483000;
      animation: annot-breathe 1.2s var(--annot-ease) infinite alternate;
      transition: left var(--annot-fast) var(--annot-ease), top var(--annot-fast) var(--annot-ease), width var(--annot-fast) var(--annot-ease), height var(--annot-fast) var(--annot-ease); }
    .hover .tag { position: absolute; left: -2px; top: -26px; background: #292524; color: #ffffff; font: 600 12px/16px var(--annot-font); padding: 4px 10px; border-radius: 999px; white-space: nowrap; }
    .hover.low .tag { top: auto; bottom: -26px; }
    /* The cover over an embedded page: visible enough to explain itself,
       quiet enough to see the embed through. */
    .frame { animation: annot-fade var(--annot-slow) var(--annot-ease) both; position: absolute; border: 2px dashed #292524; border-radius: 8px; background: rgba(245,245,245,.55); cursor: pointer; display: flex; align-items: flex-start; justify-content: center; padding: 8px; }
    .frame .lab { background: #292524; color: #ffffff; font: 600 12px/16px var(--annot-font); padding: 4px 10px; border-radius: 999px; white-space: nowrap; max-width: 100%; overflow: hidden; text-overflow: ellipsis; }
    .frame .lab a { color: #a8a29e; }
    /* Only a marker that has just appeared: the eye should follow the one
       that was added, not every one on the screen at every repaint. */
    .marker.new { animation: annot-drop var(--annot-slow) var(--annot-ease) backwards; }
    /* Approximate: Annot could not find the element and put the marker where the
       note was written. A dashed 2px border on a 30px circle reads as a cog,
       and worse inside a device frame, where the wall scales it down. Muted
       and solid instead: the same shape, plainly less certain. */
    .marker.approx { background: #4e4e4e; color: #f5f5f5; opacity: .92; }
    /* Several notes on the same thing. A ring rather than a number of its own,
       so it never reads as note number 3. */
    .marker.many { background: #292524; color: #ffffff; box-shadow: 0 0 0 3px #a8a29e, 0 0 0 4px #292524; }
    .card.pile { width: 300px; }
    .pile-list { display: flex; flex-direction: column; gap: 2px; margin-top: 8px; }
    .pile-row { display: grid; grid-template-columns: 26px 1fr; gap: 10px; align-items: center; width: 100%; text-align: left; background: none; border: 0; padding: 6px 4px; border-radius: 12px; font: inherit; color: inherit; }
    .pile-row:hover { background: #f5f5f5; }
    .pile-row .num { width: 26px; height: 26px; border-radius: 50%; background: #292524; color: #ffffff; display: grid; place-items: center; font: 700 12px/1 var(--annot-font); }
    .pile-row .t { font: 600 14px/20px var(--annot-font); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .marker { position: absolute; width: var(--annot-mark); height: var(--annot-mark);
      margin: calc(var(--annot-mark) / -2) 0 0 calc(var(--annot-mark) / -2); border-radius: 50%; background: #292524; color: #ffffff; border: 2px solid #fff;
      box-shadow: 0 2px 10px rgba(41,37,36,.35); display: grid; place-items: center;
      font: 700 calc(var(--annot-mark) * 0.434) / 1 var(--annot-font); z-index: 2147483001; }
    /* display:grid beats the browser's own [hidden]. The composer's own marker
       is hidden while the note is being written on a device — its coordinates
       are that phone's, and drawn out here they land on another one. */
    .marker[hidden] { display: none; }
    /* It is a button on the page, so it grows a little under the pointer and
       gives under the press. The size it grows from is the reviewer's. */
    .marker { transition: transform var(--annot-fast) var(--annot-ease), box-shadow var(--annot-fast) var(--annot-ease); }
    .marker:hover { transform: scale(1.12); box-shadow: 0 4px 16px rgba(41,37,36,.45); }
    .marker:active { transform: scale(1.04); }
    /* A marker still arriving owns its own transform; hovering it mid-flight
       must not cut the drop short. */
    .marker.new { transition: none; }
    .marker.sent { background: #f0efed; color: #292524; }
    .marker:hover, .marker.active { transform: scale(1.12); }
    .card.fixed { position: fixed; }

    /* The note itself, to its own Figma: what a second press on a marker
       opens. 372 wide, 10px corners, the note's number and labels over the
       title, the picture it was written with, and one row of actions — three
       round icons and Retake as the black pill. */
    .card.detail { width: 372px; padding: 24px 0 10px; border-radius: 10px; font: 400 13px/18px var(--annot-font); }
    .card.detail .d-x { position: absolute; right: 10px; top: 9px; width: 20px; height: 20px; padding: 0; border: 0; background: transparent; }
    .card.detail .d-x .glyph { display: block; width: 20px; height: 20px; background: #292524; opacity: .35;
      -webkit-mask: var(--glyph) center / contain no-repeat; mask: var(--glyph) center / contain no-repeat; transition: opacity var(--annot-fast) var(--annot-ease); }
    .card.detail .d-x:hover .glyph { opacity: 1; }
    .card.detail .d-head { padding: 0 24px 6px; }
    .card.detail .d-meta { display: flex; flex-wrap: wrap; align-items: baseline; gap: 10px; margin-bottom: 6px; font: 500 14px/normal var(--annot-font); }
    .card.detail .d-meta .n { color: rgba(0,0,0,.6); }
    .card.detail .d-meta .tag { color: #777169; }
    .card.detail .d-meta .tag.must { color: #dc2626; } .card.detail .d-meta .tag.should { color: #4e4e4e; } .card.detail .d-meta .tag.nice { color: #16a34a; }
    .card.detail .d-who { display: flex; align-items: center; gap: 6px; margin-bottom: 8px; font: 400 12px/16px var(--annot-font); color: #777169; }
    .card.detail .d-who .av, .card.detail .d-who .av svg { width: 18px; height: 18px; border-radius: 50%; display: block; }
    .card.detail .d-meta .out { font: 500 12px/16px var(--annot-font); color: #292524; }
    .card.detail h4 { margin: 0; padding: 0; font: 600 18px/normal var(--annot-font); color: #0c0a09; }
    .card.detail .d-desc { margin: 10px 0 0; white-space: pre-wrap; font: 400 13px/18px var(--annot-font); color: rgba(0,0,0,.8); }
    .card.detail .fine { display: block; margin: 8px 0 0; font: 400 12px/16px var(--annot-font); color: #777169; }
    /* The offer that follows a reason: its own line, and the quiet one of the
       two. A sentence that explains why a marker is a guess is not improved by
       a control standing in the middle of it. */
    .card.detail .d-point { display: inline-flex; margin: 8px 0 0; padding: 5px 12px; border-radius: 999px;
      border: 1px solid #d6d3d1; background: #fff; font: 600 12px/16px var(--annot-font); color: #292524; }
    .card.detail .d-point:hover { border-color: #a8a29e; background: #fafafa; }
    .card.detail .fine.warn { color: #dc2626; }
    .card.detail .fine.ok { color: #16a34a; }
    /* 202px is the most it may be, not what it is. It was a fixed height, so
       a landscape crop sat in eighty pixels of grey with the picture floating
       in the middle of it — the sheet was fixed for this and the card was
       not. */
    .card.detail .d-shot { margin: 10px 24px 0; max-height: 202px; border-radius: 8px; overflow: hidden; background: #f5f5f5; }
    /* margin-top comes from the general .shots, which is the sheet's; the
       space above the window belongs to the window. A fixed height hid it. */
    .card.detail .d-shot .shots { display: grid; grid-template-columns: 1fr; max-height: 202px; gap: 2px; margin: 0; }
    .card.detail .d-shot .shots.two { grid-template-columns: 1fr 1fr; }
    .card.detail .d-shot figure { position: relative; margin: 0; max-height: 202px; overflow: hidden; display: flex; }
    /* The crop is already framed around the element, so show all of it rather
       than filling the window with the middle of it. The window is the
       design's 202px and the picture is never blown up to fill it: contain
       scales a small crop up as readily as it shrinks a big one, and a tight
       crop of a 40px icon came out 202px tall and soft. */
    .card.detail .d-shot img { display: block; width: auto; height: auto; max-width: 100%; max-height: 202px;
      margin: auto; object-fit: contain; object-position: center; }
    .card.detail .d-shot figcaption { position: absolute; left: 6px; bottom: 6px; padding: 2px 8px; border-radius: 999px;
      background: rgba(41,37,36,.72); color: #fff; font: 600 11px/15px var(--annot-font); }
    .card.detail .d-acts { display: flex; align-items: center; gap: 10px; padding: 8px 24px 0; }
    /* Nothing on this screen to edit against, photograph or point at, so the
       row is the only two things left: the review answered, or withdrawn. */
    .card.detail .d-acts.two { gap: 8px; }
    .card.detail .d-fixed { flex: 1 1 auto; height: 32px; border: 0; border-radius: 999px; background: #292524; color: #fff;
      font: 600 13px/16px var(--annot-font); }
    .card.detail .d-drop { flex: 0 0 auto; height: 32px; padding: 0 16px; border: 1px solid #d6d3d1; border-radius: 999px;
      background: #fff; font: 600 13px/16px var(--annot-font); color: #292524; }
    .card.detail .d-drop:hover { border-color: #dc2626; color: #dc2626; }
    .card.detail .d-icons { display: flex; align-items: center; gap: 10px; flex: 1 0 0; min-width: 0; }
    .card.detail .d-ico { width: 32px; height: 32px; padding: 0; display: grid; place-items: center; border: 0; border-radius: 40px; background: #fff; transition: background var(--annot-fast) var(--annot-ease); }
    .card.detail .d-ico .glyph { width: 24px; height: 24px; background: #292524; opacity: .75;
      -webkit-mask: var(--glyph) center / contain no-repeat; mask: var(--glyph) center / contain no-repeat; transition: opacity var(--annot-fast) var(--annot-ease), background var(--annot-fast) var(--annot-ease); }
    .card.detail .d-ico:hover { background: #f5f5f5; }
    .card.detail .d-ico:hover .glyph { opacity: 1; }
    .card.detail .d-ico.del:hover .glyph { background: #dc2626; opacity: 1; }
    .card.detail .d-ico[aria-pressed="true"] { background: #292524; }
    .card.detail .d-ico[aria-pressed="true"] .glyph { opacity: 1; }
    .card.detail .d-retake { height: 29px; min-width: 102px; padding: 0 14px; border: 0; border-radius: 9999px; background: #292524; color: #fff;
      font: 600 13px/normal var(--annot-font); transition: opacity var(--annot-fast) var(--annot-ease); }
    .card.detail .d-retake:hover { opacity: .85; }
    .card.detail .d-retake:disabled { opacity: .45; }
    .card.detail .d-open { display: block; width: 100%; height: 100%; padding: 0; border: 0; background: none; cursor: zoom-in; }
    .card.detail .d-open:focus-visible { outline: 2px solid #292524; outline-offset: -2px; }
    .card.detail .d-status { padding: 0 24px; }

    /* The picture, full window: over everything, including the wall and the
       card it was opened from. */
    .lightbox { position: fixed; inset: 0; z-index: 2147483020; display: grid; grid-template-rows: auto 1fr auto;
      background: rgba(28,25,23,.95); animation: annot-fade var(--annot-slow) var(--annot-ease) both; }
    .lightbox .lb-top { display: flex; align-items: center; gap: 12px; padding: 12px 16px; color: #f5f5f5; }
    .lightbox .lb-cap { flex: 1 0 0; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font: 600 13px/18px var(--annot-font); }
    .lightbox .lb-tools { display: flex; align-items: center; gap: 8px; }
    .lightbox .lb-b { height: 32px; min-width: 32px; padding: 0 12px; border: 0; border-radius: 40px; background: rgba(255,255,255,.14); color: #fff;
      font: 600 13px/32px var(--annot-font); transition: background var(--annot-fast) var(--annot-ease); }
    .lightbox .lb-b:hover { background: rgba(255,255,255,.28); }
    .lightbox .lb-b[hidden] { display: none; }
    .lightbox .lb-x { display: grid; place-items: center; padding: 0; }
    .lightbox .lb-x .glyph { width: 20px; height: 20px; background: #fff;
      -webkit-mask: var(--glyph) center / contain no-repeat; mask: var(--glyph) center / contain no-repeat; }
    /* It opens magnified, so there is always room to move around it. */
    .lightbox .lb-stage { overflow: auto; display: grid; place-content: safe center; padding: 0 16px 8px; }
    .lightbox .lb-stage img { border-radius: 8px; background: #fff; cursor: zoom-in;
      box-shadow: 0 24px 64px rgba(0,0,0,.5); transition: width var(--annot-slow) var(--annot-ease); }
    /* The two controls sit under the picture, where the hand already is. */
    /* The two controls are one thing, so they stand on one plate rather than
       floating over whatever the page has at the bottom of the window. */
    .lightbox .lb-foot { display: flex; align-items: center; justify-content: center; padding: 12px 16px 18px; }
    .lightbox .lb-zoom { display: flex; align-items: center; gap: 6px; padding: 6px; border-radius: 999px;
      background: rgba(255,255,255,.10); box-shadow: inset 0 0 0 1px rgba(255,255,255,.10); }
    .lightbox .lb-lvl { min-width: 40px; text-align: center; font: 600 13px/32px var(--annot-font); color: #fff;
      font-variant-numeric: tabular-nums; }
    .lightbox .lb-b:disabled { opacity: .4; cursor: default; }
    .lightbox .lb-b:disabled:hover { background: rgba(255,255,255,.14); }

    .card.detail .d-status:empty { display: none; }

    /* The composer, to the design: one field, a toolbar under it, one button.
       320 wide, 10px corners, and the toolbar floating on the card's own
       translucent white. */
    /* overflow visible so the label menu can stand taller than the card —
       clipping it to what is left above the toolbar is what made one row of
       "Issue" look like the whole dropdown. */
    .card.compose { width: 320px; padding: 2px 0 0; background: #fff; border-radius: 10px; overflow: visible;
      box-shadow: 0 16px 48px rgba(41,37,36,.22); }
    .card.compose .note-head { position: relative; display: grid; place-items: center; padding: 10px 0; }
    .card.compose .note-grip { width: 36px; height: 3px; padding: 0; border: 0; border-radius: 40px; background: #d6d3d1; cursor: grab; }
    .card.compose .note-grip:hover { background: #a8a29e; }
    .card.compose.moving .note-grip { cursor: grabbing; }
    .card.compose.moving { user-select: none; }
    /* What has been picked, and the way to change it: each is the control
       that set it, because the reviewer is looking at the word rather than at
       the small icon in the toolbar that opened the menu. */
    .card.compose .note-tags { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 10px; padding: 3px 16px 0; min-height: 22px; }
    .card.compose .note-tags[hidden] { display: none; }
    .card.compose .tag { display: inline-flex; align-items: center; gap: 5px; padding: 1px 4px; margin: 0 -4px;
      border: 0; border-radius: 6px; background: transparent; font: 500 13px/19px var(--annot-font); color: #292524; }
    .card.compose .tag:hover { background: #f0efed; }
    .card.compose .tag img { width: 15px; height: 15px; display: block; }
    .card.compose .tag .glyph { width: 15px; height: 15px; display: block; background: #292524;
      -webkit-mask: var(--glyph) center / contain no-repeat; mask: var(--glyph) center / contain no-repeat; }
    /* Over the field, which is a positioned layer of its own. */
    .card.compose .note-x { position: absolute; right: 6px; top: 0; z-index: 4; width: 20px; height: 20px; padding: 0; border: 0; background: transparent; }
    .card.compose .note-x .glyph { display: block; width: 20px; height: 20px; background: #292524; opacity: .35;
      -webkit-mask: var(--glyph) center / contain no-repeat; mask: var(--glyph) center / contain no-repeat; }
    .card.compose .note-x:hover .glyph { opacity: 1; }
    /* 14 here and 2 on the field itself, which is the card's 16 either way —
       but the caret is drawn at the text's own origin, and with the whole
       gutter on the wrapper that origin was the first glyph's. The W of the
       placeholder had a caret through it. */
    .card.compose .note-field { position: relative; padding: 3px 14px 0; min-height: 80px; }
    .card.compose .note-field textarea { width: 100%; min-height: 74px; border: 0; padding: 0 2px; background: transparent; resize: none;
      font: 400 16px/23px var(--annot-font); color: #292524; position: relative; z-index: 1; }
    .card.compose .note-field textarea::placeholder { color: rgba(0,0,0,.5); }
    .card.compose .note-field textarea:focus-visible { outline: none; box-shadow: none; }
    .card.compose .microw { padding: 0 16px; }
    .card.compose .err { padding: 0 16px; }
    .card.compose .note-embed { margin: 6px 0 0; padding: 0 16px; font: 400 12px/16px var(--annot-font); color: #dc2626; }
    .card.compose .note-embed a { color: #292524; }
    .card.compose .note-tools { display: flex; align-items: center; gap: 8px; margin: 0; padding: 8px 10px; border-top: 1px solid #e7e5e4; border-radius: 0 0 10px 10px; background: #fff; }
    .card.compose .note-icons { display: flex; align-items: center; gap: 4px; flex: 1 1 auto; min-width: 0; }
    .card.compose .tool { width: 32px; height: 32px; flex: none; display: grid; place-items: center; padding: 0; border: 0; border-radius: 40px; background: transparent; }
    .card.compose .tool:disabled, .card.compose .tool.off { opacity: .35; }
    .card.compose .tool.off:hover { background: transparent; }
    .card.compose .tool .glyph { width: 20px; height: 20px; display: block; background: #292524;
      -webkit-mask: var(--glyph) center / contain no-repeat; mask: var(--glyph) center / contain no-repeat; }
    /* Open is a quiet plate; picked is the ink disc — otherwise a label that
       is already on and a press that only opened the menu look the same. */
    .card.compose .tool:hover, .card.compose .tool[aria-expanded="true"] { background: #f0efed; }
    .card.compose .tool[aria-pressed="true"] { background: #292524; }
    .card.compose .tool[aria-pressed="true"] .glyph { background: #fff; }
    .card.compose .tool[aria-pressed="true"][aria-expanded="true"] { background: #0c0a09; }
    /* The composer's mic is one of its tools, and pulses in place. */
    .card.compose .mic.tool { position: relative; border: 0; background: transparent; }
    .card.compose .mic.tool .glyph { width: 20px; height: 20px; }
    .card.compose .mic.tool:hover { background: #fff; }
    /* Recording: the mic gives way to five bars that answer the voice. The
       black disc it used to become said "on" and nothing else — you could not
       tell whether it was hearing you. */
    .card.compose .mic.tool.on { background: transparent; border: 0; }
    .card.compose .mic.tool.on .glyph { display: none; }
    .card.compose .mic.tool.on::after { display: none; }
    .card.compose .mic .wave { display: none; }
    .card.compose .mic.tool.on .wave { display: flex; align-items: center; justify-content: center; gap: 2px; width: 22px; height: 20px; }
    .card.compose .mic .wave i { display: block; width: 2px; height: 100%; border-radius: 2px; background: #292524;
      transform: scaleY(.18); transform-origin: 50% 50%;
      /* The level lands twenty times a second, so this is what carries one
         sample to the next. It is the overlay's own fast, because a duration
         picked to suit one meter is a third duration in a system with two. */
      transition: transform var(--annot-fast) linear; }
    /* A meter that is not moving is a meter, not a decoration: with reduced
       motion the bars stand still and the mic simply reads as on. */
    @media (prefers-reduced-motion: reduce) {
      .card.compose .mic.tool.on .glyph { display: block; background: #fff; }
      .card.compose .mic.tool.on { background: #292524; }
      .card.compose .mic.tool.on .wave { display: none; }
    }
    .card.compose .add { flex: none; width: 102px; height: 29px; border: 0; border-radius: 40px; background: #292524; color: #fff;
      padding: 0 10px; font: 600 13px/1 var(--annot-font); }
    .card.compose .add:hover { background: #0c0a09; }
    .card.compose .add:disabled { opacity: .6; }
    .card.compose .tidy { margin: 0; }
    .card.compose .tidy .btn-t { padding: 6px 12px; font: 600 13px/18px var(--annot-font); }
    .card.compose .discard { margin: 10px 16px 12px; }
    /* The little lists the toolbar opens. They grow upwards from the toolbar,
       and five labels grew far enough to reach the head — where the ✕ stands
       at z-index 4 and so painted straight through the rows. The ✕ is the one
       way to put the card away, so it is not the thing that gives: the menu
       stops short of the head (26px: 10px of padding, the 3px grip, 10px
       again) and scrolls inside what is left. 80px is that clearance plus the
       54px it already stands off the bottom. */
    /* Grown for a finger and a glance: 14/18 was a desktop list packed into a
       320px card, and on a phone it read as a shrunk control rather than the
       thing you came to press. */
    /* A real dropdown: fixed height of its own, rising from the toolbar and
       allowed to stand taller than the card. Tying max-height to the card
       (calc(100% - 80px)) clipped five labels down to one visible row. */
    .note-menu { position: absolute; left: 8px; right: 8px; bottom: 52px; z-index: 6; background: #fff; border-radius: 12px; padding: 8px;
      height: 240px; max-height: 240px; overflow-y: auto; scrollbar-width: thin;
      box-shadow: 0 16px 40px rgba(41,37,36,.28); border: 1px solid #e7e5e4; animation: annot-pop var(--annot-slow) var(--annot-ease) both; }
    .note-menu .opt { display: flex; align-items: center; gap: 12px; width: 100%; min-height: 44px; text-align: left; padding: 10px 12px; border: 0; border-radius: 8px;
      background: transparent; font: 500 15px/22px var(--annot-font); color: #292524; }
    .note-menu .opt:hover { background: #f5f5f5; }
    .note-menu .opt .box { width: 22px; height: 22px; flex: none; border-radius: 6px; border: 1.5px solid #d6d3d1; display: grid; place-items: center;
      font: 700 12px/1 var(--annot-font); color: transparent; }
    .note-menu .opt[aria-checked="true"] .box { background: #292524; border-color: #292524; color: #fff; }
    .card { animation: annot-pop var(--annot-slow) var(--annot-ease) both; position: absolute; z-index: 2147483003; width: 340px; background: #fff; color: #292524; border-radius: 16px; box-shadow: 0 16px 48px rgba(41,37,36,.22); padding: 24px; font-size: 14px; line-height: 20px; }
    .card h4 { margin: 0 0 4px; font: 600 16px/24px var(--annot-font); padding-right: 28px; }
    .ctx { font: 400 12px/16px var(--annot-font); color: #777169; margin-bottom: 12px; }
    .ctx.warn { color: #dc2626; }
    .ctx a { color: #292524; }
    .card label { display: block; font: 600 14px/20px var(--annot-font); margin: 12px 0 6px; }
    .card input[type=text], .card textarea { width: 100%; background: #fff; color: #292524; border: 1px solid #292524; border-radius: 12px; padding: 10px 14px; font: 400 15px/22px var(--annot-font); }
    .card textarea { min-height: 78px; resize: vertical; }
    .card input:focus-visible, .card textarea:focus-visible { outline: 2px solid #292524; outline-offset: 1px; }
    .chips { display: flex; flex-wrap: wrap; gap: 6px; }
    .chip { border: 1px solid #d6d3d1; background: #fff; color: #4e4e4e; font: 600 13px/18px var(--annot-font); padding: 4px 12px; border-radius: 999px; }
    .chip[aria-pressed="true"] { background: #292524; color: #ffffff; border-color: #292524; }
    /* A press is answered. One rule for every button in the overlay rather
       than a transform written onto each of them, and it goes with everything
       else under prefers-reduced-motion. A button that is disabled, or that
       is the whole surface being pressed — a note's row, a device's frame, the
       picture in the lightbox — is left alone: those move their own way or not
       at all, and so does the grip, which is held rather than pressed and is
       already moving the whole card while it is held. */
    button { transition: transform var(--annot-fast) var(--annot-ease), background var(--annot-fast) var(--annot-ease),
      border-color var(--annot-fast) var(--annot-ease), opacity var(--annot-fast) var(--annot-ease); }
    button:not(:disabled):active { transform: scale(.96); }
    .note-row .open:active, .frame:active, .dev:active, .lb-stage img:active, .note-grip:active { transform: none; }
    .btn-p { background: #292524; color: #ffffff; border: 0; border-radius: 9999px; padding: 11px 22px; font: 600 15px/22px var(--annot-font); }
    .btn-p:hover { background: #0c0a09; } .btn-p:disabled { opacity: .5; cursor: default; }
    .btn-s { background: transparent; color: #0c0a09; border: 1px solid #d6d3d1; border-radius: 9999px; padding: 11px 22px; font: 600 15px/22px var(--annot-font); }
    .btn-t { background: transparent; color: #0c0a09; border: 1px solid #d6d3d1; border-radius: 9999px; padding: 7px 14px; font: 600 13px/18px var(--annot-font); }
    .btn-t:hover:not(:disabled) { background: #f0efed; border-color: #292524; }
    .btn-t.del:hover:not(:disabled) { background: #fef2f2; border-color: #dc2626; }
    .btn-s:hover:not(:disabled) { background: #f0efed; border-color: #292524; }
    .btn-t.del { color: #dc2626; border-color: #dc2626; }
    .x { position: absolute; top: 14px; right: 14px; width: 30px; height: 30px; border-radius: 50%; border: 0; background: #f5f5f5; color: #292524; font-size: 13px; }
    .shot { display: block; width: 100%; border-radius: 12px; margin: 10px 0 4px; border: 1px solid #f5f5f5; }
    .row { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; font: 400 12px/16px var(--annot-font); color: #777169; margin-top: 8px; }
    .av { width: 28px; height: 28px; flex: none; display: block; border-radius: 10px; overflow: hidden; }
    .av svg { display: block; width: 100%; height: 100%; }
    .pill { display: inline-flex; font: 600 12px/16px var(--annot-font); padding: 3px 10px; border-radius: 999px; background: #f5f5f5; color: #4e4e4e; }
    .pill.queued { background: #f5f5f5; color: #4e4e4e; }
    .pill.sending { background: #f0efed; color: #16a34a; }
    .pill.failed { background: #fee2e2; color: #dc2626; }
    .why { font: 400 12px/16px var(--annot-font); color: #dc2626; margin-top: 4px; }
    .why.soft { color: #777169; }
    /* A label is a tile on its row now, not a pill, so the five coloured pills
       went with it. The one left says where a note went. */
    .pill.sent { background: #292524; color: #fff; }
    /* The prototype has nothing for this one any more. A state, not a label,
       and the quietest of the three a row can wear: it is a fact about the
       page rather than something that went wrong. */
    .pill.gone { background: #f0efed; color: #777169; }
    /* The bar (Mavcil 73-245): one pill standing on the bottom edge of the
       page, with a concave tail flaring out of each bottom corner — so it
       reads as attached to the edge rather than floating over it. */
    .bar { position: fixed; left: 50%; bottom: 0; z-index: 2147483002; display: flex; align-items: flex-end;
      animation: annot-rise var(--annot-slow) var(--annot-ease) both;
      filter: drop-shadow(0 5.92px 14.8px rgba(11,27,43,.10)) drop-shadow(0 .74px 1.48px rgba(11,27,43,.04)); }
    .bar.placed { transition: left var(--annot-slow) var(--annot-ease); }
    /* Anything centred on the window has to make room for the panel. */
    .toast.shifted { transform: translateX(calc(-50% - var(--annot-panel, 380px) / 2)); }
    /* How big the list reads. It is the one part of the overlay measured in
       dozens of lines, and the one part that positions nothing itself — a card
       is placed in page pixels by hand, so scaling one would move it. */
    .panel .list { zoom: var(--annot-text); }
    /* The tail is the file's own shape, masked so it takes the pill's colour.
       One asset, mirrored for the other end. */
    .bar .tail { width: 13px; height: 16px; flex: none; background: #292524;
      -webkit-mask: var(--tail) center / contain no-repeat; mask: var(--tail) center / contain no-repeat; }
    .bar .tail.right { transform: scaleX(-1); }
    .bar .pill { height: 52px; width: 500px; max-width: 100%; flex: 1 1 auto; min-width: 0; display: flex; align-items: center; justify-content: space-between; gap: 12px;
      padding: 12px 20px; background: #292524; border-radius: 18px 18px 0 0; }
    /* Narrow, the labels give way before anything else: the switch and the
       icons are what the bar is for, and a truncated word still reads. */
    .bar .mode { display: flex; align-items: center; gap: 10px; flex: 0 1 auto; min-width: 0; }
    /* Narrow, the mode that is *on* gives way first. It used to be the other
       way round — the lit one carried the count and was thought worth the room
       — and what that took away at 500px was the word "Browse", which is the
       only way out of review and back to clicking the prototype. Nobody has to
       be told which mode they are in; the switch is showing them. The label
       worth the last of the room is the one naming where the switch goes. */
    .bar .lab { overflow: hidden; text-overflow: ellipsis; }
    /* A label may shrink to an ellipsis but never to nothing. A floor of zero
       let "Browse" reach nought pixels on a phone-width window with the list
       open — a button that is there, named, and impossible to press, and the
       only way out of review at that. */
    .bar .lab { flex: 0 1 auto; min-width: 4.5ch; }
    .bar.tight .lab { min-width: 2.5ch; }
    /* The one that is off is the last to give, and only ever by truncating. */
    /* The lit label goes: the switch beside it already says which mode you
       are in. It is also the button that opens the list — but snug is
       reached by the panel taking the width, so the list it opens is the one
       already standing there. With the panel closed the bar has the whole
       window and the label is never dropped. */
    .bar.snug .lab.on { display: none; }
    /* Too narrow for everything: the device wall needs a window it can put ten
       frames in, so its pair is what goes — the switch and the ✕ are what the
       bar is for. Nothing is allowed to overflow the pill, because what spills
       out of it lands on the label and eats its clicks. */
    /* And before either of those, the gear: a preference is the one thing on
       here nobody is in the middle of, and the way out of review must not be
       what pays for it. Narrower than this there is no room for Settings and
       the window is what has to give. */
    .bar.snug .tools .ico[data-act="settings"] { display: none; }
    .bar.tight .tools .ico[data-act="desktop"], .bar.tight .tools .ico[data-act="mobile"] { display: none; }
    .bar.snug .pill { gap: 10px; }
    .bar.tight .pill { padding: 12px 14px; gap: 8px; }
    .bar.tight .mode { gap: 8px; }
    .bar .tools { display: flex; align-items: center; gap: 20px; flex: none; }

    /* Icons are drawn as masks so state can colour them: the file bakes a
       colour into each export, and the viewport pair has to change. */
    .bar .glyph { display: block; width: 24px; height: 24px; flex: none; background: currentColor;
      -webkit-mask: var(--glyph) center / contain no-repeat; mask: var(--glyph) center / contain no-repeat; }
    /* A 38px disc behind whichever icon is under the cursor, the way the file
       has it — grown from nothing rather than appearing. */
    .bar .ico { position: relative; width: 24px; height: 24px; padding: 0; border: 0; background: transparent; display: grid; place-items: center;
      flex: none; color: rgba(255,255,255,.55); transition: color var(--annot-fast) var(--annot-ease); }
    .bar .ico::before { content: ""; position: absolute; width: 38px; height: 38px; border-radius: 50%; background: rgba(255,255,255,.14);
      opacity: 0; transform: scale(.6); transition: opacity var(--annot-slow) var(--annot-ease), transform var(--annot-slow) var(--annot-ease); }
    .bar .ico:hover { color: #fff; }
    .bar .ico:hover::before, .bar .ico:focus-visible::before { opacity: 1; transform: none; }
    .bar .ico[aria-pressed="true"] { color: #fff; }
    .bar .ico[aria-pressed="true"]::before { opacity: .55; transform: none; }
    .bar .ico .glyph { position: relative; }
    /* The two viewport icons share a 24 box and are not the same picture. The
       phone's ink fills it top to bottom (y 2 to 22, so its mass centres on
       12); the television is a screen from y 3 to 17 with a thin stand under
       it, which centres on 10 and is two pixels of ink shorter. The box is
       what is centred, the ink is what is seen, so the television is grown to
       match the phone's height and dropped onto the same line. */
    .bar .ico[data-act="desktop"] .glyph { width: 26px; height: 26px; transform: translateY(1px); }
    .bar button:focus-visible { outline: 2px solid #ffffff; outline-offset: 4px; border-radius: 6px; }

    /* Browse and Feedback are the switch said in words, and each is also the
       way into that mode — Feedback brings the list with it. */
    .bar .lab { font: 500 14px/1 var(--annot-font); white-space: nowrap; background: transparent; border: 0; padding: 0; margin: 0;
      transition: color var(--annot-fast) var(--annot-ease); }
    .bar .lab.off { color: rgba(255,255,255,.62); }
    .bar .lab.on { color: #fff; }
    .bar .lab:hover { color: #fff; }

    /* The switch, from the file's two frames. The knob is wider than the track
       and overhangs it; the indicator is a power symbol that opens from a bar
       into a ring as Feedback gives way to Browse. */
    .bar .sw { position: relative; width: 51px; height: 28px; padding: 0; border: 0; background: transparent; overflow: hidden; flex: none; }
    .bar .sw .track { position: absolute; top: 5px; left: 12px; width: 35px; height: 18px; border-radius: 42px; background: #6f6f6f;
      transition: background var(--annot-slow) var(--annot-ease), left var(--annot-slow) var(--annot-ease); }
    .bar .sw[aria-checked="true"] .track { left: 3px; background: #ffffff; }
    .bar .sw .well { position: absolute; top: 4px; left: 2px; width: 30px; height: 20px; border-radius: 99px;
      background: linear-gradient(184.898deg, rgba(0,0,0,.3) 14.407%, rgba(0,0,0,0) 87.75%), #787b7c;
      box-shadow: .161px .161px .645px 0 rgba(0,0,0,.3), inset .242px -.444px .605px 0 rgba(0,0,0,.19), inset 0 .202px .121px 0 rgba(255,255,255,.19);
      transition: left var(--annot-slow) var(--annot-ease); }
    .bar .sw[aria-checked="true"] .well { left: 18px; }
    .bar .sw .knob { position: absolute; top: 5px; left: 3px; width: 28px; height: 18px; border-radius: 99px; background: #585d61;
      box-shadow: -.403px .605px .968px .847px rgba(0,0,0,.46), 1.048px 1.129px 2.339px 1.452px rgba(0,0,0,.25), .081px .806px .484px 0 rgba(0,0,0,.58),
        inset .282px 0 .484px 0 rgba(255,255,255,.44), inset -.081px .444px .363px .161px rgba(255,255,255,.12), inset -.121px -.363px .403px 0 rgba(0,0,0,.75),
        inset 0 -1.21px 1.048px 0 rgba(0,0,0,.37), inset -.524px .565px .968px 0 rgba(255,255,255,.25);
      display: grid; place-items: center; transition: left var(--annot-slow) var(--annot-ease); }
    .bar .sw[aria-checked="true"] .knob { left: 19px; }
    .bar .sw .ind { width: 10px; height: 10px; border-radius: 20px; background: transparent; border: 1px solid #939799; box-sizing: border-box;
      transition: width var(--annot-slow) var(--annot-ease), height var(--annot-slow) var(--annot-ease), border-color var(--annot-slow) var(--annot-ease), border-width var(--annot-slow) var(--annot-ease), background var(--annot-slow) var(--annot-ease); }
    /* White, not ink: the knob it stands in is a dark grey disc, and a dark
       bar on it read as a hole rather than as a mark. */
    .bar .sw[aria-checked="true"] .ind { width: 4px; height: 10px; border-width: 0; background: #ffffff; }
    /* Plus Jakarta's ascent and descent are lopsided, so centring the line box
       leaves the letters sitting low. Trim the box to the cap height and the
       baseline, and flex centring then centres what you actually see. */
    .bar .lab { text-box-trim: both; text-box-edge: cap alphabetic; text-box: trim-both cap alphabetic; }
    /* Everything reviewed in this browser, one row a prototype. */
    .reviews { display: flex; flex-direction: column; gap: 2px; margin: 4px 0 12px; max-height: 46vh; overflow: auto; }
    .rev { display: flex; align-items: center; gap: 12px; padding: 10px 12px; border-radius: 12px; }
    .rev:hover { background: #f5f5f5; }
    .rev.here { background: #f5f5f5; }
    .rev .rev-t { font: 600 15px/22px var(--annot-font); display: flex; align-items: center; gap: 8px; }
    .rev .rev-m { font: 400 13px/18px var(--annot-font); color: #777169; display: flex; flex-wrap: wrap; align-items: center; gap: 6px; margin-top: 2px; }
    .rev .btn-t { flex: none; }
    .panel.enter { animation: annot-panel-in var(--annot-slow) var(--annot-ease) both; }
    .panel.leaving { animation: annot-panel-out var(--annot-slow) var(--annot-ease) both; }
    /* The panel follows its own Figma (Mavcil 85-1051): a grey tray carrying
       the title, the four tools and the search, and one white card under them
       holding the list and everything the list can be done with. */
    .panel { position: fixed; top: 0; right: 0; width: min(var(--annot-wide), 62vw); height: 100vh; z-index: 2147483002; background: #f5f5f5; color: #292524;
      display: flex; flex-direction: column; gap: 14px; padding: 20px 8px 8px; box-shadow: -8px 0 32px rgba(41,37,36,.15); }
    .ph { padding: 0 12px; display: flex; align-items: center; gap: 14px; }
    /* flex: 1 does not shrink a heading below the width of its own word:
       min-width is auto until it is said otherwise, so on a phone-width
       window "Annotations" held the row open and pushed the three tools past
       the right edge of the screen — the ✕ among them, which is how the list
       is closed. It truncates now, and the tools keep their place. */
    .ph h3 { margin: 0; font: 500 24px/normal var(--annot-font); letter-spacing: -1.2px; color: #0c0a09;
      flex: 1 1 auto; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .ph .ico, .ph .x { flex: none; }
    .ph .x { position: static; width: 24px; height: 24px; padding: 0; border: 0; background: transparent; display: grid; place-items: center; }
    .ph .x .glyph { display: block; width: 24px; height: 24px; background: #777169;
      -webkit-mask: var(--glyph) center / contain no-repeat; mask: var(--glyph) center / contain no-repeat; transition: background var(--annot-fast) var(--annot-ease); }
    .ph .x:hover .glyph, .ph .x[aria-pressed="true"] .glyph { background: #0c0a09; }
    /* One card, and the list scrolls inside it rather than past it. */
    .pcard { flex: 1; min-height: 0; background: #fff; border-radius: 10px; padding: 12px; display: flex; flex-direction: column; gap: 20px; }
    .list { flex: 1; min-height: 0; overflow: auto; }
    /* What the order sorted by, said out loud above each run of rows. */
    /* What the order sorted by, said out loud above each run of rows. */
    .grp { padding: 18px 0 8px; font: 600 11px/16px var(--annot-font); letter-spacing: .08em; text-transform: uppercase; color: #777169; display: flex; align-items: center; gap: 8px; }
    .grp span { font: 500 11px/16px var(--annot-font); letter-spacing: 0; text-transform: none; background: #fafafa; border-radius: 999px; padding: 1px 8px; }
    .grp:first-child { padding-top: 0; }
    /* A row is its label beside its body. The tiles are strung together by a
       short connector, so a list reads as one thread rather than as rows in a
       table — which is also why the connector belongs to the row below it and
       never crosses a grouping heading. */
    .note-row { display: flex; align-items: stretch; gap: 6px; }
    .note-row + .note-row { margin-top: 16px; position: relative; }
    /* The connector is the tile carried on between two rows, so it is the
       tile's own colour. When the tile moved and this did not, the thread
       between two labels read as a seam rather than as the same piece. */
    .note-row + .note-row::before { content: ""; position: absolute; left: 12px; top: -16px; width: 4px; height: 16px; background: #f5f5f5; border-radius: 999px; }
    /* The tile is the note's label, and pressing it is how the label is
       chosen — a note written without one shows a + rather than nothing,
       because an empty tile says only that something is missing. */
    /* Dark enough to be a tile. At #fafafa it was a white square on a white
       card, and the thing you press to file a note read as nothing at all —
       which is the floor, and #f5f5f5 is a step above it rather than at it.
       Fully round, so the thread that runs between two of them reads as one
       piece with the tiles rather than as a line drawn between two boxes. */
    .note-row .tile { flex: none; width: 28px; padding: 0 4px; border: 0; border-radius: 999px; background: #f5f5f5; display: grid; place-items: center;
      transition: background var(--annot-fast) var(--annot-ease); }
    .note-row .tile img { display: block; width: 20px; height: 20px; }
    .note-row .tile .glyph { display: block; width: 20px; height: 20px; background: #777169;
      -webkit-mask: var(--glyph) center / contain no-repeat; mask: var(--glyph) center / contain no-repeat; }
    .note-row .tile .ltr { font: 700 12px/1 var(--annot-font); color: #777169; }
    /* The row and its tile darken together: with only the body moving, a
       lighter tile and a tinted body met in the middle and the pair stopped
       reading as one row. */
    .note-row:hover .tile { background: #f0efed; }
    .note-row .tile:hover, .note-row .tile[aria-expanded="true"] { background: #e7e5e4; }
    .note-row .body { flex: 1; min-width: 0; display: flex; align-items: center; gap: 14px; padding: 12px 12px 14px 14px; border-radius: 6px; background: #fff; transition: background var(--annot-fast) var(--annot-ease); }
    .note-row:hover .body, .note-row.picked .body { background: #fafafa; }
    /* The row lifts under the pointer: a list of thirty is read by moving
       down it, and the one under the hand should say so. */
    .note-row .body { transform: translateZ(0); transition: background var(--annot-fast) var(--annot-ease), box-shadow var(--annot-fast) var(--annot-ease); }
    .note-row:hover .body { box-shadow: 0 2px 10px rgba(41,37,36,.08); }
    /* The row opens the note, so the row is a button — a div with an onclick
       could not be reached by a keyboard at all. */
    .note-row .open { flex: 1; min-width: 0; display: block; width: 100%; text-align: left; background: none; border: 0; padding: 0; margin: 0; font: inherit; color: inherit; }
    .note-row .m { display: flex; align-items: center; gap: 7px; font: 400 11px/normal var(--annot-font); color: rgba(0,0,0,.58); text-transform: uppercase; }
    .note-row .m .num { font-weight: 600; color: #0c0a09; }
    .note-row .m .dot { flex: none; width: 4px; height: 4px; border-radius: 50%; background: #d6d3d1; }
    .note-row .m .when { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    /* Which screen it was written on, as the thing rather than its name. The
       words were "IPHONE 16 PRO 402×874", which is most of a line that is read
       by the dozen and is the same on every row of a review done on one
       device; the title says it on hover, where somebody is asking. */
    .note-row .m .on { flex: none; width: 13px; height: 13px; background: rgba(0,0,0,.58);
      -webkit-mask: var(--glyph) center / contain no-repeat; mask: var(--glyph) center / contain no-repeat; }
    /* Where it was written, on the left edge the title and the tile keep. A
       pill made an object out of an address. */
    .note-row .st .where { font: 400 12px/16px var(--annot-font); color: #777169; }
    /* Two lines and then an ellipsis. A row is read by the dozen, and one
       verbose first line used to cost three rows of everyone else's; the whole
       of it is on the note's own card, one press away. */
    .note-row .t { font: 500 14px/1.35 var(--annot-font); color: #0c0a09; margin-top: 8px;
      display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; line-clamp: 2; overflow: hidden; }
    /* Only what the meta line has no room for, and only when there is any:
       how it went to the tool, how badly it is wanted, and the screen or the
       build when they are not the ones in front of you. */
    .note-row .st { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; margin-top: 8px; }
    .note-row .pick { flex: none; align-self: center; width: 18px; height: 18px; border-radius: 5px; border: 1.5px solid #a8a29e; background: transparent;
      display: grid; place-items: center; font: 700 11px/1 var(--annot-font); color: transparent; padding: 0; transition: background var(--annot-fast) var(--annot-ease), border-color var(--annot-fast) var(--annot-ease); }
    .note-row .pick[aria-checked="true"] { background: #292524; border-color: #292524; color: #fff; }
    /* The same tick in the header, for all of them at once. "Mixed" is a dash
       rather than a tick: some of them is not all of them. */
    .bulk .pick.all { flex: none; width: 18px; height: 18px; border-radius: 5px; border: 1.5px solid #a8a29e; background: transparent;
      display: grid; place-items: center; font: 700 11px/1 var(--annot-font); color: transparent; padding: 0;
      transition: background var(--annot-fast) var(--annot-ease), border-color var(--annot-fast) var(--annot-ease); }
    .bulk .pick.all:hover { border-color: #292524; }
    .bulk .pick.all[aria-checked="true"], .bulk .pick.all[aria-checked="mixed"] { background: #292524; border-color: #292524; color: #fff; }
    .bulk { display: flex; align-items: center; gap: 20px; padding: 4px 0 9px; font: 500 14px/normal var(--annot-font); letter-spacing: -.28px; }
    .bulk .n { flex: 1; min-width: 0; color: #777169; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .bulk .lnk, .bulk select { flex: none; background: transparent; border: 0; padding: 0; font: inherit; color: #777169; }
    .bulk .lnk:hover, .bulk select:hover { color: #0c0a09; }
    .bulk .lnk.del { color: #dc2626; }
    .bulk .lnk:focus-visible, .bulk select:focus-visible { outline: 2px solid #292524; outline-offset: 2px; border-radius: 4px; }
    .card .err { margin: 10px 0 0; font: 600 13px/18px var(--annot-font); color: #dc2626; }
    /* A question, not an alarm. It was a #fee2e2 block with every word in
       #dc2626 — a saturated fill this system does not have anywhere else, for
       something the reviewer is being asked rather than told. The red is on
       the one button that cannot be undone, which is where this design keeps
       it, and the rest is the quiet surface with a border. */
    .discard { animation: annot-pop var(--annot-slow) var(--annot-ease) both; margin-top: 10px; padding: 12px 14px;
      background: #fafafa; border: 1px solid #e7e5e4; border-radius: 12px; font: 500 13px/18px var(--annot-font); color: #0c0a09; }
    .discard .grow { display: block; margin-bottom: 10px; }
    .discard .row2 { display: flex; gap: 8px; }
    .discard .btn-t { background: transparent; }
    .card.nudge { animation: annot-nudge var(--annot-slow) var(--annot-ease); }
    @keyframes annot-nudge { 0%, 100% { transform: translateX(0) } 20% { transform: translateX(-5px) } 55% { transform: translateX(5px) } 80% { transform: translateX(-2px) } }
    .hint .link, .err .link { background: none; border: 0; padding: 0 0 0 6px; font: 600 13px/18px var(--annot-font); color: #292524; text-decoration: underline; cursor: pointer; }
    .note-menu.wide { width: 280px; }
    .note-menu .opt.line { display: block; text-align: left; }
    .note-menu .opt.line span { display: block; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    /* A pasted picture, while the note is being written. Small, so the card
       stays a card: the note is the point, the picture is a reference. */
    .ref-shelf { position: relative; margin: 8px 0 0; }
    .ref-shelf img { display: block; width: 100%; max-height: 140px; object-fit: contain; object-position: left; background: #f5f5f5; border-radius: 12px; border: 1px solid #f5f5f5; }
    .ref-shelf .x { position: absolute; top: 6px; right: 6px; width: 24px; height: 24px; border-radius: 50%; border: 0; background: #292524; color: #ffffff; font: 600 12px/1 var(--annot-font); display: grid; place-items: center; padding: 0; }
    .ref { margin: 10px 0 0; }
    .ref img { width: 100%; border-radius: 12px; border: 1px solid #f5f5f5; display: block; }
    .ref figcaption { font: 600 11px/16px var(--annot-font); color: #777169; margin-top: 4px; }
    .shots { display: grid; gap: 10px; margin-top: 10px; }
    .shots.two { grid-template-columns: 1fr 1fr; }
    .shots figure { margin: 0; }
    .shots figcaption { font: 600 11px/16px var(--annot-font); color: #777169; margin-top: 4px; }
    .shots img { width: 100%; border-radius: 12px; border: 1px solid #f5f5f5; display: block; }
    .find { display: flex; gap: 5px; padding: 0 12px; align-items: stretch; }
    .find input { flex: 1; min-width: 0; background: #fff; color: #292524; border: 1px solid #e7e5e4; border-radius: 50px; padding: 12px 16px;
      font: 400 14px/normal var(--annot-font); letter-spacing: -.56px; }
    .find input::placeholder { color: rgba(0,0,0,.58); }
    .find input::-webkit-search-cancel-button { -webkit-appearance: none; appearance: none; }
    /* The chips that used to sit under the search — All, and one per priority
       — are behind this button now. A row of them was a row of counts nobody
       read, and the design has one control where they were. */
    /* A circle, not whatever the search box's height makes of it: the row
       stretches its children, and 36px wide against a 46px input is an oval. */
    .find .sift { flex: none; align-self: center; width: 36px; height: 36px; background: #fff; border: 1px solid #e7e5e4; border-radius: 50%; display: grid; place-items: center; padding: 0; }
    .find .sift .glyph { display: block; width: 20px; height: 20px; background: #777169;
      -webkit-mask: var(--glyph) center / contain no-repeat; mask: var(--glyph) center / contain no-repeat; transition: background var(--annot-fast) var(--annot-ease); }
    .find .sift[aria-expanded="true"] { border-color: #0c0a09; }
    .find .sift[aria-expanded="true"] .glyph, .find .sift:hover .glyph { background: #0c0a09; }
    /* Narrowed or reordered, the button says so without being opened. */
    .find .sift.on::after { content: ""; position: absolute; margin: -22px 0 0 22px; width: 6px; height: 6px; border-radius: 50%; background: #0c0a09; }
    .find input:focus-visible, .find .sift:focus-visible { outline: 2px solid #292524; outline-offset: 1px; }
    /* What the sift button opens, and what a row's label tile opens: the same
       small menu, placed against whatever was pressed. */
    .pmenu { position: fixed; z-index: 2147483006; width: 232px; max-height: min(420px, calc(100vh - 120px)); overflow: auto;
      background: #fff; border: 1px solid #e7e5e4; border-radius: 12px; padding: 6px; box-shadow: 0 12px 32px rgba(41,37,36,.18);
      animation: annot-pop var(--annot-slow) var(--annot-ease) both; }
    .pmenu .opt { display: flex; align-items: center; gap: 10px; width: 100%; text-align: left; padding: 7px 8px; border: 0; border-radius: 8px;
      background: transparent; font: 500 14px/20px var(--annot-font); color: #292524; }
    .pmenu .opt:hover { background: #fafafa; }
    .pmenu .opt img { width: 18px; height: 18px; flex: none; display: block; }
    .pmenu .opt .box { width: 18px; height: 18px; flex: none; border-radius: 5px; border: 1.5px solid #e7e5e4; display: grid; place-items: center;
      font: 700 11px/1 var(--annot-font); color: transparent; }
    .pmenu .opt[aria-checked="true"] .box { background: #292524; border-color: #292524; color: #fff; }
    /* Show and Order are one-of-many: exactly one is on, and there is no off
       to press a second time — "All" and "As written" are what going back
       means, and they are in the list. A square with a tick in it promised
       otherwise, which is why the first thing anyone did was press the on one
       again and watch nothing happen. */
    .pmenu .pgroup { display: contents; }
    /* Round rather than square, and otherwise the same mark as the rest of
       the overlay: filled ink with a white dot in it. It used to invert — an
       ink ring around a transparent middle with an ink dot inside — which is
       half the disc filled and two weights of the same colour a pixel and a
       half apart, and it read as heavy beside the checkboxes under it. */
    .pmenu .opt .box.pick { border-radius: 50%; }
    .pmenu .opt[aria-checked="true"] .box.pick::after { content: ""; width: 6px; height: 6px; border-radius: 50%; background: #fff; }
    .pmenu .opt .n { margin-left: auto; color: #777169; font: 500 13px/20px var(--annot-font); }
    .pmenu .pmenu-t { font: 600 11px/16px var(--annot-font); letter-spacing: .08em; text-transform: uppercase; color: #777169; padding: 8px 8px 4px; }
    /* The way out of all of it: one row under the lot, separated from the
       options it undoes rather than sitting among them as a fourth order. */
    .pmenu .opt.clear { margin-top: 6px; border-top: 1px solid #e7e5e4; border-radius: 0 0 8px 8px; padding-top: 10px; color: #4e4e4e; }
    .pmenu .opt.clear:hover { color: #0c0a09; }
    .pill.where { background: #fff; color: #4e4e4e; border: 1px solid #f5f5f5; }
    .pill.must { background: #fee2e2; color: #dc2626; } .pill.should { background: #f5f5f5; color: #4e4e4e; } .pill.nice { background: #f0efed; color: #16a34a; }
    /* Nothing in the list is not a problem to be boxed off and explained at
       length — it is the ordinary state of a review nobody has started. So it
       sits in the middle of the space it has, says one thing, and says what to
       do under it. The panel card is the box; a second one inside it was a
       panel drawn twice. */
    /* The list is a plain block, so filling it is a min-height of 100% rather
       than a flex grow with nothing around it to grow against. */
    .empty { box-sizing: border-box; min-height: 100%; display: flex; flex-direction: column;
      align-items: center; justify-content: center;
      gap: 4px; padding: 24px; text-align: center; color: #777169; font: 400 13px/18px var(--annot-font); }
    .empty b { font: 500 15px/22px var(--annot-font); color: #0c0a09; }
    /* Masked, like every other picture in the overlay, so it takes one colour
       from here rather than bringing its own black in with it. */
    .empty .art { width: 132px; height: 132px; margin-bottom: 10px; flex: none; background: #d6d3d1;
      -webkit-mask: var(--art) center / contain no-repeat; mask: var(--art) center / contain no-repeat; }
    /* Narrowed to nothing is a smaller moment than an empty review: a filter
       is on, and taking it off is one press away. No picture for that. */
    .empty.narrowed { justify-content: flex-start; padding-top: 48px; }
    /* Black is the primary here, as on the composer and the note card: the
       design this panel follows has no lime in it. */
    .foot { flex: none; padding: 0; border-top: 0; display: flex; flex-direction: column; align-items: center; gap: 14px; }
    .foot .btn-p { width: 100%; background: #292524; color: #fff; border: 0; border-radius: 9999px; padding: 20px 16px;
      font: 500 16px/normal var(--annot-font); letter-spacing: -.32px; }
    .foot .btn-p[disabled] { background: #e7e5e4; color: #777169; }
    .foot .btn-s { width: 100%; background: transparent; color: #0c0a09; border: 1px solid #d6d3d1; border-radius: 9999px; padding: 16px;
      font: 500 15px/normal var(--annot-font); letter-spacing: -.3px; }
    .foot .btn-s[disabled] { color: #e7e5e4; border-color: #fafafa; }
    .foot .lnk { background: transparent; border: 0; padding: 0; font: 500 14px/normal var(--annot-font); letter-spacing: -.28px; color: #777169; }
    .foot .lnk:hover { color: #0c0a09; }
    .foot .lnk[disabled] { color: #e7e5e4; }
    .foot .lnk:focus-visible { outline: 2px solid #292524; outline-offset: 2px; border-radius: 4px; }
    .foot .row2 { display: flex; gap: 20px; justify-content: center; }
    .foot .hint { font: 400 12px/16px var(--annot-font); color: #777169; text-align: center; margin: 0; }
    .foot .err { font: 400 12px/16px var(--annot-font); color: #dc2626; text-align: center; margin: 0; }
    .foot .hint a { color: #0c0a09; }
    /* The report and the summary are of the same notes, so they stand on one
       row: the summary is a square beside it rather than a third word in the
       row of quiet links, where it read as another thing to decide between. */
    .foot .acts { width: 100%; display: flex; align-items: center; gap: 8px; }
    .foot .acts .grow { flex: 1 1 auto; min-width: 0; }
    /* A circle, not whatever the row's height makes of it: stretched to match
       the pill beside it, 48 wide against a 46 tall button is an oval. And it
       goes to the primary's own black under the pointer — it is an action,
       not a quieter version of one. */
    .foot .sq { flex: none; width: 48px; height: 48px; align-self: center; padding: 0; display: grid; place-items: center;
      background: transparent; color: #0c0a09; border: 1px solid #d6d3d1; border-radius: 50%; }
    .foot .sq:hover:not(:disabled) { background: #292524; border-color: #292524; color: #fff; }
    .foot .sq:disabled { opacity: .45; }
    .foot .sq .glyph { display: block; width: 20px; height: 20px; background: currentColor;
      -webkit-mask: var(--glyph) center / contain no-repeat; mask: var(--glyph) center / contain no-repeat; }
    /* Something Annot said stays said until it says something else. On a line
       the reviewer has read and acted on that is a line over the footer for
       the rest of the session, so it carries the way to take it down. */
    .foot .said { position: relative; padding: 0 22px; }
    /* What Annot did, with the mark of what did it — a paragraph of grey type
       with nothing in front of it read as an error nobody had caused. */
    .foot .hint .glyph, .foot .err .glyph { display: inline-block; vertical-align: -3px; width: 15px; height: 15px; margin-right: 6px;
      background: currentColor; -webkit-mask: var(--glyph) center / contain no-repeat; mask: var(--glyph) center / contain no-repeat; }
    /* A press that has gone somewhere and is waiting to be answered. */
    .foot .sq.busy { color: #a8a29e; }
    .foot .sq.busy .glyph { animation: annot-breathe 1.2s var(--annot-ease) infinite alternate; }
    .foot .hint-x { position: absolute; top: -3px; right: 0; width: 20px; height: 20px; padding: 0; border: 0;
      border-radius: 50%; background: transparent; color: #a8a29e; font: 400 12px/1 var(--annot-font); display: grid; place-items: center; }
    .foot .hint-x:hover { background: #f0efed; color: #0c0a09; }

    /* Where a switch lives, or why it cannot be thrown yet: the line under
       what it does, in the quietest tone this card has. */
    .modal .switchrow .fine.also { display: block; margin: 2px 0 0; color: #a8a29e; }
    /* What the last check said, and the way to take the key out: a key that
       is stored and refused is one the reviewer wants gone, and pasting
       something else over it was the only way there was. */
    /* Inside the field, before Test: a stored key shows as a run of spaces,
       which says a key is there and nothing about which one. */
    .modal .field .eye { position: absolute; right: 8px; top: 50%; transform: translateY(-50%); width: 32px; height: 32px;
      padding: 0; border: 0; border-radius: 50%; background: transparent; display: grid; place-items: center; }
    .modal .field .eye + .inset { right: 45px; }
    .modal .field:has(.eye:not([hidden])) input { padding-right: 124px; }
    .modal .field .eye .glyph { display: block; width: 18px; height: 18px; background: #777169;
      -webkit-mask: var(--glyph) center / contain no-repeat; mask: var(--glyph) center / contain no-repeat; }
    .modal .field .eye:hover .glyph, .modal .field .eye[aria-pressed="true"] .glyph { background: #0c0a09; }
    .modal .field .eye[hidden] { display: none; }
    /* The changelog summary, which is a paragraph somebody reads before they
       paste it — it used to arrive in the panel's one-line status slot. */
    .modal .box.summary { width: 460px; }
    .modal .box.summary h2 { display: flex; align-items: center; gap: 9px; }
    .modal .box.summary h2 .glyph { flex: none; width: 20px; height: 20px; background: #292524;
      -webkit-mask: var(--glyph) center / contain no-repeat; mask: var(--glyph) center / contain no-repeat; }
    .modal .sum-body { margin: 18px 0 0; padding: 16px; min-height: 96px; background: #fafafa; border: 1px solid #e7e5e4; border-radius: 12px; }
    .modal .sum-body p { margin: 0; font: 400 14px/21px var(--annot-font); color: #292524; }
    .modal .sum-body .said { white-space: pre-wrap; user-select: text; }
    .modal .sum-body .thinking { color: #a8a29e; animation: annot-breathe-text 1.2s var(--annot-ease) infinite alternate; }
    @keyframes annot-breathe-text { from { opacity: .55 } to { opacity: 1 } }
    .modal .sum-acts { display: flex; gap: 8px; margin: 16px 0 0; }
    .modal .sum-acts:empty { display: none; }
    .modal .sum-acts .btn-p { flex: 1 1 auto; }
    .modal .keyline { display: flex; align-items: baseline; gap: 12px; }
    .modal .keyline .fine { flex: 1 1 auto; min-width: 0; margin-top: 8px; }
    .modal .keyline .link.del { flex: none; color: #dc2626; text-decoration: underline; }
    .modal .fine .dim { color: #a8a29e; }
    .modal .fine .ok { color: #16a34a; }
    .modal .fine .warn { color: #dc2626; }
    /* Never in the way: a hint goes on its own, so only a link inside one is
       clickable. */
    /* Every screen at once. A frame is a real viewport, so the page's own
       breakpoints answer it — which a narrowed column can never do. */
    /* Beside the panel, not under it: the wall's own ✕ and Reload sit at its
       top right, which is exactly where the panel stands. */
    /* The ground is a step darker than the bar that stands on it. Both were
       #292524, so the bar dissolved into the wall and into the sheet — the one
       piece of furniture that must never be hard to find. */
    .wall { position: fixed; inset: 0 var(--annot-panel, 0px) 0 0; z-index: 2147482900; background: #1c1917; color: #ffffff; display: flex; flex-direction: column;
      animation: annot-fade var(--annot-slow) var(--annot-ease) both; container-type: inline-size; }
    /* Title on one line, controls on the next when the row runs out — a single
       flex row of eight things made "9 of 14 devices" wrap into a tall oval
       and the Zoom select shrink to a chip the size of its caret. */
    .wall-top { display: flex; flex-wrap: wrap; align-items: center; gap: 10px 14px; padding: 12px 16px; border-bottom: 1px solid rgba(255,255,255,.12); }
    .wall-top .wall-title { flex: 1 1 160px; min-width: 0; display: flex; flex-direction: column; gap: 2px; }
    .wall-top b { font: 600 16px/24px var(--annot-font); }
    .wall-top .fine { margin: 0; color: #a8a29e; font: 400 12px/16px var(--annot-font);
      overflow: hidden; text-overflow: ellipsis; white-space: nowrap; max-width: 100%; }
    .wall-top .wall-acts { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; flex: 1 1 auto; justify-content: flex-end; }
    .wall-top .wall-acts > * { flex: none; }
    .wall-top [data-act="picks"] { white-space: nowrap; max-width: none; }
    .wall-top .zoom { display: flex; align-items: center; gap: 8px; font: 600 13px/18px var(--annot-font); color: #a8a29e; }
    /* Same height and weight as the pills beside it — 12px padding made Fit
       look like a caption rather than a control. */
    .wall-top select { appearance: none; -webkit-appearance: none; background: #1c1917; color: #ffffff; border: 1px solid rgba(255,255,255,.3);
      border-radius: 9999px; padding: 7px 32px 7px 14px; font: 600 13px/18px var(--annot-font); min-width: 4.5em;
      background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%23ffffff' stroke-width='1.5' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='m6 9.5 6 6 6-6'/%3E%3C/svg%3E");
      background-repeat: no-repeat; background-position: right 10px center; background-size: 16px 16px;
      transition: border-color var(--annot-fast) var(--annot-ease); }
    .wall-top select:hover { border-color: rgba(255,255,255,.45); }
    .wall-top select:focus-visible { outline: 0; border-color: #ffffff; }
    .wall-top .btn-t { background: transparent; color: #ffffff; border-color: rgba(255,255,255,.3); }
    /* The wall's own width, not the window's — with the panel open the wall
       is already the narrow thing, and a viewport query would still see a
       thousand pixels. */
    @container (max-width: 720px) {
      .wall-top .fine { display: none; }
      .wall-top .wall-acts { justify-content: flex-start; width: 100%; }
      .wall-top .zoom .zoom-lab { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); }
    }
    /* .btn-t:hover fills with #f0efed, which on the wall is white type on a
       near-white pill: the words went. Up here the ground is dark, so hover
       is a little more light rather than a lot. */
    .wall-top .btn-t:hover:not(:disabled) { background: rgba(255,255,255,.12); border-color: rgba(255,255,255,.55); color: #ffffff; }
    /* A toggle that looks the same thrown and not says nothing. Pressed is
       the white pill, which is the only fill this ground has. */
    .wall-top .btn-t[aria-pressed="true"] { background: #ffffff; border-color: #ffffff; color: #1c1917; }
    .wall-top .btn-t[aria-pressed="true"]:hover:not(:disabled) { background: #f0efed; border-color: #f0efed; color: #1c1917; }
    /* The one whose whole label is a picture. */
    .wall-top .btn-t.ico-t { padding: 6px 10px; display: grid; place-items: center; }
    .wall-top .btn-t.ico-t svg { display: block; }
    .wall-top .x { position: static; background: rgba(255,255,255,.12); color: #ffffff; }
    /* Room at the bottom for the bar, which stays in front of all of this. */
    /* The devices wrap onto as many rows as they need. One row of fourteen ran
       four thousand pixels wide inside a thousand-pixel window, with ten of
       them off the right edge behind a sideways scroll nobody goes looking
       for — and the only zoom that would have fitted them on one line is one
       nothing is legible at. Down is the scroll a page already has. */
    .wall-scroll { flex: 1 1 auto; overflow: auto; display: flex; flex-wrap: wrap;
      align-items: flex-start; align-content: flex-start; gap: 22px; padding: 22px 22px 96px; }
    /* The frame is its real size and then scaled, so the room it takes is the
       scaled size — otherwise every device would leave a gap the width of a
       phone next to it. */
    .wall .dev { margin: 0; flex: none; width: calc(var(--w) * 1px * var(--z, 1)); }
    /* A device arriving on the wall, and one leaving it. */
    .wall .dev.coming { animation: annot-pop var(--annot-slow) var(--annot-ease) both; }
    .wall .dev.going { animation: annot-pop var(--annot-slow) var(--annot-ease) reverse both; }
    .wall .box { position: relative; width: 100%; height: calc(var(--h) * 1px * var(--z, 1)); }
    .wall .dev figcaption { display: flex; align-items: baseline; gap: 8px; margin: 0 0 8px; font: 600 13px/18px var(--annot-font); }
    .wall .dev figcaption .px { color: #a8a29e; font-weight: 400; }
    .wall .dev figcaption .only { margin-left: auto; background: transparent; border: 1px solid rgba(255,255,255,.3); color: #ffffff;
      border-radius: 999px; width: 22px; height: 22px; display: grid; place-items: center; font: 600 11px/1 var(--annot-font); padding: 0; align-self: center; }
    .wall .dev figcaption .only:hover { background: rgba(255,255,255,.12); }
    .wall .screen { position: absolute; top: 0; left: 0; width: calc(var(--w) * 1px); height: calc(var(--h) * 1px);
      background: #fff; border-radius: 14px; overflow: hidden; box-shadow: 0 14px 40px rgba(0,0,0,.35);
      transform: scale(var(--z, 1)); transform-origin: top left; }
    .wall .screen iframe { width: 100%; height: 100%; border: 0; display: block; }
    /* Inside the screen, so a marker sits where the note was written and is
       scaled with the frame it belongs to. */
    .wall .marks { position: absolute; inset: 0; pointer-events: none; }
    .wall .marks .marker { pointer-events: auto; }
    .wall .blocked { position: absolute; inset: 0; margin: 0; display: grid; place-items: center; padding: 24px; text-align: center;
      background: #f5f5f5; color: #4e4e4e; font: 400 14px/20px var(--annot-font); }
    /* display:grid beats the browser's own [hidden], so say it here. */
    .wall .blocked[hidden] { display: none; }

    /* Every annotation at once: the wall's shape, with the note's own card in
       place of a device. It is the same card that opens over the page — laid
       out in a row rather than over the thing it is about, which is all this
       does to it. */
    /* It makes room for the panel it was opened from — the panel stays in
       front of it, and a ✕ underneath one is a ✕ nobody can press. */
    .preview-all { position: fixed; inset: 0 var(--annot-panel, 0px) 0 0; z-index: 2147482901; background: #1c1917; color: #ffffff;
      display: flex; flex-direction: column; animation: annot-fade var(--annot-slow) var(--annot-ease) both; }
    /* Room at the bottom for the bar, which stays in front of all of this. */
    /* A grid rather than a wrapping row: the cards are different heights, and
       flex-wrap staircases them — #3 under #1 with a hole beside it. Rows
       keep the reading order, left to right from #1. */
    /* The sheet (Mavcil 100-1822): a white page on the dark ground, scrolled
       rather than paged, with the review written down it. */
    .preview-list { flex: 1 1 auto; overflow-y: auto; overflow-x: hidden; padding: 40px 24px 96px; }
    .preview-all .x.float { position: absolute; right: 18px; top: 18px; z-index: 1; width: 36px; height: 36px; padding: 0; border: 0;
      border-radius: 50%; background: rgba(255,255,255,.14); display: grid; place-items: center; }
    .preview-all .x.float:hover { background: rgba(255,255,255,.24); }
    .preview-all .x.float .glyph { width: 18px; height: 18px; background: #fff;
      -webkit-mask: var(--glyph) center / contain no-repeat; mask: var(--glyph) center / contain no-repeat; }
    .sheet { max-width: 720px; margin: 0 auto; background: #fff; color: #0c0a09; border-radius: 10px; padding: 46px 60px 56px;
      font: 400 15px/22px var(--annot-font); }
    .sheet header { padding-bottom: 18px; border-bottom: 1px solid #e7e5e4; margin-bottom: 26px; }
    .sheet header h2 { margin: 0; font: 500 24px/normal var(--annot-font); letter-spacing: -.72px; color: #0c0a09; }
    .sheet header .url { margin: 6px 0 0; font: 400 12px/16px var(--annot-font); letter-spacing: -.36px; color: #777169;
      overflow-wrap: anywhere; }
    .sheet header .fine { margin: 4px 0 0; font: 400 12px/16px var(--annot-font); color: #a8a29e; }
    .sheet .run { list-style: none; margin: 0; padding: 0; }
    /* The disc and the thread that runs from it: a review reads as one thread
       of annotations, the way the panel's rows do. */
    /* The review arrives one annotation at a time, in the order it is read.
       Six of --annot-step is a quarter of a second for the whole page, which
       is a page settling rather than a page performing — and the seventh
       onwards arrive with the sixth, because a reader is already reading by
       then. The step is a third name on the line that declares the other two,
       so there is still no duration written anywhere but there. */
    .sheet .entry { display: grid; grid-template-columns: 32px 1fr; gap: 11px; padding-bottom: 34px;
      animation: annot-rise var(--annot-slow) var(--annot-ease) backwards; }
    .sheet .entry:nth-child(2) { animation-delay: var(--annot-step); }
    .sheet .entry:nth-child(3) { animation-delay: calc(var(--annot-step) * 2); }
    .sheet .entry:nth-child(4) { animation-delay: calc(var(--annot-step) * 3); }
    .sheet .entry:nth-child(5) { animation-delay: calc(var(--annot-step) * 4); }
    .sheet .entry:nth-child(n+6) { animation-delay: calc(var(--annot-step) * 5); }
    .sheet .entry:last-child { padding-bottom: 0; }
    .sheet .entry .mark { display: flex; flex-direction: column; align-items: center; gap: 8px; }
    .sheet .entry .n { width: 32px; height: 32px; flex: none; border-radius: 50px; background: #292524; color: #fff;
      display: grid; place-items: center; font: 500 15px/1 var(--annot-font); }
    .sheet .entry .thread { flex: 1 1 auto; width: 2px; border-radius: 2px; background: #e7e5e4; }
    .sheet .entry:last-child .thread { display: none; }
    .sheet .entry .top { display: flex; align-items: center; gap: 12px; min-height: 32px; }
    .sheet .entry .tags { flex: 1 1 auto; display: flex; flex-wrap: wrap; gap: 10px; font: 500 13px/normal var(--annot-font); color: rgba(0,0,0,.6); }
    .sheet .entry .tags .tag.must { color: #dc2626; } .sheet .entry .tags .tag.should { color: #4e4e4e; } .sheet .entry .tags .tag.nice { color: #16a34a; }
    .sheet .entry .tags .tag.none { color: #a8a29e; }
    .sheet .entry .ago { flex: none; font: 500 12px/normal var(--annot-font); color: #989898; }
    .sheet .entry .more { flex: none; width: 20px; height: 20px; padding: 0; border: 0; background: transparent; display: grid; place-items: center; }
    .sheet .entry .more .glyph { display: block; width: 20px; height: 20px; background: #777169;
      -webkit-mask: var(--glyph) center / contain no-repeat; mask: var(--glyph) center / contain no-repeat; }
    .sheet .entry .more:hover .glyph { background: #0c0a09; }
    .sheet .entry h4 { margin: 2px 0 0; font: 600 15px/22px var(--annot-font); color: #0c0a09; }
    .sheet .entry .said > p { margin: 4px 0 0; font: 400 15px/22px var(--annot-font); color: #292524; white-space: pre-wrap; }
    .sheet .entry .where { font: 400 12px/16px var(--annot-font); color: #777169; }
    /* The picture is never blown up past the pixels it has. A fixed window
       with object-fit: contain did both of the things that make a screenshot
       look bad: it stretched a small crop until it was soft, and it dropped a
       wide one into a grey letterbox. Its own size, shrunk to fit the column
       when it is bigger than that, and never larger than that. */
    .sheet .entry .shot { display: block; width: fit-content; max-width: 100%; margin-top: 16px; padding: 0; border: 0;
      border-radius: 9px; overflow: hidden; background: #f5f5f5; cursor: zoom-in; }
    .sheet .entry .shot img { display: block; width: auto; height: auto; max-width: 100%; max-height: 440px; }
    .sheet .entry .shot:focus-visible { outline: 2px solid #292524; outline-offset: 2px; }
    /* Narrow, the page gives up its margins before it gives up the picture. */
    @media (max-width: 700px) { .sheet { padding: 28px 20px 32px; } }

    /* The widths, over the bar: the same dark plate the bar is drawn in. */
    /* Above the bar: a menu the bar opens must not be covered by it. */
    .picks { position: fixed; z-index: 2147483005; width: 300px; max-width: calc(100vw - 24px); max-height: min(560px, calc(100vh - 140px)); display: flex; flex-direction: column;
      padding: 10px; border-radius: 20px; background: #1c1917; color: #ffffff;
      box-shadow: 0 18px 44px rgba(41,37,36,.45); animation: annot-pop var(--annot-slow) var(--annot-ease) both; }
    .picks-list { flex: 1 1 auto; overflow: auto; min-height: 0; }
    .picks-f { flex: none; display: flex; align-items: center; gap: 10px; padding: 8px 6px 2px; }
    .picks-f .btn-t { background: transparent; color: #ffffff; border-color: rgba(255,255,255,.3); }
    .picks-f .fine { margin: 0; font: 400 11px/15px var(--annot-font); color: #a8a29e; }
    .picks-t { flex: none; font: 600 11px/16px var(--annot-font); letter-spacing: .08em; text-transform: uppercase; color: #a8a29e; padding: 4px 10px 8px; }
    .picks .size { display: grid; grid-template-columns: 20px 1fr auto; align-items: center; gap: 2px 10px; width: 100%; text-align: left; padding: 8px 10px; border: 0; border-radius: 12px; background: transparent; color: #ffffff; }
    .picks .size:hover { background: rgba(255,255,255,.08); }
    .picks .size .box { width: 20px; height: 20px; border-radius: 6px; border: 1px solid rgba(255,255,255,.4); display: grid; place-items: center;
      font: 700 12px/1 var(--annot-font); color: transparent; transition: background var(--annot-fast) var(--annot-ease), border-color var(--annot-fast) var(--annot-ease); }
    .picks .size[aria-checked="true"] .box { background: #ffffff; border-color: #ffffff; color: #0c0a09; }
    .picks .size .nm { font: 600 14px/20px var(--annot-font); }
    .picks .size .px { font: 600 13px/20px var(--annot-font); color: #a8a29e; }
    .picks .size .note { grid-column: 2 / -1; font: 400 12px/16px var(--annot-font); color: #a8a29e; }
    /* Off is dimmed, not recoloured: the name stays readable either way. */
    .picks .size[aria-checked="false"] .nm { color: #a8a29e; }
    .coach { animation: annot-pop var(--annot-slow) var(--annot-ease) both; position: fixed; z-index: 2147483006; max-width: 300px; background: #292524; color: #fff; border-radius: 24px; padding: 16px 20px; box-shadow: 0 16px 40px rgba(41,37,36,.4); font: 400 14px/20px var(--annot-font); pointer-events: none; }
    .coach a, .coach button { pointer-events: auto; }
    .coach .tour-acts { margin-top: 12px; gap: 8px; align-items: center; }
    .coach .tour-acts .btn-t { padding: 6px 14px; }
    .coach .tour-acts .link { background: none; border: 0; padding: 0; font: 600 13px/18px var(--annot-font); color: #a8a29e; text-decoration: underline; text-underline-offset: 3px; }
    .coach b { display: block; font: 600 15px/22px var(--annot-font); color: #a8a29e; margin-bottom: 2px; }
    .coach .step { font: 600 11px/16px var(--annot-font); color: #777169; letter-spacing: .06em; text-transform: uppercase; margin-bottom: 6px; }
    .modal { animation: annot-fade var(--annot-slow) var(--annot-ease) both; position: fixed; inset: 0; z-index: 2147483005; background: rgba(41,37,36,.55); display: grid; place-items: center; padding: 24px; }
    /* A card that stepped in for one already standing does not arrive: it is
       the same card showing a different step, and growing a second one in the
       first one's place is two animations for one thing. */
    .modal.swapped, .modal.swapped .box { animation: none; }
    .modal .box { animation: annot-pop var(--annot-slow) var(--annot-ease) both; position: relative; background: #fff; color: #292524; border-radius: 24px; padding: 32px; width: 420px; max-width: 100%; max-height: 86vh; overflow: auto; }
    .modal h2 { margin: 0 0 6px; font: 600 24px/31px var(--annot-font); letter-spacing: -.02em; }
    .modal .box.wide h2 { margin-bottom: 22px; }
    .modal .lede { margin: 0 0 20px; font: 400 15px/22px var(--annot-font); color: #4e4e4e; }
    .modal label { display: block; font: 600 14px/20px var(--annot-font); margin: 0 0 6px; }
    .modal input[type=text] { width: 100%; background: #fff; color: #292524; border: 1px solid #d6d3d1; border-radius: 12px; padding: 12px 16px; font: 400 16px/24px var(--annot-font);
      transition: border-color var(--annot-fast) var(--annot-ease); }
    /* A field of its own carries the focus in its border (below), so the ring
       is for the rest — a checkbox, a file button, anything without a border
       to darken. */
    .modal input[type=file]:focus-visible, .modal input[type=checkbox]:focus-visible { outline: 2px solid #292524; outline-offset: 1px; }
    .modal select, .modal input[type=text], .modal input[type=password], .modal textarea { outline: 0; }
    .modal .btn-p { width: 100%; margin-top: 16px; }
    .modal .x { position: absolute; top: 18px; right: 18px; }
    .modal .box.wide { width: 520px; }
    .modal .sec { border-top: 1px solid #f5f5f5; margin-top: 20px; padding-top: 16px; }
    .modal .sec:first-of-type { border-top: 0; margin-top: 4px; padding-top: 0; }
    .modal .sec h3 { margin: 0 0 12px; font: 600 16px/24px var(--annot-font); }
    /* A settings section is a form: every control gets air above its label,
       and its footnotes read from the left like the rest of it. The centred
       .fine is for the first-run and connect cards, which are prose. */
    .modal .sec label { margin-top: 20px; margin-bottom: 8px; }
    .modal .sec h3 + label, .modal .sec > label:first-child { margin-top: 0; }
    .modal .sec .fine { text-align: left; margin-top: 8px; }
    .modal .sec .row2 { margin-top: 12px; }
    .modal .sec .fine + .btn-t, .modal .sec .fine + .btn-p { margin-top: 12px; }
    .modal select { width: 100%; background: #fff; color: #292524; border: 1px solid #d6d3d1; border-radius: 12px; padding: 11px 14px; font: 400 15px/22px var(--annot-font);
      transition: border-color var(--annot-fast) var(--annot-ease); }
    .modal input[type=password] { width: 100%; background: #fff; color: #292524; border: 1px solid #d6d3d1; border-radius: 12px; padding: 12px 16px; font: 400 16px/24px var(--annot-font);
      transition: border-color var(--annot-fast) var(--annot-ease); }
    /* The chevron is drawn here rather than left to the browser: the native one
       is painted hard against the right border with no padding of its own, and
       nothing in CSS moves it. Turning the appearance off takes it away, and this puts
       one back where there is room for it — the icons' own language, a 24 grid
       with 1.5 round strokes, in the colour of the text beside it. The right
       padding is the gap plus the glyph, so a long option name stops short of
       it rather than running underneath. */
    .modal select { appearance: none; -webkit-appearance: none; padding-right: 42px;
      background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%23292524' stroke-width='1.5' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='m6 9.5 6 6 6-6'/%3E%3C/svg%3E");
      background-repeat: no-repeat; background-position: right 16px center; background-size: 18px 18px; }
    /* A button that belongs to the field it acts on stands inside it, on the
       right, rather than under it looking like the next thing to do. The
       field's right padding clears it, and it is placed with insets rather
       than a translate, because every button takes the press through one
       transform and a second one on the same element would fight it. */
    .modal .field { position: relative; }
    .modal .field input { padding-right: 84px; }
    .modal .field .inset { position: absolute; right: 7px; top: 7px; bottom: 7px; display: grid; place-items: center;
      padding: 0 14px; background: #fff; }
    .modal .field .inset[hidden] { display: none; }
    .modal .row2 { display: flex; gap: 8px; align-items: center; margin-top: 12px; }
    .modal .row2 input[type=text] { flex: 1; }
    .modal .grow { flex: 1; }
    .modal .fine.left { text-align: left; margin-top: 8px; }
    .modal .fine.warn { color: #dc2626; }
    .modal .fine.ok { color: #16a34a; }
    .modal .err { color: #dc2626; font: 400 13px/18px var(--annot-font); margin: 8px 0 0; min-height: 1px; }
    /* Settings follows its own Figma (Mavcil 60-1282): who is reviewing across
       the top, then the tabs, then one pane. The heading is there for the
       dialog to be named by and for nothing else — the card says what it is by
       what is on it. */
    .vh { position: absolute; width: 1px; height: 1px; margin: -1px; padding: 0; overflow: hidden; clip-path: inset(50%); white-space: nowrap; pointer-events: none; }
    /* Six tabs need more shoulder than four did. */
    /* The card no longer scrolls as a whole: who is reviewing, the tabs and
       the line at the end stay put and the pane between them is what moves.
       Appearance is six choices deep and the card gave no sign of it — "List
       text size" was cut at the edge and two more sections were below the
       fold with nothing to say so. */
    .modal .box.settings { padding: 24px; width: 640px; display: flex; flex-direction: column; overflow: hidden; }
    .modal .settings .pane { flex: 1 1 auto; min-height: 0; overflow-y: auto; scrollbar-width: thin; }
    /* A hairline, not a fade. The pane has to say there is more below it —
       the scrollbar here is an overlay one and takes no width at all, so it
       says nothing until it is already being used — and every version of
       saying it with white over the content read as the copy being broken
       rather than as an edge, because that is what washing out the last line
       of a sentence looks like. This is the same hairline the rest of the
       card is drawn with, at the edge the content runs past, and it touches
       no pixel of the text. */
    .modal .settings .pane::after { content: ""; display: block; position: sticky; bottom: 0; height: 1px;
      margin: -1px 0 0; pointer-events: none; background: #e7e5e4; }
    .modal .settings .pane.ended::after { display: none; }
    .modal .settings .lrow { display: flex; align-items: center; gap: 6px; margin-top: 8px; background: #fff; }
    /* The row you type a new one into is one of the list, so it keeps the
       same gap: flush against the last label it read as part of it. */
    .modal .settings #setLabels + .field.add { margin-top: 8px; }
    .modal .settings .lrow input[type=text] { flex: 1 1 auto; padding: 8px 12px; font: 400 14px/20px var(--annot-font); border-color: #d6d3d1; }
    /* Six dots, in front: the one control that says "this can be moved"
       without saying which way. Two buttons stood here and could only ever
       swap a row with its neighbour, one press at a time, and the order they
       were pressed in is not the order anybody is thinking in. Drawn rather
       than masked from a file, because a grip is a control's affordance and
       not one of the overlay's icons. */
    .modal .settings .grip { flex: none; width: 22px; height: 32px; padding: 0; border: 0; border-radius: 6px; background: transparent;
      cursor: grab; touch-action: none;
      background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='%23a8a29e'%3E%3Ccircle cx='9' cy='6' r='1.6'/%3E%3Ccircle cx='15' cy='6' r='1.6'/%3E%3Ccircle cx='9' cy='12' r='1.6'/%3E%3Ccircle cx='15' cy='12' r='1.6'/%3E%3Ccircle cx='9' cy='18' r='1.6'/%3E%3Ccircle cx='15' cy='18' r='1.6'/%3E%3C/svg%3E");
      background-repeat: no-repeat; background-position: center; background-size: 20px 20px; }
    .modal .settings .grip:hover, .modal .settings .grip:focus-visible { background-color: #f0efed; }
    /* A row being carried, and the gap it is being carried over. */
    .modal .settings .lrow.lifting { position: relative; z-index: 1; box-shadow: 0 6px 18px rgba(41,37,36,.18); border-radius: 10px; }
    .modal .settings .lrow.lifting .grip { cursor: grabbing; }
    .modal .settings .ic { flex: none; width: 32px; height: 32px; padding: 0; border: 1px solid #d6d3d1; border-radius: 8px; background: #fff; color: #292524; font: 400 14px/1 var(--annot-font); display: grid; place-items: center; }
    .modal .settings .ic:hover:not(:disabled) { background: #f0efed; }
    .modal .settings .ic:disabled { opacity: .35; cursor: default; }
    .modal .settings .ic.del { color: #dc2626; }
    .modal .settings .who { display: flex; align-items: center; gap: 24px; padding-bottom: 20px; }
    .modal .settings .face { position: relative; flex: none; width: 80px; height: 80px; display: block; }
    .modal .settings .av.big { width: 80px; height: 80px; }
    /* The camera sits on the picture it changes, because that is the thing
       being pressed — a button beside it was a second place to look. */
    .modal .settings .shoot { position: absolute; right: 2px; bottom: -2px; width: 28px; height: 28px; padding: 0; border: 2px solid #fff; border-radius: 50%; background: #292524; display: grid; place-items: center; cursor: pointer; }
    .modal .settings .shoot .glyph { width: 16px; height: 16px; background: #fff;
      -webkit-mask: var(--glyph) center / contain no-repeat; mask: var(--glyph) center / contain no-repeat; }
    .modal .settings .nm { flex: 1 1 auto; min-width: 0; }
    .modal .settings .nm label { margin: 0 0 4px; font: 500 14px/20px var(--annot-font); color: #777169; }
    /* The name is what it says it is, and still a field: a box drawn round it
       at rest would make a form out of a heading. */
    .modal .settings .nm input[type=text] { border: 1px solid transparent; border-radius: 8px; padding: 2px 6px; margin-left: -6px; font: 500 26px/34px var(--annot-font); letter-spacing: -.02em; }
    .modal .settings .nm input[type=text]:hover { border-color: #e7e5e4; }
    /* One row, always: a tab that has wrapped onto a second line is under the
       hairline that is supposed to be under all of them. On a window too
       narrow even for that, the row scrolls rather than folding. */
    /* A choice between things you can see, shown as those things. A list of
       words in a box is the one control that cannot show any of it.

       Nothing here moves under the pointer or under the press: the only thing
       that changes is the border, and the one with the dark border is the one
       that is on. A hover fill and a press that gives were two more states on
       a screen whose whole job is to say which of four is picked. */
    .modal .choices { display: flex; gap: 8px; margin: 0 0 4px; }
    .modal .choice { flex: 1 1 0; min-width: 0; display: flex; flex-direction: column; align-items: center; gap: 7px;
      padding: 11px 6px 9px; border: 1px solid #e7e5e4; border-radius: 10px; background: #fff; cursor: pointer;
      transition: border-color var(--annot-fast) var(--annot-ease); }
    .modal .choice:hover { background: #fff; }
    .modal .choice:active { transform: none; }
    .modal .choice[aria-checked="true"] { border-color: #292524; }
    .modal .choice .art { display: block; height: 24px; }
    /* One of these is not a choice between four things but a choice about how
       much of something, which no 24px thumbnail can say: a page inside a
       page inside an element, three times over, at the size of an icon. */
    .modal .choices.big { gap: 10px; }
    .modal .choices.big .choice { padding: 14px 10px 10px; gap: 10px; }
    .modal .choices.big .art { height: 52px; }
    .modal .choices.big .art svg { width: 100%; height: 52px; }
    .modal .choice .art svg { display: block; }
    /* An icon on a choice is masked, like every other icon in the overlay, so
       the same file can be tinted where the tint is what tells two apart. */
    .modal .choice .cart { display: block; width: 24px; height: 24px; background: #292524;
      -webkit-mask: var(--glyph) center / contain no-repeat; mask: var(--glyph) center / contain no-repeat; }
    .modal .choice .nm { font: 500 12px/16px var(--annot-font); color: #4e4e4e; text-align: center;
      overflow: hidden; text-overflow: ellipsis; white-space: nowrap; max-width: 100%; }
    .modal .choice[aria-checked="true"] .nm { color: #292524; }
    /* The label above a group is not a <label>: a radiogroup is named by one,
       not pointed at by it. */
    .modal .settings .lab { display: block; font: 600 14px/20px var(--annot-font); color: #292524; margin: 20px 0 8px; }
    .modal .settings .pane > .lab:first-child { margin-top: 0; }
    /* And the fields keep to the same rule as a choice: a border that darkens,
       nothing that fills or gives. It said that before and could not do it —
       the resting border was already the darkest ink there is, so hover had
       nowhere to go and set the background to the white it already was, and
       the only state anyone could see was the focus ring, which stood one
       pixel outside a border of the same colour and read as two borders. The
       rest state is the quiet edge now, so darkening is a change you can
       actually see: #d6d3d1 at rest, #a8a29e under the pointer, the ink when
       it has the caret. */
    /* What to do, before the box that asks for the result of doing it. */
    .modal .steps { margin: 0 0 16px; padding-left: 22px; font: 400 14px/21px var(--annot-font); color: #4e4e4e; }
    .modal .steps li { margin-top: 8px; }
    .modal .steps li:first-child { margin-top: 0; }
    .modal .btn-t.wide { display: block; width: 100%; margin: 0 0 20px; text-align: center; text-decoration: none; }
    /* The row that was pressed, while the step it opens is being fetched. */
    .modal .dest.busy { background: #f5f5f5; }
    .modal .dest:disabled { cursor: default; }
    .modal .dest:disabled:not(.busy) { opacity: .5; }
    .modal select:hover, .modal input[type=text]:hover, .modal input[type=password]:hover { border-color: #a8a29e; }
    .modal select:focus-visible, .modal input[type=text]:focus-visible, .modal input[type=password]:focus-visible,
    .modal textarea:focus-visible {
      border-color: #292524;
      /* The overlay's one focus language is an ink outline and a soft halo
         around it, which is right on a pill and wrong on a bordered field:
         over a border of its own it is three rings deep. The border carries
         the focus here instead, which is the same thing a choice does. */
      outline: 0;
      box-shadow: none;
    }
    .modal .settings .tabs { position: relative; display: flex; align-items: center; gap: 12px; padding: 6px 0 14px; border-bottom: 1px solid #e7e5e4;
      overflow-x: auto; scrollbar-width: none; }
    .modal .settings .tabs::-webkit-scrollbar { display: none; }
    /* Six tabs overflow a 640px card by thirteen pixels, and on a Mac the
       scrollbar that would have said so is not drawn — so "Remove Data" was
       cut mid-word with nothing to suggest it could be reached. A translation
       can overflow by much more, so the fade is on whenever it scrolls
       rather than tuned to one language's widths. */
    .modal .settings .tabrow { position: relative; }
    .modal .settings .tabrow.more::after { content: ""; position: absolute; right: 0; top: 0; bottom: 1px;
      width: 40px; pointer-events: none; background: linear-gradient(to right, rgba(255,255,255,0), #fff 72%); }
    .modal .settings .tab { position: relative; flex: none; white-space: nowrap; border: 0; background: transparent; padding: 0 6px; font: 500 14px/20px var(--annot-font); color: #777169; cursor: pointer;
      transition: color var(--annot-fast) var(--annot-ease); }
    .modal .settings .tab:hover { color: #292524; }
    .modal .settings .tab.end { margin-left: auto; }
    .modal .settings .tab[aria-selected="true"] { color: #292524; }
    /* One mark that travels between the tabs rather than six that blink on
       and off. It is laid out in the row's own coordinates, so the arrows and
       the pointer move it the same way. */
    .modal .settings .tabs .ink { position: absolute; bottom: 0; height: 3px; background: #292524; border-radius: 2px;
      transition: transform var(--annot-slow) var(--annot-ease), width var(--annot-slow) var(--annot-ease); }
    .modal .settings .tabs .ink[hidden] { display: none; }
    .modal .settings .pane { border-top: 0; margin-top: 16px; padding-top: 0; }
    .modal .settings .about { margin-top: 20px; }
    .modal .settings .err:empty { margin: 0; }
    .switchrow { display: flex; align-items: flex-start; gap: 16px; margin: 14px 0 0; position: relative; }
    .switchrow:first-of-type { margin-top: 0; }
    .switchrow.off { opacity: .45; }
    .switchrow .grow { flex: 1 1 auto; font: 400 14px/20px var(--annot-font); color: #4e4e4e; min-width: 0; }
    .switchrow .grow b { display: block; font: 600 15px/22px var(--annot-font); color: #292524; }
    .switchrow .fine { margin: 4px 0 0; display: block; }
    .switchrow.boxed { align-items: center; gap: 17px; margin-top: 10px; padding: 15px 14px; border: 1px solid #e7e5e4; border-radius: 10px; }
    .switchrow.boxed .grow b { margin-bottom: 6px; }
    .switchrow.boxed .fine { margin: 0; color: #4e4e4e; }
    .switchrow.boxed .sw2 { margin-top: 0; }
    .switchrow .ico { flex: none; width: 26px; height: 26px; background: #292524;
      -webkit-mask: var(--glyph) center / contain no-repeat; mask: var(--glyph) center / contain no-repeat; }
    .sw2:disabled { cursor: default; }
    /* The switch, from the file's own frames: a 74×44 track carrying a 46×36
       knob inset 4, which is 50×30 and 31×24 here — the proportions are the
       design's, the size is the row's. The knob is a stadium rather than a
       disc, which is the thing that makes it this switch and not any other,
       and it is white on both sides: off was a white track with an ink border
       and an ink knob, which is a different control wearing the same name. */
    .sw2 { flex: none; width: 50px; height: 30px; margin-top: 2px; border-radius: 999px; border: 0; background: #d4d4d4; padding: 3px; display: flex; align-items: center; transition: background var(--annot-slow) var(--annot-ease); }
    .sw2 .knob { width: 31px; height: 24px; border-radius: 999px; background: #fff; border: 1px solid #cccccc; transition: transform var(--annot-slow) var(--annot-ease), border-color var(--annot-slow) var(--annot-ease); }
    .sw2[aria-checked="true"] { background: #292524; }
    /* A knob the colour of the track it has slid onto is no knob at all: on
       read as a plain black pill with nothing in it. */
    .sw2[aria-checked="true"] .knob { border-color: #292524; transform: translateX(13px); }
    .modal .av.big { width: 64px; height: 64px; border-radius: 50%; overflow: hidden; }
    .modal .av img, .bar .av img, .card .av img { display: block; width: 100%; height: 100%; object-fit: cover; }
    .modal .chip.set { display: inline-flex; align-items: center; gap: 6px; }
    .modal .chip.set button { border: 0; background: transparent; padding: 0; color: #777169; font: 600 12px/16px var(--annot-font); cursor: pointer; }
    /* One row each, its own mark on the left and the one thing you can do
       with it on the right. They were three tiles across a grid, half of them
       greyed out and unpressable; a row a reviewer cannot press is a row that
       should not be in the list, and every one of these can be pressed now. */
    .modal .dests { display: flex; flex-direction: column; margin: 16px 0 0; }
    .modal .dest { display: flex; align-items: center; gap: 14px; width: 100%; padding: 14px 4px; border: 0;
      border-top: 1px solid #e7e5e4; background: transparent; text-align: left; font: inherit; color: #292524; }
    .modal .dest:first-of-type { border-top: 0; }
    .modal .dest .mark { width: 26px; height: 26px; flex: none; display: block; }
    .modal .dest .mark img { display: block; width: 100%; height: 100%; }
    .modal .dest .nm { flex: 1 1 auto; min-width: 0; font: 500 17px/24px var(--annot-font); letter-spacing: -.01em; }
    /* Where notes go, under the name of the thing they go to — rather than at
       the end of a list of five, where it belongs to none of them. */
    .modal .dest .nm .fine { display: block; margin: 2px 0 0; font: 400 13px/18px var(--annot-font); }
    .modal .dest[aria-current="true"] .nm { font-weight: 600; }
    /* Not a button of its own: the row is the button, and a button inside a
       button is a second thing to press for one action. */
    .modal .dest .go { flex: none; border-radius: 9999px; border: 1px solid #d6d3d1; padding: 8px 20px;
      font: 500 14px/20px var(--annot-font); color: #292524;
      transition: background var(--annot-fast) var(--annot-ease), border-color var(--annot-fast) var(--annot-ease); }
    .modal .dest:hover .go { background: #292524; border-color: #292524; color: #fff; }
    .modal .list { margin-top: 12px; border: 1px solid #f5f5f5; border-radius: 16px; max-height: 210px; overflow: auto; }
    .modal .opt { display: block; width: 100%; padding: 11px 16px; border: 0; background: #fff; text-align: left; font: 400 15px/22px var(--annot-font); color: #292524; }
    .modal .opt:hover { background: #f5f5f5; }
    .modal .opt[aria-pressed="true"] { background: #292524; color: #fff; }
    .modal .outcome { margin-top: 16px; padding: 16px; border-radius: 16px; background: #f0efed; font: 400 15px/22px var(--annot-font); }
    .modal .link { background: transparent; border: 0; color: #4e4e4e; font: 400 14px/20px var(--annot-font); text-decoration: underline; padding: 8px 0; cursor: pointer; display: block; }
    /* What the keys are: the key, then what it does, down two columns. */
    .modal .keys { display: grid; grid-template-columns: auto 1fr; gap: 10px 14px; align-items: center; margin: 18px 0 0; }
    .modal .keys kbd { justify-self: start; min-width: 30px; padding: 5px 9px; border: 1px solid #d6d3d1; border-bottom-width: 2px;
      border-radius: 7px; background: #fafafa; font: 600 13px/16px var(--annot-font); color: #292524; text-align: center; }
    .modal .keys span { font: 400 14px/20px var(--annot-font); color: #4e4e4e; }
    .modal .hide { display: none; }
    .tidy { display: flex; align-items: center; gap: 10px; margin-top: 8px; }
    .tidy .fine { margin: 0; }

    /* Dictation is the machine's own, so there is nothing to paint while it
       runs — only the line under the field saying how to start it. */
    .field { position: relative; }
    .field textarea { padding-right: 40px; position: relative; z-index: 1; }
    .field .mic { position: absolute; right: 8px; bottom: 8px; z-index: 2; width: 28px; height: 28px; padding: 0; border: 1px solid #292524; border-radius: 50%; background: #fff; color: #292524; display: grid; place-items: center; }
    .mic .glyph, .mic svg { width: 15px; height: 15px; display: block; }
    /* Recording. The ring is the one thing on the card that moves, and it is
       off entirely under prefers-reduced-motion like everything else. */
    .mic.on { background: #292524; border-color: #292524; }
    .mic.on::after { content: ""; position: absolute; inset: -5px; border-radius: 50%; border: 2px solid #292524; animation: annot-pulse 1.2s var(--annot-ease) infinite; }
    @keyframes annot-pulse { from { opacity: .7; transform: scale(.86) } to { opacity: 0; transform: scale(1.3) } }
    .mic.busy { opacity: .55; cursor: progress; }
    .microw .live { color: #292524; font-weight: 600; }
    .microw { display: flex; gap: 10px; align-items: baseline; }
    .microw .fine { margin: 6px 0 0; }
    .microw .fine:empty { display: none; }
    .offer { animation: annot-pop var(--annot-slow) var(--annot-ease) both; margin-top: 10px; padding: 12px 14px; background: #f0efed; border-radius: 12px; }
    .offer .was { margin: 0; font: 400 14px/20px var(--annot-font); color: #292524; white-space: pre-wrap; }
    /* Masked like the bar's icons; without the mask this is a filled square,
       which is what the panel's gear was until now. */
    .ph .x .glyph { display: block; width: 18px; height: 18px; margin: 0 auto; background: #292524;
      -webkit-mask: var(--glyph) center / contain no-repeat; mask: var(--glyph) center / contain no-repeat; }
    .modal .fine { margin: 12px 0 0; font: 400 13px/18px var(--annot-font); color: #777169; text-align: center; }
    /* The first run is one column down the middle: what it asks, the picture
       it is asking about, then the name. It was a heading over a grey strip
       with the avatar on the left, its own caption beside it and an Upload
       button next to that — three places to look for one thing, and the
       camera on the picture is what Settings already uses for exactly this. */
    .modal .box.first { text-align: center; display: flex; flex-direction: column; align-items: center; }
    .modal .box.first h2 { font-size: 21px; line-height: 28px; }
    .modal .box.first .lede { margin-bottom: 22px; }
    .modal .box.first .face { position: relative; flex: none; width: 80px; height: 80px; display: block; }
    .modal .box.first .av.big { width: 80px; height: 80px; }
    .modal .box.first .shoot { position: absolute; right: 2px; bottom: -2px; width: 28px; height: 28px; padding: 0;
      border: 2px solid #fff; border-radius: 50%; background: #292524; display: grid; place-items: center; cursor: pointer; }
    .modal .box.first .shoot .glyph { width: 16px; height: 16px; background: #fff;
      -webkit-mask: var(--glyph) center / contain no-repeat; mask: var(--glyph) center / contain no-repeat; }
    /* A display of block on .modal .link beats the browser's own hidden, the
       way display grid does on a marker — so Remove stood under an avatar
       nobody had uploaded. */
    .modal .box.first .link { margin-top: 10px; font: 500 13px/18px var(--annot-font); color: #777169; }
    .modal .box.first .link[hidden] { display: none; }
    .modal .box.first label { margin-top: 22px; text-align: center; }
    .modal .box.first input[type=text] { text-align: center; }
    .modal .box.first .err:empty { margin: 0; }
    .modal .preview .fine { color: #4e4e4e; }
    .modal .preview { display: flex; align-items: center; gap: 12px; margin: 0 0 20px; padding: 12px 16px; background: #f5f5f5; border-radius: 16px; font: 400 14px/20px var(--annot-font); color: #4e4e4e; }
    /* Whose this is, once, at the end — the last line of the settings rather
       than a section of its own. */
    /* The offer on the left, who made it on the right: one is something to
       act on and the other is a signature, and centring them together read as
       one sentence about neither. */
    .modal .about { margin: 22px 0 0; display: flex; align-items: baseline; justify-content: space-between; gap: 16px; flex-wrap: wrap; color: #777169; }
    .modal .about .by { margin-left: auto; }
    .modal .about a { color: #292524; }
    .modal .preview .av { width: 44px; height: 44px; flex: none; display: block; border-radius: 14px; overflow: hidden; }
    /* A toast is something to read, never something to press — and a sticky
       one sits over the page for as long as the reviewer is pointing at
       something, which is exactly when they need to click through it. */
    .toast { pointer-events: none; animation: annot-toast-in var(--annot-slow) var(--annot-ease) both; position: fixed; bottom: 80px; left: 50%; transform: translateX(-50%); z-index: 2147483004; background: #fff; color: #292524; padding: 12px 16px; border-radius: 24px; font: 400 14px/20px var(--annot-font); box-shadow: 0 12px 32px rgba(41,37,36,.2); display: flex; gap: 10px; align-items: center;
      max-width: min(420px, calc(100vw - 32px)); box-sizing: border-box; }
    .toast.out { animation: annot-fade var(--annot-slow) var(--annot-ease) reverse both; }
    .toast i { width: 10px; height: 10px; border-radius: 50%; background: #292524; }
    /* Motion is part of the design, and it is the first thing to go when the
       reviewer has asked for less of it. One rule rather than the nine that
       each named the few things nearest to them and let the next one added
       slip through. The mic's pulse is removed rather than stilled: a ring
       that is there and not moving reads as a state, not as a recording. */
    @media (prefers-reduced-motion: reduce) {
      *, *::before, *::after { animation: none !important; transition: none !important; }
      .mic.on::after { display: none; }
      /* A press that scales is motion whether or not it is animated: without
         a transition it is a jump, which is the thing being asked for less
         of. The hover and the colour stay — those are states, not movement. */
      button:not(:disabled):active, .marker:hover, .marker:active { transform: none !important; }
    }

  `;

  root.AnnotStyles = css;
})(globalThis);
