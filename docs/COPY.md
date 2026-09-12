# Annot copy

Every user-visible string, read out of the source by `npm run copy`.
264 strings, 11 files. Generated — do not edit.


## anchor.js

- `(top level)` (14) — use strict
- `findByText` (181) — Found by its wording. The selector this was written with does not match any more, so this may be a different element that says the same thing.
- `findByText` (183) — Approximate. The element this was written on is not on this screen any more, so the marker sits where it was written.

## avatar.js

- `pickColors` (78) — the readable one against that background
- `avatarSvg` (202) — <rect width="${canvas.width}" height="${canvas.height}" fill="${escapeText(colors.background)}"/>
- `avatarSvg` (206) — <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${canvas.width} ${canvas.height}" ${base}

## background.js

- `(top level)` (20) — Invite your team
- `(top level)` (57) — Connect a destination first (${WHERE}).
- `SIGN_IN_AGAIN` (58) — Your ${name} sign-in expired. Connect again in ${WHERE}.
- `REJECTED` (59) — ${name} rejected your credential. Connect again in ${WHERE}.
- `REJECTED` (61) — Try again
- `forgetDestination` (124) — the first run is done
- `setReviewer` (132) — Type your name first.
- `setReviewer` (135) — by the time the name is typed, // and returning

## content.js

