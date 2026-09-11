# BMQ copy

Every user-visible string, read out of the source by `npm run copy`.
279 strings, 11 files. Generated — do not edit.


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

- `send` (70) — Annot was reloaded. Refresh this page to carry on.
- `m` (92) — just now
- `sentence` (119) — Copy edit
- `providerName` (149) — your provider
- `providerName` (169) — place of interest sign
- `providerName` (170) — Right Command
- `providerName` (178) — ⌘ Right Command twice
- `providerName` (179) — Press Right Command twice, then speak. Text lands here.
- `providerName` (183) — ⌘ ⌘ Both Command keys
- `providerName` (184) — Press both Command keys, then speak. Text lands here.
- `providerName` (193) — Some other keys — I'll type them
- `shortcutId` (221) — s own, or the reviewer
- `keys` (228) — Start your system's dictation, then speak. Text lands here.
- `keys` (235) — Press ${keys}, then speak. Text lands here.
- `openDictation` (279) — Picking here does not change your Mac — it only tells Annot what to remind you of. The real switch is System Settings → Keyboard → Dictation, which is also where dictation is turned on in the first pl
- `openDictation` (281) — Picking here does not change Windows — it only tells Annot what to remind you of. The real switch is Settings → Accessibility → Speech.
- `openDictation` (282) — Picking here does not change your system — it only tells Annot what to remind you of. The real switch is in your keyboard settings.
- `openDictation` (294) — <option value="${id}"${shortcutId() === id ? " selected" : ""}>${esc(SHORTCUTS[id].name)}</option>
- `redraw` (397) — your tool
- `avatarFor` (425) — <img src="${esc(safeShot(uploaded))}" alt="${esc(name || "Reviewer")}" width="100" height="100">
- `load` (454) — This browser would not read the annotations for this site: ${err.message}
- `commit` (502) — This browser would not save the annotation: ${err.message}
- `saveVersion` (558) — Chrome would not save the version: ${err.message}
- `build` (587) — s icons swapped ends, the panel
- `build` (589) — s own text is English wherever the page
- `build` (590) — s locale, never the page
- `panelWidth` (642) — s edge, or the panel
- `panelWidth` (659) — Clear list
- `placeBar` (716) — and Pixel 8
- `placeBar` (717) — iPhone 16 Pro Max
- `placeBar` (717) — the widest phone
- `placeBar` (718) — Pixel 9 Pro XL
- `placeBar` (719) — the narrowest screen there is
- `placeBar` (720) — a tablet in a pocket
- `placeBar` (721) — iPad mini
- `placeBar` (722) — iPad Air
- `placeBar` (722) — portrait tablet
- `placeBar` (723) — iPad Pro 13"
- `placeBar` (723) — where a desktop layout starts
- `openWall` (918) — Turn every device on its side
- `openWall` (919) — Scrolling one frame scrolls the rest
- `icon` (1264) — tail left
- `icon` (1267) — lab off
- `icon` (1269) — lab on
- `icon` (1277) — tail right
- `paintBar` (1325) — ${n} annotation${n === 1 ? "" : "s"} — open the list
- `leave` (1520) — already set up
- `askWhoIsReviewing` (1549) — Your avatar
- `cropToCircle` (1577) — That file could not be read. Pick a JPEG or a PNG.
- `cropToCircle` (1580) — That file is not an image.
- `savePrefs` (1606) — That setting did not save${r?.error ?
- `savePrefs` (1606) — : ", and Chrome did not say why"}. Try it again.
- `switchRow` (1620) — fine left
- `openHistory` (1689) — }, most recently worked on first.` :
- `openSettings` (1733) — box wide
- `openSettings` (1740) — av big
- `openSettings` (1744) — fine left
- `openSettings` (1755) — Use my own API key
- `openSettings` (1755) — One key, three things: Tidy under a note, Summarize for changelog in the panel, and the mic that turns speech into text. Nothing is sent until you press one of them.
- `openSettings` (1758) — <option value="${esc(p.id)}"${w.provider === p.id ? " selected" : ""}>${esc(p.name)}</option>
- `openSettings` (1762) — ${esc(providerName())} takes no audio, so the mic falls back to your system's own dictation — pick another provider to record into a note.
- `openSettings` (1762) — A recording goes the same way, once, and is kept by nobody here.
- `openSettings` (1769) — <option value="${id}"${shortcutId() === id ? " selected" : ""}>${esc(SHORTCUTS[id].name)}</option>
- `openSettings` (1774) — Choosing here does not change your Mac: the real switch is System Settings → Keyboard → Dictation, which is also where dictation is turned on.
- `openSettings` (1774) — Choosing here does not change your system: the real switch is in your keyboard settings.
- `openSettings` (1784) — Send to ${dest.name} automatically
- `openSettings` (1784) — When you make a report, anything not sent yet goes too.
- `openSettings` (1789) — fine left
- `openSettings` (1799) — <option value="${c.id}"${rp.crop === c.id ? " selected" : ""}>${esc(c.name)}</option>
- `openSettings` (1802) — }>A4</option><option value=
- `openSettings` (1803) — Include screenshots
- `openSettings` (1804) — Include the reporter's name
- `openSettings` (1829) — , and Chrome did not say why
- `openSettings` (1909) — , and Chrome did not say why
- `paintLabels` (1961) — chip set
- `openConnect` (2007) — >✕</button><div id=
- `paintPlace` (2114) — outcome hide
- `paintPlace` (2123) — fine warn
- `paintList` (2141) — There is nothing to send to yet.
- `paintList` (2142) — <a href="${esc(help.url)}" target="_blank" rel="noreferrer">${esc(help.linkLabel || "Open it")} ↗</a>
- `openLightbox` (2681) — The picture before this one
- `openLightbox` (2682) — The next picture
- `open` (2856) — opt line
- `icon` (2987) — Move this annotation
- `icon` (2987) — Drag to move${element ? ` · on ${esc(element)}` :
- `icon` (2998) — >Annot cannot see inside an embedded page: this annotation is about the frame itself.${safeUrl(embedded) ? ` <a href=
- `icon` (2998) — >Open it in its own tab</a>.` :
- `icon` (3003) — Something written before
- `icon` (3003) — Something written before
- `splitNote` (3017) — Spacing is off
- `splitNote` (3017) — Copy is unclear
- `shrinkPasted` (3045) — That picture could not be read. Copy it again, or paste a JPEG or a PNG.
- `shrinkPasted` (3048) — That is not a picture.
- `paint` (3090) — Picture added to this annotation.
- `paint` (3093) — fine warn
- `paint` (3100) — Point at it
- `pointHere` (3137) — Annotation #${numberOf(now || it)} now points at ${element}.
- `openComposer` (3143) — marker active
- `openComposer` (3151) — card compose
- `leave` (3191) — Discard this annotation?
- `leave` (3193) — Keep writing
- `submit` (3200) — this is the note
- `submit` (3208) — Say what should change, and this is an annotation.
- `submit` (3215) — add this note or cancel it first
- `submit` (3267) — Added, but Chrome would not give a picture of this tab. Open the annotation and press Retake screenshot.
- `submit` (3270) — Added. Send when the list is done.
- `submit` (3270) — Added. Make the report when the list is done.
- `wireTidy` (3309) — fine warn
- `say` (3367) — fine keys
- `say` (3372) — link inline
- `say` (3372) — Not these keys?
- `say` (3387) — mic tool
- `paintMic` (3396) — Stop and write it down
- `paintMic` (3398) — Writing down what you said
- `paintMic` (3401) — How to dictate
- `trouble` (3426) — fine warn
- `record` (3461) — fine live
- `record` (3462) — Listening… press the mic again to stop.
- `record` (3467) — Another annotation is already recording. Finish that one first.
- `record` (3470) — Annot opened a tab to ask for the microphone. Allow it there, then press the mic again — it is asked once, and never again on any site.
- `record` (3474) — Annot does not have the microphone. Open brave://extensions or chrome://extensions → Annot → Details → Site settings → Microphone, set it to Allow, then press the mic again.
- `record` (3476) — Could not open the microphone${r?.name ?
- `transcribeIt` (3484) — fine live
- `transcribeIt` (3485) — Writing down what you said…
- `transcribeIt` (3496) — Written down as far as the annotation has room for.
- `transcribeIt` (3499) — Nothing was recorded. Press the mic and speak again.
- `transcribeIt` (3500) — That recording is no longer there. Press the mic and speak again.
- `transcribeIt` (3501) — ${providerName()} could not write that down. Say it again, or type it.
- `mine` (3583) — With context
- `mine` (3593) — Just the element
- `mine` (3594) — With some page around it
- `mine` (3595) — The whole screen
- `undoRemove` (3746) — Put back.
- `shot` (3769) — card detail
- `shot` (3795) — Remove this annotation
- `shot` (3796) — Edit this annotation
- `shot` (3797) — Copy reference
- `shot` (3799) — Retake again
- `shot` (3801) — , ); c.note = it; // so a change from another tab knows what is on screen //
- `showBubble` (4134) — marks // it done, and
- `paintTour` (4200) — Got it
- `paintTour` (4201) — : `<button type=
- `renderFrameMarks` (4398) — ${it.title} — approximate: this element is not on ${label} any more
- `renderFrames` (4428) — noopener noreferrer
- `renderFrames` (4434) — Annot cannot see inside an embedded page. Click to annotate the frame itself.
- `markTitle` (4483) — ${it.title} — found by its wording, not by the selector it was written with
- `markTitle` (4484) — ${it.title} — approximate: this element is not on the screen any more
- `renderMarkers` (4525) — ${sp.notes.length} annotations here: ${sp.notes.map((n) =>
- `openPileHere` (4543) — card pile
- `filters` (4572) — Not sent
- `asked` (4604) — As written
- `asked` (4606) — As written
- `asked` (4607) — By priority
- `asked` (4608) — By screen
- `asked` (4609) — By version
- `versionsHere` (4626) — as written
- `groupOf` (4630) — No priority
- `groupOf` (4634) — No version
- `ordered` (4654) — nice to have
- `bulkLabel` (4684) — s label tile: its first label
- `first` (4691) — <img src="${esc(iconUrl(icon))}" alt="">
- `first` (4694) — Label annotation ${n}
- `first` (4696) — Annotation ${n} is labelled ${it.labels[0]} — change it
- `first` (4697) — Annotation ${n} is labelled ${it.labels.join(", ")} — change them
- `panelRow` (4830) — pill where
- `panelRow` (4831) — pill where
- `panelRow` (4844) — Select annotation ${n}
- `renderPanel` (4918) — Show the markers on the page
- `renderPanel` (4918) — Hide the markers on the page
- `renderPanel` (4918) — Show the markers
- `renderPanel` (4918) — Hide the markers
- `renderPanel` (4948) — under that filter
- `renderPanel` (4948) — : "Nothing matches that filter. Pick another one, or All." }</span></div>
- `renderPanel` (4965) — ${esc(sentence((dest.words.item || "note") + "s"))} with screenshots, under “Prototype review: ${esc(SITE)}” in your chosen ${esc(dest.words.container || "project")}.
- `renderPanel` (4966) — Annotations stay in this browser until you make a report.
- `renderPanel` (4970) — >Clear sent</button>` :
- `summarize` (5132) — Summary copied to your clipboard.
- `summarize` (5134) — <span>Summary ready:</span> ${esc(r.text)}
- `sendBatch` (5237) — , ); hintOnce("firstSend", { title: "Everything landed here", html:
- `reportNote` (5268) — }${it.version ? ` · written against ${esc(it.version)}` :
- `reportNote` (5275) — <img src="${esc(safeShot(it.screenshot))}" alt="">
- `reportHtml` (5328) — }`} · ${stamp()}${prefs.reports.reporter ? ` · exported by ${esc(me?.name ||
- `reportHtml` (5329) — ><button id=
- `reportHtml` (5329) — >Save as PDF</button><button id=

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

- `(top level)` (8) — BMQ Inter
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

- `(top level)` (5) — <main style="max-width:820px;margin:0 auto;padding:64px 24px"> <h1 style="font:900 34px/40px var(--bmq-font);letter-spacing:-.03em;margin:0 0 8px">No report waiting</h1> <p style="font:400 16px/24px v
- `(top level)` (13) — :root{--bmq-font:"BMQ Inter",Inter,system-ui,-apple-system,"Segoe UI",Roboto,sans-serif} body{margin:0;background:#e8ebe6;color:#0e0f0c;font:16px/24px var(--bmq-font)}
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
