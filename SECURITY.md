# Security

Annot is a browser extension that reads the page you are reviewing, takes
screenshots of it, and holds an API key if you switched Writing help on. Those
are worth reporting bugs about.

## Reporting

Report anything you find through <https://share.deftform.com/Qh67F5>, which is
the same form the extension links to in Settings. **Please do not open a public
issue for a vulnerability.** Say what you found, which version, and what a page
would have to do to trigger it. I will answer, and I will say in the changelog
what was fixed.

Supported: the latest released version. There is no backport branch.

## What the threat model is

The page being reviewed is **not trusted**. A prototype can be anyone's, it can
be hostile, and Annot copies things out of it without asking — the page title,
the words its elements say, the address it is at, and a picture of it. So:

- Everything a page wrote goes through `esc()` before it reaches markup, a
  class name comes from a fixed list and never from a label, a URL Annot offers
  as a link goes through `safeUrl()` (http/https only), and a picture goes
  through `safeShot()` (an image data URL only). The report is an extension
  page, so markup that got through there would run with the extension's
  privileges. `test/e2e/brutal/poisoned.spec.mjs` is the pass where the page
  under review is the attacker.
- The overlay is a **closed** shadow root in production.
- The service worker and the offscreen document both refuse any message whose
  sender is not Annot itself.
- A page can remove `#annot-host` from its own DOM and make the overlay go
  away. That is not a vulnerability — it is a page refusing to be annotated,
  and there is no way to stop it from a content script.

## What leaves your browser

In 0.2.0, **only** the two calls in `extension/writing.js`, to the one AI
provider you picked, when you press Tidy, Summarize or the mic. Nothing else
makes a network request. Sending a review on to a project tool is written but
not reachable in this build.

Your API key is read in `writing.js` and nowhere else, is never returned to the
overlay, never logged, never put in a URL, and is stripped out of whatever the
provider says back (`hideKey`) before it is shown or stored.

## What is out of scope

- A page preventing Annot from working on it (see above).
- Anything that needs the reviewer to install a malicious extension alongside
  Annot, or to paste an attacker's API key.
- The private key that pins the extension id is not in this repo, and never
  will be (`.gitignore` has `*.pem`).