- `send` (81) — Annot was reloaded. Refresh this page to carry on.
- `m` (103) — just now
- `sentence` (130) — Copy edit
- `providerName` (160) — your provider
- `providerName` (180) — place of interest sign
- `providerName` (181) — Right Command
- `providerName` (189) — ⌘ Right Command twice
- `providerName` (190) — Press Right Command twice, then speak. Text lands here.
- `providerName` (194) — ⌘ ⌘ Both Command keys
- `providerName` (195) — Press both Command keys, then speak. Text lands here.
- `providerName` (204) — Some other keys — I'll type them
- `dictationSwitch` (223) — System Settings → Keyboard → Dictation
- `dictationSwitch` (224) — your keyboard settings
- `shortcutId` (241) — s own, or the reviewer
- `keys` (248) — Start your system's dictation, then speak. Text lands here.
- `keys` (255) — Press ${keys}, then speak. Text lands here.
- `openDictation` (297) — your Mac
- `openDictation` (297) — your system
- `openDictation` (298) — Picking here does not change ${whose} — it only tells Annot what to remind you of. The real switch is ${dictationSwitch()}, which is also where dictation is turned on in the first place.
- `openDictation` (310) — <option value="${id}"${shortcutId() === id ? " selected" : ""}>${esc(SHORTCUTS[id].name)}</option>
- `redraw` (413) — your tool
- `avatarFor` (441) — <img src="${esc(safeShot(uploaded))}" alt="${esc(name || "Reviewer")}" width="100" height="100">
- `load` (470) — This browser would not read the annotations for this site: ${err.message}
- `commit` (518) — This browser would not save the annotation: ${err.message}
- `saveVersion` (574) — Chrome would not save the version: ${err.message}
- `build` (603) — s icons swapped ends, the panel
- `build` (605) — s own text is English wherever the page
- `build` (606) — s locale, never the page
- `panelWidth` (658) — s edge, or the panel
- `panelWidth` (675) — Clear list
- `placeBar` (732) — and Pixel 8
- `placeBar` (733) — iPhone 16 Pro Max
- `placeBar` (733) — the widest phone
- `placeBar` (734) — Pixel 9 Pro XL
- `placeBar` (735) — the narrowest screen there is
- `placeBar` (736) — a tablet in a pocket
- `placeBar` (737) — iPad mini
- `placeBar` (738) — iPad Air
- `placeBar` (738) — portrait tablet
- `placeBar` (739) — iPad Pro 13"
- `placeBar` (739) — where a desktop layout starts
- `openWall` (937) — Turn every device on its side
- `openWall` (938) — Scrolling one frame scrolls the rest
- `icon` (1283) — tail left
- `icon` (1286) — lab off
- `icon` (1288) — lab on
- `icon` (1296) — tail right
- `paintBar` (1344) — ${n} annotation${n === 1 ? "" : "s"} — open the list
- `leave` (1539) — already set up
- `paint` (1582) — <img src="${esc(picture)}" alt="">
- `paint` (1583) — Your avatar
- `paint` (1601) — Chrome did not say why.
- `cropToCircle` (1642) — That file could not be read. Pick a JPEG or a PNG.
- `cropToCircle` (1645) — That file is not an image.
- `savePrefs` (1671) — That setting did not save${r?.error ?
- `savePrefs` (1671) — : ", and Chrome did not say why"}. Try it again.
- `switchRow` (1685) — fine left
- `openHistory` (1754) — }, most recently worked on first.` :
- `openSettings` (1798) — box wide
- `openSettings` (1805) — av big
- `openSettings` (1809) — fine left
- `openSettings` (1820) — Use my own API key
- `openSettings` (1820) — One key, three things: Tidy under a note, Summarize for changelog in the panel, and the mic that turns speech into text. Nothing is sent until you press one of them.
- `openSettings` (1823) — <option value="${esc(p.id)}"${w.provider === p.id ? " selected" : ""}>${esc(p.name)}</option>
- `openSettings` (1827) — ${esc(providerName())} takes no audio, so the mic falls back to your system's own dictation — pick another provider to record into a note.
- `openSettings` (1827) — A recording goes the same way, once, and is kept by nobody here.
- `openSettings` (1834) — <option value="${id}"${shortcutId() === id ? " selected" : ""}>${esc(SHORTCUTS[id].name)}</option>
- `openSettings` (1839) — your Mac
- `openSettings` (1839) — your system
- `openSettings` (1849) — Send to ${dest.name} automatically
- `openSettings` (1849) — When you make a report, anything not sent yet goes too.
- `openSettings` (1854) — fine left
- `openSettings` (1864) — <option value="${c.id}"${rp.crop === c.id ? " selected" : ""}>${esc(c.name)}</option>
- `openSettings` (1867) — }>A4</option><option value=
- `openSettings` (1868) — Include screenshots
- `openSettings` (1869) — Include the reporter's name
- `openSettings` (1875) — fine about
- `openSettings` (1875) — } — made by Risat Rajin. <a href=
- `openSettings` (1896) — , and Chrome did not say why
- `openSettings` (1976) — , and Chrome did not say why
- `paintLabels` (2028) — chip set
- `openConnect` (2074) — >✕</button><div id=
- `paintPlace` (2181) — outcome hide
- `paintPlace` (2190) — fine warn
- `paintList` (2208) — There is nothing to send to yet.
- `paintList` (2209) — <a href="${esc(help.url)}" target="_blank" rel="noreferrer">${esc(help.linkLabel || "Open it")} ↗</a>
- `openLightbox` (2764) — The picture before this one
- `openLightbox` (2765) — The next picture
- `open` (2939) — opt line
- `icon` (3070) — Move this annotation
- `icon` (3070) — Drag to move${element ? ` · on ${esc(element)}` :
- `icon` (3081) — >Annot cannot see inside an embedded page: this annotation is about the frame itself.${safeUrl(embedded) ? ` <a href=
- `icon` (3081) — >Open it in its own tab</a>.` :
- `icon` (3086) — Something written before
- `icon` (3086) — Something written before
- `splitNote` (3100) — Spacing is off
- `splitNote` (3100) — Copy is unclear
- `shrinkPasted` (3128) — That picture could not be read. Copy it again, or paste a JPEG or a PNG.
- `shrinkPasted` (3131) — That is not a picture.
- `paint` (3173) — Picture added to this annotation.
- `paint` (3176) — fine warn
- `paint` (3183) — Point at it
- `pointHere` (3220) — Annotation #${numberOf(now || it)} now points at ${element}.
- `openComposer` (3226) — marker active
- `openComposer` (3234) — card compose
- `leave` (3274) — Discard this annotation?
- `leave` (3276) — Keep writing
- `submit` (3283) — this is the note
- `submit` (3291) — Say what should change, and this is an annotation.
- `submit` (3298) — add this note or cancel it first
- `submit` (3350) — Added, but Chrome would not give a picture of this tab. Open the annotation and press Retake screenshot.
- `submit` (3353) — Added. Send when the list is done.
- `submit` (3353) — Added. Make the report when the list is done.
- `wireTidy` (3392) — fine warn
- `say` (3450) — fine keys
- `say` (3455) — link inline
- `say` (3455) — Not these keys?
- `say` (3470) — mic tool
- `paintMic` (3479) — Stop and write it down
- `paintMic` (3481) — Writing down what you said
- `paintMic` (3484) — How to dictate
- `trouble` (3509) — fine warn
- `record` (3544) — fine live
- `record` (3545) — Listening… press the mic again to stop.
- `record` (3550) — Another annotation is already recording. Finish that one first.
- `record` (3553) — Annot opened a tab to ask for the microphone. Allow it there, then press the mic again — it is asked once, and never again on any site.
- `record` (3557) — Annot does not have the microphone. Open brave://extensions or chrome://extensions → Annot → Details → Site settings → Microphone, set it to Allow, then press the mic again.
- `record` (3559) — Could not open the microphone${r?.name ?
- `transcribeIt` (3567) — fine live
- `transcribeIt` (3568) — Writing down what you said…
- `transcribeIt` (3579) — Written down as far as the annotation has room for.
- `transcribeIt` (3582) — Nothing was recorded. Press the mic and speak again.
- `transcribeIt` (3583) — That recording is no longer there. Press the mic and speak again.
- `transcribeIt` (3584) — ${providerName()} could not write that down. Say it again, or type it.
- `mine` (3666) — With context
- `mine` (3676) — Just the element
- `mine` (3677) — With some page around it
- `mine` (3678) — The whole screen
- `undoRemove` (3829) — Put back.
- `shot` (3875) — Remove this annotation
- `shot` (3876) — Edit this annotation
- `shot` (3877) — Copy reference
- `shot` (3879) — Retake again
- `drawPreview` (3991) — ${list.length} in this browser
- `showBubble` (4317) — marks // it done, and
- `paintTour` (4383) — Got it
- `paintTour` (4384) — : `<button type=
- `renderFrameMarks` (4582) — ${it.title} — approximate: this element is not on ${label} any more
- `renderFrames` (4612) — noopener noreferrer
- `renderFrames` (4618) — Annot cannot see inside an embedded page. Click to annotate the frame itself.
- `markTitle` (4667) — ${it.title} — found by its wording, not by the selector it was written with
- `markTitle` (4668) — ${it.title} — approximate: this element is not on the screen any more
- `renderMarkers` (4711) — ${sp.notes.length} annotations here: ${sp.notes.map((n) =>
- `openPileHere` (4729) — card pile
- `filters` (4758) — Not sent
- `asked` (4790) — As written
- `asked` (4792) — As written
- `asked` (4793) — By priority
- `asked` (4794) — By screen
- `asked` (4795) — By version
- `versionsHere` (4812) — as written
- `groupOf` (4816) — No priority
- `groupOf` (4820) — No version
- `ordered` (4840) — nice to have
- `bulkLabel` (4881) — s label tile: its first label
- `first` (4888) — <img src="${esc(iconUrl(icon))}" alt="">
- `first` (4891) — Label annotation ${n}
- `first` (4893) — Annotation ${n} is labelled ${it.labels[0]} — change it
- `first` (4894) — Annotation ${n} is labelled ${it.labels.join(", ")} — change them
- `panelRow` (5027) — pill where
- `panelRow` (5028) — pill where
- `panelRow` (5041) — Select annotation ${n}
- `renderPanel` (5121) — }" title="${allShown ? "Untick them all" : "Tick them all"}">${allShown ? "✓" : "–"}</button>
- `renderPanel` (5125) — Show the markers on the page
- `renderPanel` (5125) — Hide the markers on the page
- `renderPanel` (5125) — Show the markers
- `renderPanel` (5125) — Hide the markers
- `renderPanel` (5154) — under that filter
- `renderPanel` (5154) — : "Nothing matches that filter. Pick another one, or All." }</span></div>
- `renderPanel` (5165) — ${esc(sentence((dest.words.item || "note") + "s"))} with screenshots, under “Prototype review: ${esc(SITE)}” in your chosen ${esc(dest.words.container || "project")}.
- `renderPanel` (5166) — Annotations stay in this browser until you make a report.
- `renderPanel` (5235) — Markers hidden. The notes are still here.
- `renderPanel` (5235) — Markers back.
- `makeReport` (5310) — Report opened, and ${pending} note${pending === 1 ? "" : "s"} sent to ${dest.name}.
- `summarize` (5318) — Writing the summary…
- `summarize` (5325) — Summary copied to your clipboard.
- `summarize` (5327) — <span>Summary ready:</span> ${esc(r.text)}
- `sendBatch` (5430) — , ); hintOnce("firstSend", { title: "Everything landed here", html:
- `reportNote` (5461) — }${it.version ? ` · written against ${esc(it.version)}` :
- `reportNote` (5468) — <img src="${esc(safeShot(it.screenshot))}" alt="">
- `reportHtml` (5521) — }`} · ${stamp()}${prefs.reports.reporter ? ` · exported by ${esc(me?.name ||
- `reportHtml` (5522) — ><button id=
- `reportHtml` (5522) — >Save as PDF</button><button id=

## destinations/asana.js

- `oauthConnect` (53) — This build has no Asana app configured. Use a personal access token instead.
- `oauthConnect` (57) — ${config.oauthAuthorizeUrl}?${new URLSearchParams({ client_id: config.oauthClientId, redirect_uri, response_type: "code", state, code_challenge: challenge, code_challenge_method: "S256", })}
- `cancelled` (66) — Asana sign-in was closed before it finished.
- `cancelled` (85) — Asana said: ${detail}
- `cancelled` (87) — That sign-in did not come back the way it went out. Try again.
- `tagGid` (131) — This Asana account has no projects yet. Make one in Asana, then come back and press Refresh.
- `tagGid` (132) — Open Asana
- `tagGid` (135) — Copy a note for your admin
- `tagGid` (141) — Connect with Asana
- `tagGid` (144) — Connect with token
- `tagGid` (145) — Use a personal access token instead
- `tagGid` (146) — Asana personal access token
- `tagGid` (148) — Asana → your avatar → Settings → Apps → Developer apps → Create new token. Paste it once. It stays in your own browser.
- `tagGid` (150) — Connect with Asana
- `tagGid` (152) — OAuth is not configured yet — use a token.
- `tagGid` (222) — Prototype review: ${host}
- `tagGid` (236) — Live prototype: ${origin}\nOpened by ${reporter} via Annot.\n\nEvery note from the team lands here as a subtask with a screenshot.

## offscreen.js

- `stopRecording` (165) — The recorder does not know how to handle "${msg.type}". This is a bug — reloading the extension is the fix.

## permission.html

- `(top level)` (8) — Annot Inter
- `(top level)` (8) — Segoe UI

## permission.js

- `(top level)` (4) — s own origin rather than the prototype
- `(top level)` (12) — Chrome refused. Open chrome://extensions → Annot → Details → Site settings → Microphone and set it to Allow.
- `(top level)` (16) — No microphone found. Connect one, then press the button again.
- `(top level)` (17) — No microphone found. Connect one, then press the button again.
- `(top level)` (18) — Something else is using the microphone. Close it, then press the button again.
- `(top level)` (29) — Granted. You can close this tab and press the mic again.
- `(top level)` (38) — Chrome would not open the microphone${err?.name ?
- `(top level)` (38) — : ""}. Check that a microphone is plugged in and that this browser is allowed to use it, then press the button again.

## report.js

- `(top level)` (5) — <main style="max-width:820px;margin:0 auto;padding:64px 24px"> <h1 style="font:900 34px/40px var(--annot-font);letter-spacing:-.03em;margin:0 0 8px">No report waiting</h1> <p style="font:400 16px/24px
- `(top level)` (13) — :root{--annot-font:"Annot Inter",Inter,system-ui,-apple-system,"Segoe UI",Roboto,sans-serif} body{margin:0;background:#e8ebe6;color:#0e0f0c;font:16px/24px var(--annot-font)}
- `(top level)` (19) — Annot — no report waiting
- `(top level)` (39) — ${doc.title .replace(/[^a-z0-9]+/gi, "-") .replace(/^-|-$/g, "") .toLowerCase()}-${new Date().toISOString().slice(0, 10)}.html

## styles.js

- `(top level)` (9) — npm run unused-css
- `(top level)` (12) — use strict

## writing.js

- `(top level)` (15) — Rewrite this design review note so it is clear and specific. Keep the reviewer's meaning, their language and their tone.
- `(top level)` (16) — Do not invent detail, do not add pleasantries, do not make it longer than it needs to be. Reply with the rewritten note and nothing else.
- `(top level)` (18) — Write one paragraph summarising these design review notes for a changelog.
- `(top level)` (19) — Plain and specific, no marketing, no bullet points, in the language the notes are written in. Reply with the paragraph and nothing else.
- `(top level)` (25) — Transcribe this recording of a design review note. Reply with the words spoken and nothing else —
- `(top level)` (26) — no preamble, no description of the audio, no quotation marks. Keep the speaker's own language.
- `openAiLike` (104) — Google Gemini
- `runProvider` (167) — Pick a provider first.
- `runProvider` (168) — Add your API key first.
- `runProvider` (175) — Could not reach ${spec.name}. Check your connection.
- `runProvider` (180) — ${spec.name} did not accept that key.
- `runProvider` (184) — ${spec.name} sent nothing back.
- `runProvider` (194) — ) throw new Error(
- `runProvider` (196) — Pick a provider first.
- `runProvider` (197) — ${spec.name} cannot listen. Pick a provider that does in Settings → Writing help.
- `runProvider` (198) — Add your API key first.
- `runProvider` (199) — Nothing was recorded.
- `runProvider` (206) — Could not reach ${spec.name}. Check your connection.
- `runProvider` (211) — ${spec.name} did not accept that key.
- `runProvider` (215) — Nothing was heard. Press the mic and speak again.
- `runProvider` (224) — Annot asked its writing helper for something it does not do. This is a bug.
- `runProvider` (225) — Nothing to rewrite.
- `runProvider` (226) — ) throw new Error(
