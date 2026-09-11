# Annot copy

Every user-visible string, read out of the source by `npm run copy`.
286 strings, 11 files. Generated — do not edit.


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
- `clearBadge` (160) — Annot — review this page
- `toggleReview` (174) — this page cannot be reviewed. Open the prototype at its http:// or https:// address.
- `toggleReview` (198) — Chrome would not let Annot open here. ${err.message}
- `toggleReview` (215) — whatever this platform's default is
- `setAvatar` (273) — That is not an image Annot can store.
- `setAvatar` (274) — That picture is too large to sync. Try a smaller one.
- `httpError` (321) — ${adapter.name} is rate limiting this account. Wait a minute and press Send again.
- `httpError` (323) — ${adapter.name} had a server error (${status}). Nothing was lost — press Send again.
- `makeCtx` (383) — Could not reach ${adapter.name}. Check your connection and press Send again.
- `current` (423) — Annot no longer supports ${destination.kind}. Pick another one in ${WHERE}.
- `chooseDestination` (472) — That destination is not ready yet.
- `connect` (481) — Choose a destination first.
- `connect` (489) — Connect again in Settings
- `connect` (492) — ${adapter.name} did not accept that. Check the credential and try again.
- `openOffscreen` (569) — voice notes
- `toOffscreen` (620) — Could not establish connection
- `toOffscreen` (622) — The recorder stopped. Press the mic again to start a new one.
- `dataUrlToBlob` (645) — Annot ref:
- `dataUrlToBlob` (646) — BMQ ref:
- `dataUrlToBlob` (650) — BMQ ref:
- `bodyFor` (660) — Reported by: ${n.author_name}
- `sendBatch` (727) — In ${adapter.name}, but could not attach ${warnings.join(" and ")}. Press Send again to try the attachment on its own.
- `sendBatch` (775) — the button is to small
- `sendBatch` (787) — no tab
- `progress` (843) — Annot does not know how to handle "${msg.type}". This is a bug — reloading the extension is the fix.

## content.js

