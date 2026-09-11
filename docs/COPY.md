# Annot copy

Every user-visible string, read out of the source by `npm run copy`.
285 strings, 11 files. Generated — do not edit.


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

- `send` (79) — Annot was reloaded. Refresh this page to carry on.
- `m` (101) — just now
- `sentence` (128) — Copy edit
- `providerName` (158) — your provider
- `providerName` (178) — place of interest sign
- `providerName` (179) — Right Command
- `providerName` (187) — ⌘ Right Command twice
- `providerName` (188) — Press Right Command twice, then speak. Text lands here.
- `providerName` (192) — ⌘ ⌘ Both Command keys
- `providerName` (193) — Press both Command keys, then speak. Text lands here.
- `providerName` (202) — Some other keys — I'll type them
- `dictationSwitch` (221) — System Settings → Keyboard → Dictation
- `dictationSwitch` (222) — your keyboard settings
- `shortcutId` (239) — s own, or the reviewer
- `keys` (246) — Start your system's dictation, then speak. Text lands here.
- `keys` (253) — Press ${keys}, then speak. Text lands here.
- `openDictation` (295) — your Mac
- `openDictation` (295) — your system
- `openDictation` (296) — Picking here does not change ${whose} — it only tells Annot what to remind you of. The real switch is ${dictationSwitch()}, which is also where dictation is turned on in the first place.
- `openDictation` (308) — <option value="${id}"${shortcutId() === id ? " selected" : ""}>${esc(SHORTCUTS[id].name)}</option>
- `redraw` (411) — your tool
- `avatarFor` (439) — <img src="${esc(safeShot(uploaded))}" alt="${esc(name || "Reviewer")}" width="100" height="100">
- `load` (468) — This browser would not read the annotations for this site: ${err.message}
- `commit` (516) — This browser would not save the annotation: ${err.message}
- `saveVersion` (572) — Chrome would not save the version: ${err.message}
- `build` (601) — s icons swapped ends, the panel
- `build` (603) — s own text is English wherever the page
- `build` (604) — s locale, never the page
- `panelWidth` (656) — s edge, or the panel
- `panelWidth` (673) — Clear list
- `placeBar` (730) — and Pixel 8
- `placeBar` (731) — iPhone 16 Pro Max
- `placeBar` (731) — the widest phone
- `placeBar` (732) — Pixel 9 Pro XL
- `placeBar` (733) — the narrowest screen there is
- `placeBar` (734) — a tablet in a pocket
- `placeBar` (735) — iPad mini
- `placeBar` (736) — iPad Air
- `placeBar` (736) — portrait tablet
- `placeBar` (737) — iPad Pro 13"
- `placeBar` (737) — where a desktop layout starts
- `openWall` (935) — Turn every device on its side
- `openWall` (936) — Scrolling one frame scrolls the rest
- `icon` (1281) — tail left
- `icon` (1284) — lab off
- `icon` (1286) — lab on
- `icon` (1294) — tail right
- `paintBar` (1342) — ${n} annotation${n === 1 ? "" : "s"} — open the list
- `leave` (1537) — already set up
- `askWhoIsReviewing` (1566) — Your avatar
- `cropToCircle` (1594) — That file could not be read. Pick a JPEG or a PNG.
- `cropToCircle` (1597) — That file is not an image.
- `savePrefs` (1623) — That setting did not save${r?.error ?
- `savePrefs` (1623) — : ", and Chrome did not say why"}. Try it again.
- `switchRow` (1637) — fine left
- `openHistory` (1706) — }, most recently worked on first.` :
- `openSettings` (1750) — box wide
- `openSettings` (1757) — av big
- `openSettings` (1761) — fine left
- `openSettings` (1772) — Use my own API key
- `openSettings` (1772) — One key, three things: Tidy under a note, Summarize for changelog in the panel, and the mic that turns speech into text. Nothing is sent until you press one of them.
- `openSettings` (1775) — <option value="${esc(p.id)}"${w.provider === p.id ? " selected" : ""}>${esc(p.name)}</option>
- `openSettings` (1779) — ${esc(providerName())} takes no audio, so the mic falls back to your system's own dictation — pick another provider to record into a note.
- `openSettings` (1779) — A recording goes the same way, once, and is kept by nobody here.
- `openSettings` (1786) — <option value="${id}"${shortcutId() === id ? " selected" : ""}>${esc(SHORTCUTS[id].name)}</option>
- `openSettings` (1791) — your Mac
- `openSettings` (1791) — your system
- `openSettings` (1801) — Send to ${dest.name} automatically
- `openSettings` (1801) — When you make a report, anything not sent yet goes too.
- `openSettings` (1806) — fine left
- `openSettings` (1816) — <option value="${c.id}"${rp.crop === c.id ? " selected" : ""}>${esc(c.name)}</option>
- `openSettings` (1819) — }>A4</option><option value=
- `openSettings` (1820) — Include screenshots
- `openSettings` (1821) — Include the reporter's name
- `openSettings` (1827) — fine about
- `openSettings` (1827) — } — made by Risat Rajin. <a href=
- `openSettings` (1848) — , and Chrome did not say why
- `openSettings` (1928) — , and Chrome did not say why
- `paintLabels` (1980) — chip set
- `openConnect` (2026) — >✕</button><div id=
- `paintPlace` (2133) — outcome hide
- `paintPlace` (2142) — fine warn
- `paintList` (2160) — There is nothing to send to yet.
- `paintList` (2161) — <a href="${esc(help.url)}" target="_blank" rel="noreferrer">${esc(help.linkLabel || "Open it")} ↗</a>
- `openLightbox` (2707) — The picture before this one
- `openLightbox` (2708) — The next picture
- `open` (2882) — opt line
- `icon` (3013) — Move this annotation
- `icon` (3013) — Drag to move${element ? ` · on ${esc(element)}` :
- `icon` (3024) — >Annot cannot see inside an embedded page: this annotation is about the frame itself.${safeUrl(embedded) ? ` <a href=
- `icon` (3024) — >Open it in its own tab</a>.` :
- `icon` (3029) — Something written before
- `icon` (3029) — Something written before
- `splitNote` (3043) — Spacing is off
- `splitNote` (3043) — Copy is unclear
- `shrinkPasted` (3071) — That picture could not be read. Copy it again, or paste a JPEG or a PNG.
- `shrinkPasted` (3074) — That is not a picture.
- `paint` (3116) — Picture added to this annotation.
- `paint` (3119) — fine warn
- `paint` (3126) — Point at it
- `pointHere` (3163) — Annotation #${numberOf(now || it)} now points at ${element}.
- `openComposer` (3169) — marker active
- `openComposer` (3177) — card compose
- `leave` (3217) — Discard this annotation?
- `leave` (3219) — Keep writing
- `submit` (3226) — this is the note
- `submit` (3234) — Say what should change, and this is an annotation.
- `submit` (3241) — add this note or cancel it first
- `submit` (3293) — Added, but Chrome would not give a picture of this tab. Open the annotation and press Retake screenshot.
- `submit` (3296) — Added. Send when the list is done.
- `submit` (3296) — Added. Make the report when the list is done.
- `wireTidy` (3335) — fine warn
- `say` (3393) — fine keys
- `say` (3398) — link inline
- `say` (3398) — Not these keys?
- `say` (3413) — mic tool
- `paintMic` (3422) — Stop and write it down
- `paintMic` (3424) — Writing down what you said
- `paintMic` (3427) — How to dictate
- `trouble` (3452) — fine warn
- `record` (3487) — fine live
- `record` (3488) — Listening… press the mic again to stop.
- `record` (3493) — Another annotation is already recording. Finish that one first.
- `record` (3496) — Annot opened a tab to ask for the microphone. Allow it there, then press the mic again — it is asked once, and never again on any site.
- `record` (3500) — Annot does not have the microphone. Open brave://extensions or chrome://extensions → Annot → Details → Site settings → Microphone, set it to Allow, then press the mic again.
- `record` (3502) — Could not open the microphone${r?.name ?
- `transcribeIt` (3510) — fine live
- `transcribeIt` (3511) — Writing down what you said…
- `transcribeIt` (3522) — Written down as far as the annotation has room for.
- `transcribeIt` (3525) — Nothing was recorded. Press the mic and speak again.
- `transcribeIt` (3526) — That recording is no longer there. Press the mic and speak again.
- `transcribeIt` (3527) — ${providerName()} could not write that down. Say it again, or type it.
- `mine` (3609) — With context
- `mine` (3619) — Just the element
- `mine` (3620) — With some page around it
- `mine` (3621) — The whole screen
- `undoRemove` (3772) — Put back.
- `shot` (3818) — Remove this annotation
- `shot` (3819) — Edit this annotation
- `shot` (3820) — Copy reference
- `shot` (3822) — Retake again
- `list` (3919) — ${list.length} in this browser
- `showBubble` (4247) — marks // it done, and
- `paintTour` (4313) — Got it
- `paintTour` (4314) — : `<button type=
- `renderFrameMarks` (4512) — ${it.title} — approximate: this element is not on ${label} any more
- `renderFrames` (4542) — noopener noreferrer
- `renderFrames` (4548) — Annot cannot see inside an embedded page. Click to annotate the frame itself.
- `markTitle` (4597) — ${it.title} — found by its wording, not by the selector it was written with
- `markTitle` (4598) — ${it.title} — approximate: this element is not on the screen any more
- `renderMarkers` (4639) — ${sp.notes.length} annotations here: ${sp.notes.map((n) =>
- `openPileHere` (4657) — card pile
- `filters` (4686) — Not sent
- `asked` (4718) — As written
- `asked` (4720) — As written
- `asked` (4721) — By priority
- `asked` (4722) — By screen
- `asked` (4723) — By version
- `versionsHere` (4740) — as written
- `groupOf` (4744) — No priority
- `groupOf` (4748) — No version
- `ordered` (4768) — nice to have
- `bulkLabel` (4798) — s label tile: its first label
- `first` (4805) — <img src="${esc(iconUrl(icon))}" alt="">
- `first` (4808) — Label annotation ${n}
- `first` (4810) — Annotation ${n} is labelled ${it.labels[0]} — change it
- `first` (4811) — Annotation ${n} is labelled ${it.labels.join(", ")} — change them
- `panelRow` (4944) — pill where
- `panelRow` (4945) — pill where
- `panelRow` (4958) — Select annotation ${n}
- `renderPanel` (5032) — Show the markers on the page
- `renderPanel` (5032) — Hide the markers on the page
- `renderPanel` (5032) — Show the markers
- `renderPanel` (5032) — Hide the markers
- `renderPanel` (5061) — under that filter
- `renderPanel` (5061) — : "Nothing matches that filter. Pick another one, or All." }</span></div>
- `renderPanel` (5072) — ${esc(sentence((dest.words.item || "note") + "s"))} with screenshots, under “Prototype review: ${esc(SITE)}” in your chosen ${esc(dest.words.container || "project")}.
- `renderPanel` (5073) — Annotations stay in this browser until you make a report.
- `renderPanel` (5142) — Markers hidden. The notes are still here.
- `renderPanel` (5142) — Markers back.
- `makeReport` (5216) — Report opened, and ${pending} note${pending === 1 ? "" : "s"} sent to ${dest.name}.
- `summarize` (5224) — Writing the summary…
- `summarize` (5231) — Summary copied to your clipboard.
- `summarize` (5233) — <span>Summary ready:</span> ${esc(r.text)}
- `sendBatch` (5336) — , ); hintOnce("firstSend", { title: "Everything landed here", html:
- `reportNote` (5367) — }${it.version ? ` · written against ${esc(it.version)}` :
- `reportNote` (5374) — <img src="${esc(safeShot(it.screenshot))}" alt="">
- `reportHtml` (5427) — }`} · ${stamp()}${prefs.reports.reporter ? ` · exported by ${esc(me?.name ||
- `reportHtml` (5428) — ><button id=
- `reportHtml` (5428) — >Save as PDF</button><button id=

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
