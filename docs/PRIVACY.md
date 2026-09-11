# BMQ Privacy Policy

Last updated: September 11, 2026

BMQ is a browser extension for reviewing live web pages: you click something,
write what should change, and send the list to Asana. There is no BMQ server.
Nothing you write leaves your browser until you press Send.

**What BMQ stores, and where.** Everything below is in your own browser, in
Chrome's extension storage, until you delete it or uninstall BMQ.

- **Your notes**, per site: what you wrote (the first line is the title, the
  rest the description), the labels and priority you picked, the element you
  clicked and the words it said at the time, where it sat on the page, the page
  URL and title, the build name you typed for that site, the device frame it
  was written in if you used one, your browser name and viewport size, your
  name, your profile picture if you set one, and when it was written, changed
  and sent.
- **Pictures**: the cropped screenshot BMQ takes of what you clicked, a second
  one if you press Retake, and any image you paste into a note.
- **Your name and profile picture**, and your Asana account's name, email and
  workspaces once you connect.
- **Your Asana credential** — a personal access token you pasted, or the tokens
  from signing in with Asana.
- **Your settings**, including the API key for Writing help if you turn it on.
- **Housekeeping**: which sites you switched review on for, which one-time
  hints you have already seen, and the last report you opened, so the report
  tab can render it.

Your name, picture, settings, credential and Asana account details are kept in
Chrome's *synced* storage, so they follow you to other computers you are signed
into Chrome on. Your notes and screenshots are not synced: they stay on the
computer they were written on.

**"Everything reviewed here."** The clock in the panel lists every site you
have notes for in this browser. It is not a separate record — it is read from
the notes themselves, and clearing the notes clears it.

**What BMQ sends, and to whom.** When you press Send, and only then, the notes
in that batch go to Asana (`app.asana.com`) using your own Asana account, into
the project you chose: one task for the site, one subtask per note, your labels
as Asana tags, and the screenshots attached. Nothing is sent at any other time,
and nothing is sent anywhere else — except the two things below, which you have
to switch on first.

**Writing help, if you turn it on.** BMQ can tidy one note or summarise your
notes for a changelog. It is one switch in Settings, off unless you turn it on,
and it never runs without you pressing a button. It uses an API key you supply,
for a provider you choose: Anthropic, OpenAI, Google Gemini, Groq, Mistral,
Kimi (Moonshot) or DeepSeek. Pressing Tidy sends that one note's text to that
provider; pressing Summarize sends the titles and descriptions of the notes in
your list. Your key is stored in your browser, is sent only to that provider,
is never shown back to the page, and is never written to a log or put in a URL.
Neither is your Asana credential.

**Dictation, if you use it.** What the microphone button does depends on
whether you have given BMQ an API key that can hear — OpenAI, Google Gemini,
Groq and Mistral can; Anthropic, Kimi and DeepSeek cannot.

- **With one**, pressing the mic records you. Chrome asks for microphone
  permission the first time, in a tab of its own. The recording is sent once to
  the provider you already chose, which sends back the words. BMQ does not keep
  the audio — not on your machine, not anywhere — and nothing is recorded or
  sent until you press the mic.
- **Without one**, BMQ never opens your microphone at all. The mic button only
  puts the cursor in the field and tells you which keys start your own
  computer's dictation. BMQ cannot read that setting from your machine, which
  is why Settings → Voice asks which shortcut you use. What your operating
  system then types is typing: it arrives in the note like anything else, and
  BMQ neither knows nor records that you spoke it. Whatever your OS does with
  that audio is between you and it.

**Why BMQ asks to read every site.** Review has to work on whatever URL your
prototype is at, so BMQ asks for access to all sites. It does nothing on a site
until you switch review on there from the toolbar button, and it reads the page
only to find what you clicked and to take the screenshot.

**What BMQ does not do.** No analytics, no tracking, no advertising, no
third-party scripts, and no servers of our own. The fonts BMQ uses are bundled
with it, not fetched. We never see your notes, screenshots, credentials or API
keys, because they never reach us.

**Removing your data.** "Clear list" (or "Clear sent") in the panel deletes
notes for a site. "Disconnect" in Settings → Destinations removes your Asana
credential. "Remove everything BMQ has stored" under Settings → This browser
clears the lot at once. Uninstalling BMQ also removes everything.

**Contact.** <!-- TODO before publishing: an address you are happy to make
public. The Chrome Web Store listing needs one, and it has to match this. -->