- `send` (87) — Annot was reloaded. Refresh this page to carry on.
- `m` (109) — just now
- `sentence` (136) — Copy edit
- `providerName` (166) — your provider
- `providerName` (186) — place of interest sign
- `providerName` (187) — Right Command
- `providerName` (195) — ⌘ Right Command twice
- `providerName` (196) — Press Right Command twice, then speak. Text lands here.
- `providerName` (200) — ⌘ ⌘ Both Command keys
- `providerName` (201) — Press both Command keys, then speak. Text lands here.
- `providerName` (210) — Some other keys — I'll type them
- `dictationSwitch` (229) — System Settings → Keyboard → Dictation
- `dictationSwitch` (230) — your keyboard settings
- `shortcutId` (247) — s own, or the reviewer
- `keys` (254) — Start your system's dictation, then speak. Text lands here.
- `keys` (261) — Press ${keys}, then speak. Text lands here.
- `openDictation` (303) — your Mac
- `openDictation` (303) — your system
- `openDictation` (304) — Picking here does not change ${whose} — it only tells Annot what to remind you of. The real switch is ${dictationSwitch()}, which is also where dictation is turned on in the first place.
- `openDictation` (316) — <option value="${id}"${shortcutId() === id ? " selected" : ""}>${esc(SHORTCUTS[id].name)}</option>
- `redraw` (419) — your tool
- `avatarFor` (447) — <img src="${esc(safeShot(uploaded))}" alt="${esc(name || "Reviewer")}" width="100" height="100">
- `load` (476) — This browser would not read the annotations for this site: ${err.message}
- `commit` (524) — This browser would not save the annotation: ${err.message}
- `saveVersion` (580) — Chrome would not save the version: ${err.message}
- `build` (609) — s icons swapped ends, the panel
- `build` (611) — s own text is English wherever the page
- `build` (612) — s locale, never the page
- `panelWidth` (664) — s edge, or the panel
- `panelWidth` (681) — Clear list
- `placeBar` (738) — and Pixel 8
- `placeBar` (739) — iPhone 16 Pro Max
- `placeBar` (739) — the widest phone
- `placeBar` (740) — Pixel 9 Pro XL
- `placeBar` (741) — the narrowest screen there is
- `placeBar` (742) — a tablet in a pocket
- `placeBar` (743) — iPad mini
- `placeBar` (744) — iPad Air
- `placeBar` (744) — portrait tablet
- `placeBar` (745) — iPad Pro 13"
- `placeBar` (745) — where a desktop layout starts
- `openWall` (943) — Turn every device on its side
- `openWall` (944) — Scrolling one frame scrolls the rest
- `icon` (1289) — tail left
- `icon` (1292) — lab off
- `icon` (1294) — lab on
- `icon` (1302) — tail right
- `paintBar` (1350) — ${n} annotation${n === 1 ? "" : "s"} — open the list
- `leave` (1545) — already set up
- `askWhoIsReviewing` (1574) — Your avatar
- `cropToCircle` (1602) — That file could not be read. Pick a JPEG or a PNG.
- `cropToCircle` (1605) — That file is not an image.
- `savePrefs` (1631) — That setting did not save${r?.error ?
- `savePrefs` (1631) — : ", and Chrome did not say why"}. Try it again.
- `switchRow` (1645) — fine left
- `openHistory` (1714) — }, most recently worked on first.` :
- `openSettings` (1758) — box wide
- `openSettings` (1765) — av big
- `openSettings` (1769) — fine left
- `openSettings` (1780) — Use my own API key
- `openSettings` (1780) — One key, three things: Tidy under a note, Summarize for changelog in the panel, and the mic that turns speech into text. Nothing is sent until you press one of them.
- `openSettings` (1783) — <option value="${esc(p.id)}"${w.provider === p.id ? " selected" : ""}>${esc(p.name)}</option>
- `openSettings` (1787) — ${esc(providerName())} takes no audio, so the mic falls back to your system's own dictation — pick another provider to record into a note.
- `openSettings` (1787) — A recording goes the same way, once, and is kept by nobody here.
- `openSettings` (1794) — <option value="${id}"${shortcutId() === id ? " selected" : ""}>${esc(SHORTCUTS[id].name)}</option>
- `openSettings` (1799) — your Mac
- `openSettings` (1799) — your system
- `openSettings` (1809) — Send to ${dest.name} automatically
- `openSettings` (1809) — When you make a report, anything not sent yet goes too.
- `openSettings` (1814) — fine left
- `openSettings` (1824) — <option value="${c.id}"${rp.crop === c.id ? " selected" : ""}>${esc(c.name)}</option>
- `openSettings` (1827) — }>A4</option><option value=
- `openSettings` (1828) — Include screenshots
- `openSettings` (1829) — Include the reporter's name
- `openSettings` (1835) — fine about
- `openSettings` (1835) — } — made by Risat Rajin. <a href=
- `openSettings` (1856) — , and Chrome did not say why
- `openSettings` (1936) — , and Chrome did not say why
- `paintLabels` (1988) — chip set
- `openConnect` (2034) — >✕</button><div id=
- `paintPlace` (2141) — outcome hide
- `paintPlace` (2150) — fine warn
- `paintList` (2168) — There is nothing to send to yet.
- `paintList` (2169) — <a href="${esc(help.url)}" target="_blank" rel="noreferrer">${esc(help.linkLabel || "Open it")} ↗</a>
- `openLightbox` (2724) — The picture before this one
- `openLightbox` (2725) — The next picture
- `open` (2899) — opt line
- `icon` (3030) — Move this annotation
- `icon` (3030) — Drag to move${element ? ` · on ${esc(element)}` :
- `icon` (3041) — >Annot cannot see inside an embedded page: this annotation is about the frame itself.${safeUrl(embedded) ? ` <a href=
- `icon` (3041) — >Open it in its own tab</a>.` :
- `icon` (3046) — Something written before
- `icon` (3046) — Something written before
- `splitNote` (3060) — Spacing is off
- `splitNote` (3060) — Copy is unclear
- `shrinkPasted` (3088) — That picture could not be read. Copy it again, or paste a JPEG or a PNG.
- `shrinkPasted` (3091) — That is not a picture.
- `paint` (3133) — Picture added to this annotation.
- `paint` (3136) — fine warn
- `paint` (3143) — Point at it
- `pointHere` (3180) — Annotation #${numberOf(now || it)} now points at ${element}.
- `openComposer` (3186) — marker active
- `openComposer` (3194) — card compose
- `leave` (3234) — Discard this annotation?
- `leave` (3236) — Keep writing
- `submit` (3243) — this is the note
- `submit` (3251) — Say what should change, and this is an annotation.
- `submit` (3258) — add this note or cancel it first
- `submit` (3310) — Added, but Chrome would not give a picture of this tab. Open the annotation and press Retake screenshot.
- `submit` (3313) — Added. Send when the list is done.
- `submit` (3313) — Added. Make the report when the list is done.
- `wireTidy` (3352) — fine warn
- `say` (3410) — fine keys
- `say` (3415) — link inline
- `say` (3415) — Not these keys?
- `say` (3430) — mic tool
- `paintMic` (3439) — Stop and write it down
- `paintMic` (3441) — Writing down what you said
- `paintMic` (3444) — How to dictate
- `trouble` (3469) — fine warn
- `record` (3504) — fine live
- `record` (3505) — Listening… press the mic again to stop.
- `record` (3510) — Another annotation is already recording. Finish that one first.
- `record` (3513) — Annot opened a tab to ask for the microphone. Allow it there, then press the mic again — it is asked once, and never again on any site.
- `record` (3517) — Annot does not have the microphone. Open brave://extensions or chrome://extensions → Annot → Details → Site settings → Microphone, set it to Allow, then press the mic again.
- `record` (3519) — Could not open the microphone${r?.name ?
- `transcribeIt` (3527) — fine live
- `transcribeIt` (3528) — Writing down what you said…
- `transcribeIt` (3539) — Written down as far as the annotation has room for.
- `transcribeIt` (3542) — Nothing was recorded. Press the mic and speak again.
- `transcribeIt` (3543) — That recording is no longer there. Press the mic and speak again.
- `transcribeIt` (3544) — ${providerName()} could not write that down. Say it again, or type it.
- `mine` (3626) — With context
- `mine` (3636) — Just the element
- `mine` (3637) — With some page around it
- `mine` (3638) — The whole screen
- `undoRemove` (3789) — Put back.
- `shot` (3835) — Remove this annotation
- `shot` (3836) — Edit this annotation
- `shot` (3837) — Copy reference
- `shot` (3839) — Retake again
- `drawPreview` (3951) — ${list.length} in this browser
- `showBubble` (4277) — marks // it done, and
- `paintTour` (4343) — Got it
- `paintTour` (4344) — : `<button type=
- `renderFrameMarks` (4542) — ${it.title} — approximate: this element is not on ${label} any more
- `renderFrames` (4572) — noopener noreferrer
- `renderFrames` (4578) — Annot cannot see inside an embedded page. Click to annotate the frame itself.
- `markTitle` (4627) — ${it.title} — found by its wording, not by the selector it was written with
- `markTitle` (4628) — ${it.title} — approximate: this element is not on the screen any more
- `renderMarkers` (4671) — ${sp.notes.length} annotations here: ${sp.notes.map((n) =>
- `openPileHere` (4689) — card pile
- `filters` (4718) — Not sent
- `asked` (4750) — As written
- `asked` (4752) — As written
- `asked` (4753) — By priority
- `asked` (4754) — By screen
- `asked` (4755) — By version
- `versionsHere` (4772) — as written
- `groupOf` (4776) — No priority
- `groupOf` (4780) — No version
- `ordered` (4800) — nice to have
- `bulkLabel` (4841) — s label tile: its first label
- `first` (4848) — <img src="${esc(iconUrl(icon))}" alt="">
- `first` (4851) — Label annotation ${n}
- `first` (4853) — Annotation ${n} is labelled ${it.labels[0]} — change it
- `first` (4854) — Annotation ${n} is labelled ${it.labels.join(", ")} — change them
- `panelRow` (4987) — pill where
- `panelRow` (4988) — pill where
- `panelRow` (5001) — Select annotation ${n}
- `renderPanel` (5081) — }" title="${allShown ? "Untick them all" : "Tick them all"}">${allShown ? "✓" : "–"}</button>
- `renderPanel` (5085) — Show the markers on the page
- `renderPanel` (5085) — Hide the markers on the page
- `renderPanel` (5085) — Show the markers
- `renderPanel` (5085) — Hide the markers
- `renderPanel` (5114) — under that filter
- `renderPanel` (5114) — : "Nothing matches that filter. Pick another one, or All." }</span></div>
- `renderPanel` (5125) — ${esc(sentence((dest.words.item || "note") + "s"))} with screenshots, under “Prototype review: ${esc(SITE)}” in your chosen ${esc(dest.words.container || "project")}.
- `renderPanel` (5126) — Annotations stay in this browser until you make a report.
- `renderPanel` (5195) — Markers hidden. The notes are still here.
- `renderPanel` (5195) — Markers back.
- `makeReport` (5270) — Report opened, and ${pending} note${pending === 1 ? "" : "s"} sent to ${dest.name}.
- `summarize` (5278) — Writing the summary…
- `summarize` (5285) — Summary copied to your clipboard.
- `summarize` (5287) — <span>Summary ready:</span> ${esc(r.text)}
- `sendBatch` (5390) — , ); hintOnce("firstSend", { title: "Everything landed here", html:
- `reportNote` (5421) — }${it.version ? ` · written against ${esc(it.version)}` :
- `reportNote` (5428) — <img src="${esc(safeShot(it.screenshot))}" alt="">
- `reportHtml` (5481) — }`} · ${stamp()}${prefs.reports.reporter ? ` · exported by ${esc(me?.name ||
- `reportHtml` (5482) — ><button id=
- `reportHtml` (5482) — >Save as PDF</button><button id=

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
