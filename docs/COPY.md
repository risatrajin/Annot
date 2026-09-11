# BMQ copy

Every user-visible string, read out of the source by `npm run copy`.
247 strings, 11 files. Generated — do not edit.


## anchor.js

- `(top level)` (14) — use strict
- `findByText` (156) — Found by its wording. The selector this was written with does not match any more, so this may be a different element that says the same thing.
- `findByText` (157) — Approximate. The element this was written on is not on this screen any more, so the marker sits where it was written.

## avatar.js

- `pickColors` (77) — the readable one against that background
- `avatarSvg` (187) — <rect width="${canvas.width}" height="${canvas.height}" fill="${escapeText(colors.background)}"/>
- `avatarSvg` (190) — <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${canvas.width} ${canvas.height}" ${base}

## background.js

- `(top level)` (20) — Invite your team
- `(top level)` (53) — Connect a destination first (${WHERE}).
- `SIGN_IN_AGAIN` (54) — Your ${name} sign-in expired. Connect again in ${WHERE}.
- `REJECTED` (55) — ${name} rejected your credential. Connect again in ${WHERE}.
- `REJECTED` (57) — Try again
- `forgetDestination` (109) — the first run is done
- `setReviewer` (115) — Type your name first.
- `clearBadge` (141) — BMQ — review this page
- `toggleReview` (149) — this page cannot be reviewed. Open the prototype at its http:// or https:// address.
- `toggleReview` (168) — Chrome would not let BMQ open here. ${err.message}
- `toggleReview` (185) — whatever this platform's default is
- `setAvatar` (237) — That is not an image BMQ can store.
- `setAvatar` (238) — That picture is too large to sync. Try a smaller one.
- `httpError` (283) — ${adapter.name} is rate limiting this account. Wait a minute and press Send again.
- `httpError` (284) — ${adapter.name} had a server error (${status}). Nothing was lost — press Send again.
- `makeCtx` (341) — Could not reach ${adapter.name}. Check your connection and press Send again.
- `current` (378) — BMQ no longer supports ${destination.kind}. Pick another one in ${WHERE}.
- `chooseDestination` (423) — That destination is not ready yet.
- `connect` (432) — Choose a destination first.
- `connect` (440) — Connect again in Settings
- `connect` (442) — ${adapter.name} did not accept that. Check the credential and try again.
- `openOffscreen` (514) — voice notes
- `toOffscreen` (559) — Could not establish connection
- `toOffscreen` (561) — The recorder stopped. Press the mic again to start a new one.
- `dataUrlToBlob` (580) — BMQ ref:
- `bodyFor` (590) — Reported by: ${n.author_name}
- `sendBatch` (649) — In ${adapter.name}, but could not attach ${warnings.join(" and ")}. Press Send again to try the attachment on its own.
- `sendBatch` (681) — the button is to small
- `sendBatch` (693) — no tab
- `progress` (746) — BMQ does not know how to handle "${msg.type}". This is a bug — reloading the extension is the fix.

## content.js

