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
- `clearBadge` (160) — BMQ — review this page
- `toggleReview` (174) — this page cannot be reviewed. Open the prototype at its http:// or https:// address.
- `toggleReview` (198) — Chrome would not let BMQ open here. ${err.message}
- `toggleReview` (215) — whatever this platform's default is
- `setAvatar` (273) — That is not an image BMQ can store.
- `setAvatar` (274) — That picture is too large to sync. Try a smaller one.
- `httpError` (321) — ${adapter.name} is rate limiting this account. Wait a minute and press Send again.
- `httpError` (323) — ${adapter.name} had a server error (${status}). Nothing was lost — press Send again.
- `makeCtx` (383) — Could not reach ${adapter.name}. Check your connection and press Send again.
- `current` (423) — BMQ no longer supports ${destination.kind}. Pick another one in ${WHERE}.
- `chooseDestination` (472) — That destination is not ready yet.
- `connect` (481) — Choose a destination first.
- `connect` (489) — Connect again in Settings
- `connect` (492) — ${adapter.name} did not accept that. Check the credential and try again.
- `openOffscreen` (569) — voice notes
- `toOffscreen` (620) — Could not establish connection
- `toOffscreen` (622) — The recorder stopped. Press the mic again to start a new one.
- `dataUrlToBlob` (645) — BMQ ref:
- `bodyFor` (655) — Reported by: ${n.author_name}
- `sendBatch` (722) — In ${adapter.name}, but could not attach ${warnings.join(" and ")}. Press Send again to try the attachment on its own.
- `sendBatch` (770) — the button is to small
- `sendBatch` (782) — no tab
- `progress` (838) — BMQ does not know how to handle "${msg.type}". This is a bug — reloading the extension is the fix.

## content.js

