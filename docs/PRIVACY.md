# Annot Privacy Policy

Last updated: September 29, 2026

Annot is a browser extension for reviewing live web pages: you click something,
write what should change, and hand the list over — as a PDF, or into a tracker
you have connected. There is no Annot server. Nothing you write leaves your
browser until you press Send.

In this version (0.2.0) there is no way to connect a tracker, so nothing leaves
your browser at all unless you switch Writing help on and press one of its
buttons. The rest of this page describes both, so it stays true when
connecting comes back.

**What Annot stores, and where.** Everything below is in your own browser, in
Chrome's extension storage, until you delete it or uninstall Annot.

- **Your annotations**, per site: what you wrote (the first line is the title, the
  rest the description), the labels and priority you picked, the element you
  clicked and the words it said at the time, where it sat on the page, the page
  URL and title, the device frame it was written in if you used one, your browser name and viewport size, your
  name, your profile picture if you set one, and when it was written, changed
  and sent.
- **Pictures**: the cropped screenshot Annot takes of what you clicked, a second
  one if you press Retake, and any image you paste into an annotation.
- **Your name and profile picture**, and your Asana account's name, email and
  workspaces once you connect.
- **Your credential for the destination** — a personal access token you pasted,
  or the tokens from signing in with Asana or Google. Notion's is an internal
  integration secret and ClickUp's is a personal API token, both pasted by you.
- **Your settings**, including the API key for Writing help if you turn it on.
- **Housekeeping**: which sites you switched review on for, which one-time
  hints you have already seen, and the last report you opened, so the report
  tab can render it.

Your name, picture, settings, credential and Asana account details are kept in
Chrome's *synced* storage, so they follow you to other computers you are signed
into Chrome on. Your annotations and screenshots are not synced: they stay on the
computer they were written on.

**"Everything reviewed here."** The clock in the panel lists every site you
have annotations for in this browser. It is not a separate record — it is read from
the annotations themselves, and clearing them clears it.

**What Annot sends, and to whom.** When you press Send, and only then, the
annotations in that batch go to the destination you connected, using your own
account there. Nothing is sent at any other time, and nothing is sent anywhere
else — except the two things below, which you have to switch on first.

- **Asana** (`app.asana.com`), into the project you chose: one task for the
  site, one subtask per annotation, your labels as Asana tags, and the
  screenshots attached.
- **Notion** (`api.notion.com`), into the page you chose: one page per
  prototype, one heading per annotation, and each screenshot uploaded into your
  own workspace with an image block pointing at it. Annot can only see the
  pages you have explicitly shared with your integration — that is Notion's own
  permission model, not a promise of ours.
- **ClickUp** (`api.clickup.com`), into the list you chose: one task for the
  site, one subtask per annotation, your labels as ClickUp tags, and the
  screenshots attached.
- **Google Docs** (`docs.googleapis.com` and `www.googleapis.com`), into the
  Drive folder you chose: one document per prototype, one heading per
  annotation, and each screenshot uploaded as a file in that same folder with
  the document linking to it. Annot asks for the narrow Drive permission
  (`drive.file`), which reaches only the files Annot itself created — it cannot
  see the rest of your Drive. Nothing is ever shared or made public: the
  document and the pictures are yours, visible to whoever you share them with
  and nobody else.

Which lines each annotation carries is yours to set, in Settings →
Annotations. A line switched off there is a line the destination never
receives — including the picture, which is simply not uploaded.

**Writing help, if you turn it on.** Annot can tidy one annotation or summarise your
annotations for a changelog. It is one switch in Settings, off unless you turn it on,
and it never runs without you pressing a button. It uses an API key you supply,
for a provider you choose: Anthropic, OpenAI, Google Gemini, Groq, Mistral,
Kimi (Moonshot) or DeepSeek. Pressing Tidy sends that one annotation's text to that
provider; pressing Summarize sends the titles and descriptions of the
annotations in your list. Your key is stored in your browser, is sent only to that provider,
is never shown back to the page, and is never written to a log or put in a URL.
Neither is your Asana credential. When a provider refuses a request, what it
said is shown and kept so you can see why — with your key taken out of it,
because some providers quote the credential they refused.

Each of the three is its own switch, so a key you added for Tidy does not also
put a microphone on your annotations unless you leave that one on. Switched off
means the feature is not there, not that it is there and greyed out.

**Dictation, if you use it.** There is a microphone on an annotation only when
you have given Annot an API key that can hear — OpenAI, Google Gemini, Groq and
Mistral can; Anthropic, Kimi and DeepSeek cannot. Without one there is no mic
and Annot never opens your microphone at all.

With one, pressing the mic records you. Chrome asks for microphone permission
once, in a tab of its own, when you switch Dictation on in Settings — not in
the middle of writing something. The recording is sent once to the provider
you already chose, which sends back the words. Annot does not keep the audio —
not on your machine, not anywhere — and nothing is recorded or sent until you
press the mic.

Your own computer's dictation works in an annotation whichever way that is set,
because it types wherever your cursor is. That is typing: it arrives in the
annotation like anything else, and Annot neither knows nor records that you
spoke it. Whatever your operating system does with that audio is between you
and it.

**Why Annot asks to read every site.** Review has to work on whatever URL your
prototype is at, so Annot asks for access to all sites. It does nothing on a site
until you switch review on there from the toolbar button, and it reads the page
only to find what you clicked and to take the screenshot.

**What Annot does not do.** No analytics, no tracking, no advertising, no
third-party scripts, and no servers of our own. The fonts Annot uses are bundled
with it, not fetched. We never see your annotations, screenshots, credentials or API
keys, because they never reach us.

**Removing your data.** Remove on an annotation deletes that one; ticking
annotations in the panel and pressing Remove deletes those, and both can be
undone for fifteen seconds. "Remove everything Annot has stored" under
Settings → Remove Data clears the lot at once, credentials included.
Uninstalling Annot also removes everything. (Once connecting a destination is
offered again, "Disconnect" in Settings → Connection removes that credential
on its own.)

**Contact.** Anything about this — a bug, a question, or a request to remove
something — goes through the form at
https://share.deftform.com/Qh67F5, which is the same one the extension links to
in Settings.