- `send` (66) — BMQ was reloaded. Refresh this page to carry on.
- `when` (80) — just now
- `sentence` (91) — Copy edit
- `providerName` (110) — your provider
- `providerName` (130) — place of interest sign
- `providerName` (131) — Right Command
- `providerName` (146) — Some other keys — I'll type them
- `shortcutId` (174) — s own, or the reviewer
- `keys` (181) — Start your system's dictation, then speak. Text lands here.
- `keys` (183) — Press ${keys}, then speak. Text lands here.
- `openDictation` (225) — Picking here does not change your Mac — it only tells BMQ what to remind you of. The real switch is System Settings → Keyboard → Dictation, which is also where dictation is turned on in the first plac
- `openDictation` (227) — Picking here does not change Windows — it only tells BMQ what to remind you of. The real switch is Settings → Accessibility → Speech.
- `openDictation` (228) — Picking here does not change your system — it only tells BMQ what to remind you of. The real switch is in your keyboard settings.
- `openDictation` (235) — <option value="${id}"${shortcutId() === id ? " selected" : ""}>${esc(SHORTCUTS[id].name)}</option>
- `openDictation` (240) — outcome keys
- `openDictation` (243) — ${esc(providerName())} takes no audio, so the mic cannot record into a note. Pick a provider that does and it will.
- `openDictation` (244) — With your own API key, this mic records instead — press it, speak, press it again, and what you said is written into the note. The same key adds Tidy and Summarize.
- `openDictation` (247) — Use an API key instead
- `openWall` (759) — Turn every device on its side
- `openWall` (760) — Scrolling one frame scrolls the rest
- `icon` (1014) — tail left
- `icon` (1017) — lab off
- `icon` (1019) — lab on
- `icon` (1027) — tail right
- `paintBar` (1069) — ${n} note${n === 1 ? "" : "s"} — open the list
- `leave` (1224) — already set up
- `askWhoIsReviewing` (1249) — Your avatar
- `cropToCircle` (1274) — That file could not be read. Pick a JPEG or a PNG.
- `cropToCircle` (1277) — That file is not an image.
- `savePrefs` (1302) — That setting did not save${r?.error ?
- `savePrefs` (1302) — : ", and Chrome did not say why"}. Try it again.
- `switchRow` (1314) — fine left
- `openHistory` (1374) — }, most recently worked on first.` :
- `openSettings` (1407) — box wide
- `openSettings` (1414) — av big
- `openSettings` (1418) — fine left
- `openSettings` (1429) — Use my own API key
- `openSettings` (1429) — One key, three things: Tidy under a note, Summarize for changelog in the panel, and the mic that turns speech into text. Nothing is sent until you press one of them.
- `openSettings` (1432) — <option value="${esc(p.id)}"${w.provider === p.id ? " selected" : ""}>${esc(p.name)}</option>
- `openSettings` (1436) — ${esc(providerName())} takes no audio, so the mic falls back to your system's own dictation — pick another provider to record into a note.
- `openSettings` (1436) — A recording goes the same way, once, and is kept by nobody here.
- `openSettings` (1443) — <option value="${id}"${shortcutId() === id ? " selected" : ""}>${esc(SHORTCUTS[id].name)}</option>
- `openSettings` (1448) — Choosing here does not change your Mac: the real switch is System Settings → Keyboard → Dictation, which is also where dictation is turned on.
- `openSettings` (1448) — Choosing here does not change your system: the real switch is in your keyboard settings.
- `openSettings` (1458) — Send to ${dest.name} automatically
- `openSettings` (1458) — When you make a report, anything not sent yet goes too.
- `openSettings` (1463) — fine left
- `openSettings` (1473) — <option value="${c.id}"${rp.crop === c.id ? " selected" : ""}>${esc(c.name)}</option>
- `openSettings` (1476) — }>A4</option><option value=
- `openSettings` (1477) — Include screenshots
- `openSettings` (1478) — Include the reporter's name
- `openSettings` (1497) — , and Chrome did not say why
- `openSettings` (1569) — , and Chrome did not say why
- `openSettings` (1585) — Disconnect ${dest.name}? Notes already sent stay where they are.
- `paintPick` (1663) — >Coming soon</span>`}</button>`).join(
- `paintPlace` (1716) — outcome hide
- `paintPlace` (1724) — fine warn
- `paintList` (1739) — There is nothing to send to yet.
- `paintList` (1740) — <a href="${esc(help.url)}" target="_blank" rel="noreferrer">${esc(help.linkLabel || "Open it")} ↗</a>
- `refreshSettings` (1784) — Point at it
- `startRepoint` (1797) — Click the thing note #${numberOf(it)} is about. Escape to stop.
- `stopRepoint` (1807) — Left the note where it was.
- `describeNow` (1897) — Embedded page
- `paintHover` (1956) — · click to add a note
- `setZoom` (2175) — Actual size
- `nudge` (2217) — Add this note or cancel it first.
- `nudge` (2224) — Remove everything
- `open` (2288) — note-menu wide
- `icon` (2398) — <a href="${esc(safeUrl(embedded))}" target="_blank" rel="noopener noreferrer">Open it in its own tab</a>.
- `icon` (2403) — Something written before
- `icon` (2403) — Something written before
- `splitNote` (2417) — Spacing is off
- `splitNote` (2417) — Copy is unclear
- `shrinkPasted` (2444) — That picture could not be read. Copy it again, or paste a JPEG or a PNG.
- `shrinkPasted` (2447) — That is not a picture.
- `paint` (2484) — Picture added to this note.
- `paint` (2487) — fine warn
- `paint` (2494) — Point at it
- `pointHere` (2514) — Note #${numberOf(now || it)} now points at ${element}.
- `openComposer` (2519) — marker active
- `openComposer` (2525) — card compose
- `leave` (2558) — Discard this note?
- `leave` (2558) — Keep writing
- `submit` (2564) — this is the note
- `submit` (2572) — Say what should change, and this is a note.
- `submit` (2579) — add this note or cancel it first
- `submit` (2597) — Added, but Chrome would not give a picture of this tab. Open the note and press Retake screenshot.
- `submit` (2599) — Added. Send when the list is done.
- `submit` (2599) — Added. Make the report when the list is done.
- `wireTidy` (2634) — fine warn
- `say` (2678) — fine keys
- `say` (2683) — link inline
- `say` (2683) — Not these keys?
- `say` (2693) — mic tool
- `paintMic` (2700) — Stop and write it down
- `paintMic` (2700) — Writing down what you said
- `paintMic` (2700) — How to dictate
- `trouble` (2722) — fine warn
- `record` (2753) — fine live
- `record` (2753) — Listening… press the mic again to stop.
- `record` (2756) — Another note is already recording. Finish that one first.
- `record` (2757) — BMQ opened a tab to ask for the microphone. Allow it there, then press the mic again — it is asked once, and never again on any site.
- `record` (2758) — BMQ does not have the microphone. Open brave://extensions or chrome://extensions → BMQ → Details → Site settings → Microphone, set it to Allow, then press the mic again.
- `record` (2759) — Could not open the microphone${r?.name ?
- `transcribeIt` (2767) — fine live
- `transcribeIt` (2768) — Writing down what you said…
- `transcribeIt` (2779) — Written down as far as the note has room for.
- `transcribeIt` (2782) — Nothing was recorded. Press the mic and speak again.
- `transcribeIt` (2783) — That recording is no longer there. Press the mic and speak again.
- `transcribeIt` (2784) — ${providerName()} could not write that down. Say it again, or type it.
- `mine` (2862) — With context
- `mine` (2872) — Just the element
- `mine` (2873) — With some page around it
- `mine` (2874) — The whole screen
- `undoRemove` (2997) — Put back.
- `shot` (3014) — card detail
- `shot` (3034) — Remove this note
- `shot` (3035) — Edit this note
- `shot` (3036) — Copy reference
- `shot` (3038) — Retake again
- `shot` (3040) — ); c.note = it; // so a change from another tab knows what is on screen //
- `showBubble` (3320) — marks // it done, and
- `paintTour` (3384) — Got it
- `paintTour` (3385) — : `<button type=
- `renderFrameMarks` (3554) — ${it.title} — approximate: this element is not on ${label} any more
- `renderFrames` (3578) — noopener noreferrer
- `renderFrames` (3583) — BMQ cannot see inside an embedded page. Click to note the frame itself.
- `markTitle` (3618) — ${it.title} — found by its wording, not by the selector it was written with
- `markTitle` (3619) — ${it.title} — approximate: this element is not on the screen any more
- `renderMarkers` (3653) — ${sp.notes.length} notes here: ${sp.notes.map((n) =>
- `openPileHere` (3668) — card pile
- `openLabelMenu` (3850) — >✓</span>${icon ? `<img src=
- `panelRow` (3881) — pill where
- `panelRow` (3882) — pill where
- `panelRow` (3893) — Select note ${n}
- `renderPanel` (3954) — Show the markers on the page
- `renderPanel` (3954) — Hide the markers on the page
- `renderPanel` (3954) — Show the markers
- `renderPanel` (3954) — Hide the markers
- `renderPanel` (3970) — under that filter
- `renderPanel` (3970) — : "Nothing matches that filter. Pick another one, or All."}</div>
- `renderPanel` (3978) — ${esc(sentence((dest.words.item || "note") + "s"))} with screenshots, under “Prototype review: ${esc(SITE)}” in your chosen ${esc(dest.words.container || "project")}.
- `renderPanel` (3979) — Notes stay in this browser until you make a report.
- `renderPanel` (3982) — >Clear sent</button>` :
- `summarize` (4101) — Summary copied to your clipboard.
- `summarize` (4103) — <span>Summary ready:</span> ${esc(r.text)}
- `sendBatch` (4189) — ); hintOnce("firstSend", { title: "Everything landed here", html:
- `reportNote` (4212) — }${it.version ? ` · written against ${esc(it.version)}` :
- `reportNote` (4217) — <img src="${esc(safeShot(it.screenshot))}" alt="">
- `reportHtml` (4264) — Plus Jakarta Sans
- `reportHtml` (4265) — }`} · ${stamp()}${prefs.reports.reporter ? ` · exported by ${esc(me?.name ||
- `reportHtml` (4266) — ><button id=
- `reportHtml` (4266) — >Save as PDF</button><button id=

## destinations/asana.js

- `oauthConnect` (48) — This build has no Asana app configured. Use a personal access token instead.
- `oauthConnect` (52) — ${config.oauthAuthorizeUrl}?${new URLSearchParams({ client_id: config.oauthClientId, redirect_uri, response_type: "code", state, code_challenge: challenge, code_challenge_method: "S256", })}
- `cancelled` (61) — Asana sign-in was closed before it finished.
- `cancelled` (80) — Asana said: ${detail}
- `cancelled` (82) — That sign-in did not come back the way it went out. Try again.
- `tagGid` (124) — This Asana account has no projects yet. Make one in Asana, then come back and press Refresh.
- `tagGid` (125) — Open Asana
- `tagGid` (128) — Copy a note for your admin
- `tagGid` (134) — Connect with Asana
- `tagGid` (137) — Connect with token
- `tagGid` (138) — Use a personal access token instead
- `tagGid` (139) — Asana personal access token
- `tagGid` (141) — Asana → your avatar → Settings → Apps → Developer apps → Create new token. Paste it once. It stays in your own browser.
- `tagGid` (143) — Connect with Asana
- `tagGid` (145) — OAuth is not configured yet — use a token.
- `tagGid` (207) — Prototype review: ${host}
- `tagGid` (218) — Live prototype: ${origin}\nOpened by ${reporter} via BMQ.\n\nEvery note from the team lands here as a subtask with a screenshot.

## offscreen.js

- `stopRecording` (137) — The recorder does not know how to handle "${msg.type}". This is a bug — reloading the extension is the fix.

## permission.html

- `(top level)` (7) — BMQ Plus Jakarta Sans
- `(top level)` (7) — Plus Jakarta Sans
- `(top level)` (7) — Segoe UI

## permission.js

- `(top level)` (4) — s own origin rather than the prototype
- `(top level)` (11) — Chrome refused. Open chrome://extensions → BMQ → Details → Site settings → Microphone and set it to Allow.
- `(top level)` (15) — No microphone found. Connect one, then press the button again.
- `(top level)` (16) — No microphone found. Connect one, then press the button again.
- `(top level)` (17) — Something else is using the microphone. Close it, then press the button again.
- `(top level)` (28) — Granted. You can close this tab and press the mic again.
- `(top level)` (36) — Chrome would not open the microphone${err?.name ?
- `(top level)` (36) — : ""}. Check that a microphone is plugged in and that this browser is allowed to use it, then press the button again.

## report.js

- `(top level)` (5) — <main style="max-width:820px;margin:0 auto;padding:64px 24px"> <h1 style="font:900 34px/40px var(--bmq-font);letter-spacing:-.03em;margin:0 0 8px">No report waiting</h1> <p style="font:400 16px/24px v
- `(top level)` (13) — :root{--bmq-font:"Plus Jakarta Sans",Inter,system-ui,-apple-system,"Segoe UI",Roboto,sans-serif} body{margin:0;background:#e8ebe6;color:#0e0f0c;font:16px/24px var(--bmq-font)}
- `(top level)` (19) — BMQ — no report waiting
- `(top level)` (41) — ${doc.title.replace(/[^a-z0-9]+/gi, "-").replace(/^-|-$/g, "").toLowerCase()}-${new Date().toISOString().slice(0, 10)}.html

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
- `openAiLike` (86) — Google Gemini
- `runProvider` (135) — Pick a provider first.
- `runProvider` (136) — Add your API key first.
- `runProvider` (143) — Could not reach ${spec.name}. Check your connection.
- `runProvider` (148) — ${spec.name} did not accept that key.
- `runProvider` (152) — ${spec.name} sent nothing back.
- `runProvider` (162) — ) throw new Error(
- `runProvider` (164) — Pick a provider first.
- `runProvider` (165) — ${spec.name} cannot listen. Pick a provider that does in Settings → Writing help.
- `runProvider` (166) — Add your API key first.
- `runProvider` (167) — Nothing was recorded.
- `runProvider` (174) — Could not reach ${spec.name}. Check your connection.
- `runProvider` (179) — ${spec.name} did not accept that key.
- `runProvider` (183) — Nothing was heard. Press the mic and speak again.
- `runProvider` (192) — BMQ asked its writing helper for something it does not do. This is a bug.
- `runProvider` (193) — Nothing to rewrite.
- `runProvider` (194) — ) throw new Error(