- `send` (70) — BMQ was reloaded. Refresh this page to carry on.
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
- `openDictation` (279) — Picking here does not change your Mac — it only tells BMQ what to remind you of. The real switch is System Settings → Keyboard → Dictation, which is also where dictation is turned on in the first plac
- `openDictation` (281) — Picking here does not change Windows — it only tells BMQ what to remind you of. The real switch is Settings → Accessibility → Speech.
- `openDictation` (282) — Picking here does not change your system — it only tells BMQ what to remind you of. The real switch is in your keyboard settings.
- `openDictation` (294) — <option value="${id}"${shortcutId() === id ? " selected" : ""}>${esc(SHORTCUTS[id].name)}</option>
- `redraw` (397) — your tool
- `avatarFor` (425) — <img src="${esc(safeShot(uploaded))}" alt="${esc(name || "Reviewer")}" width="100" height="100">
- `load` (454) — This browser would not read the notes for this site: ${err.message}
- `commit` (502) — This browser would not save the note: ${err.message}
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
- `paintBar` (1322) — ${n} note${n === 1 ? "" : "s"} — open the list
- `leave` (1517) — already set up
- `askWhoIsReviewing` (1546) — Your avatar
- `cropToCircle` (1574) — That file could not be read. Pick a JPEG or a PNG.
- `cropToCircle` (1577) — That file is not an image.
- `savePrefs` (1603) — That setting did not save${r?.error ?
- `savePrefs` (1603) — : ", and Chrome did not say why"}. Try it again.
- `switchRow` (1617) — fine left
- `openHistory` (1686) — }, most recently worked on first.` :
- `openSettings` (1730) — box wide
- `openSettings` (1737) — av big
- `openSettings` (1741) — fine left
- `openSettings` (1752) — Use my own API key
- `openSettings` (1752) — One key, three things: Tidy under a note, Summarize for changelog in the panel, and the mic that turns speech into text. Nothing is sent until you press one of them.
- `openSettings` (1755) — <option value="${esc(p.id)}"${w.provider === p.id ? " selected" : ""}>${esc(p.name)}</option>
- `openSettings` (1759) — ${esc(providerName())} takes no audio, so the mic falls back to your system's own dictation — pick another provider to record into a note.
- `openSettings` (1759) — A recording goes the same way, once, and is kept by nobody here.
- `openSettings` (1766) — <option value="${id}"${shortcutId() === id ? " selected" : ""}>${esc(SHORTCUTS[id].name)}</option>
- `openSettings` (1771) — Choosing here does not change your Mac: the real switch is System Settings → Keyboard → Dictation, which is also where dictation is turned on.
- `openSettings` (1771) — Choosing here does not change your system: the real switch is in your keyboard settings.
- `openSettings` (1781) — Send to ${dest.name} automatically
- `openSettings` (1781) — When you make a report, anything not sent yet goes too.
- `openSettings` (1786) — fine left
- `openSettings` (1796) — <option value="${c.id}"${rp.crop === c.id ? " selected" : ""}>${esc(c.name)}</option>
- `openSettings` (1799) — }>A4</option><option value=
- `openSettings` (1800) — Include screenshots
- `openSettings` (1801) — Include the reporter's name
- `openSettings` (1826) — , and Chrome did not say why
- `openSettings` (1906) — , and Chrome did not say why
- `paintLabels` (1958) — chip set
- `openConnect` (2004) — >✕</button><div id=
- `paintPlace` (2111) — outcome hide
- `paintPlace` (2120) — fine warn
- `paintList` (2138) — There is nothing to send to yet.
- `paintList` (2139) — <a href="${esc(help.url)}" target="_blank" rel="noreferrer">${esc(help.linkLabel || "Open it")} ↗</a>
- `openLightbox` (2678) — The picture before this one
- `openLightbox` (2679) — The next picture
- `open` (2853) — opt line
- `icon` (2984) — Move this note card
- `icon` (2984) — Drag to move${element ? ` · on ${esc(element)}` :
- `icon` (2995) — >BMQ cannot see inside an embedded page: this note is about the frame itself.${safeUrl(embedded) ? ` <a href=
- `icon` (2995) — >Open it in its own tab</a>.` :
- `icon` (3000) — Something written before
- `icon` (3000) — Something written before
- `splitNote` (3014) — Spacing is off
- `splitNote` (3014) — Copy is unclear
- `shrinkPasted` (3042) — That picture could not be read. Copy it again, or paste a JPEG or a PNG.
- `shrinkPasted` (3045) — That is not a picture.
- `paint` (3087) — Picture added to this note.
- `paint` (3090) — fine warn
- `paint` (3097) — Point at it
- `pointHere` (3134) — Note #${numberOf(now || it)} now points at ${element}.
- `openComposer` (3140) — marker active
- `openComposer` (3148) — card compose
- `leave` (3188) — Discard this note?
- `leave` (3190) — Keep writing
- `submit` (3197) — this is the note
- `submit` (3205) — Say what should change, and this is a note.
- `submit` (3212) — add this note or cancel it first
- `submit` (3263) — Added, but Chrome would not give a picture of this tab. Open the note and press Retake screenshot.
- `submit` (3265) — Added. Send when the list is done.
- `submit` (3265) — Added. Make the report when the list is done.
- `wireTidy` (3304) — fine warn
- `say` (3362) — fine keys
- `say` (3367) — link inline
- `say` (3367) — Not these keys?
- `say` (3382) — mic tool
- `paintMic` (3391) — Stop and write it down
- `paintMic` (3393) — Writing down what you said
- `paintMic` (3396) — How to dictate
- `trouble` (3421) — fine warn
- `record` (3456) — fine live
- `record` (3457) — Listening… press the mic again to stop.
- `record` (3462) — Another note is already recording. Finish that one first.
- `record` (3465) — BMQ opened a tab to ask for the microphone. Allow it there, then press the mic again — it is asked once, and never again on any site.
- `record` (3469) — BMQ does not have the microphone. Open brave://extensions or chrome://extensions → BMQ → Details → Site settings → Microphone, set it to Allow, then press the mic again.
- `record` (3471) — Could not open the microphone${r?.name ?
- `transcribeIt` (3479) — fine live
- `transcribeIt` (3480) — Writing down what you said…
- `transcribeIt` (3491) — Written down as far as the note has room for.
- `transcribeIt` (3494) — Nothing was recorded. Press the mic and speak again.
- `transcribeIt` (3495) — That recording is no longer there. Press the mic and speak again.
- `transcribeIt` (3496) — ${providerName()} could not write that down. Say it again, or type it.
- `mine` (3578) — With context
- `mine` (3588) — Just the element
- `mine` (3589) — With some page around it
- `mine` (3590) — The whole screen
- `undoRemove` (3741) — Put back.
- `shot` (3764) — card detail
- `shot` (3790) — Remove this note
- `shot` (3791) — Edit this note
- `shot` (3792) — Copy reference
- `shot` (3794) — Retake again
- `shot` (3796) — , ); c.note = it; // so a change from another tab knows what is on screen //
- `showBubble` (4129) — marks // it done, and
- `paintTour` (4195) — Got it
- `paintTour` (4196) — : `<button type=
- `renderFrameMarks` (4393) — ${it.title} — approximate: this element is not on ${label} any more
- `renderFrames` (4423) — noopener noreferrer
- `renderFrames` (4429) — BMQ cannot see inside an embedded page. Click to note the frame itself.
- `markTitle` (4478) — ${it.title} — found by its wording, not by the selector it was written with
- `markTitle` (4479) — ${it.title} — approximate: this element is not on the screen any more
- `renderMarkers` (4520) — ${sp.notes.length} notes here: ${sp.notes.map((n) =>
- `openPileHere` (4538) — card pile
- `filters` (4567) — Not sent
- `asked` (4599) — As written
- `asked` (4601) — As written
- `asked` (4602) — By priority
- `asked` (4603) — By screen
- `asked` (4604) — By version
- `versionsHere` (4621) — as written
- `groupOf` (4625) — No priority
- `groupOf` (4629) — No version
- `ordered` (4649) — nice to have
- `bulkLabel` (4679) — s label tile: its first label
- `first` (4686) — <img src="${esc(iconUrl(icon))}" alt="">
- `first` (4689) — Label note ${n}
- `first` (4691) — Note ${n} is labelled ${it.labels[0]} — change it
- `first` (4692) — Note ${n} is labelled ${it.labels.join(", ")} — change them
- `panelRow` (4825) — pill where
- `panelRow` (4826) — pill where
- `panelRow` (4839) — Select note ${n}
- `renderPanel` (4913) — Show the markers on the page
- `renderPanel` (4913) — Hide the markers on the page
- `renderPanel` (4913) — Show the markers
- `renderPanel` (4913) — Hide the markers
- `renderPanel` (4943) — under that filter
- `renderPanel` (4943) — : "Nothing matches that filter. Pick another one, or All." }</div>
- `renderPanel` (4959) — ${esc(sentence((dest.words.item || "note") + "s"))} with screenshots, under “Prototype review: ${esc(SITE)}” in your chosen ${esc(dest.words.container || "project")}.
- `renderPanel` (4960) — Notes stay in this browser until you make a report.
- `renderPanel` (4964) — >Clear sent</button>` :
- `summarize` (5126) — Summary copied to your clipboard.
- `summarize` (5128) — <span>Summary ready:</span> ${esc(r.text)}
- `sendBatch` (5231) — , ); hintOnce("firstSend", { title: "Everything landed here", html:
- `reportNote` (5262) — }${it.version ? ` · written against ${esc(it.version)}` :
- `reportNote` (5269) — <img src="${esc(safeShot(it.screenshot))}" alt="">
- `reportHtml` (5321) — Plus Jakarta Sans
- `reportHtml` (5322) — }`} · ${stamp()}${prefs.reports.reporter ? ` · exported by ${esc(me?.name ||
- `reportHtml` (5323) — ><button id=
- `reportHtml` (5323) — >Save as PDF</button><button id=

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
- `tagGid` (236) — Live prototype: ${origin}\nOpened by ${reporter} via BMQ.\n\nEvery note from the team lands here as a subtask with a screenshot.

## offscreen.js

- `stopRecording` (165) — The recorder does not know how to handle "${msg.type}". This is a bug — reloading the extension is the fix.

## permission.html

- `(top level)` (9) — BMQ Plus Jakarta Sans
- `(top level)` (9) — Plus Jakarta Sans
- `(top level)` (9) — Segoe UI

## permission.js

- `(top level)` (4) — s own origin rather than the prototype
- `(top level)` (12) — Chrome refused. Open chrome://extensions → BMQ → Details → Site settings → Microphone and set it to Allow.
- `(top level)` (16) — No microphone found. Connect one, then press the button again.
- `(top level)` (17) — No microphone found. Connect one, then press the button again.
- `(top level)` (18) — Something else is using the microphone. Close it, then press the button again.
- `(top level)` (29) — Granted. You can close this tab and press the mic again.
- `(top level)` (38) — Chrome would not open the microphone${err?.name ?
- `(top level)` (38) — : ""}. Check that a microphone is plugged in and that this browser is allowed to use it, then press the button again.

## report.js

- `(top level)` (5) — <main style="max-width:820px;margin:0 auto;padding:64px 24px"> <h1 style="font:900 34px/40px var(--bmq-font);letter-spacing:-.03em;margin:0 0 8px">No report waiting</h1> <p style="font:400 16px/24px v
- `(top level)` (13) — :root{--bmq-font:"Plus Jakarta Sans",Inter,system-ui,-apple-system,"Segoe UI",Roboto,sans-serif} body{margin:0;background:#e8ebe6;color:#0e0f0c;font:16px/24px var(--bmq-font)}
- `(top level)` (19) — BMQ — no report waiting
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
- `runProvider` (224) — BMQ asked its writing helper for something it does not do. This is a bug.
- `runProvider` (225) — Nothing to rewrite.
- `runProvider` (226) — ) throw new Error(
