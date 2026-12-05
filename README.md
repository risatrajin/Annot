# Annot

Review a live prototype the way you would review a document. Switch Annot on,
hover the page and the section under the cursor lights up, click it and write
what should change. Every annotation lands in a list on the right with a
cropped screenshot of the thing it is about, and the whole review comes out as
one PDF.

It is a Chrome extension (Manifest V3) and nothing else. **There is no server,
no account to make, and no analytics.** What you write stays in your own
browser until you ask for it back.

<p>
  <img src="store/1-hover.png" width="420" alt="The section under the cursor, highlighted">
  <img src="store/3-list.png" width="420" alt="The annotations, in the panel beside the page">
</p>

## What it does

- **Point at anything.** The element under the cursor is outlined; one click
  opens a small card to write in. The screenshot is cropped to that element,
  with the rest of the page dimmed around it.
- **A list beside the page, not over it.** The panel pushes the page aside and
  the markers follow, so nothing is hidden behind it.
- **Every screen at once.** Fourteen real device sizes in real iframes — the
  page's own media queries answer the height, not just the width — and an
  annotation written in one remembers which device it was written on.
- **One PDF.** The report is the same page you read before pressing the button,
  on paper: cover, then every annotation with its picture. Save as HTML works
  too, as one self-contained file.
- **Your words, your keys.** Writing help (tidy an annotation, summarise a
  review, dictate instead of typing) is one switch, off by default, and runs on
  an API key you supply for a provider you pick. Nothing is sent without a
  press.
- **English and Bengali.**

Sending a review on to Asana, Google Docs, Notion or ClickUp is written and
tested, but not reachable in 0.2.0 — see the changelog for why.

## The screens

Eight screens, photographed from this build:
[docs/SCREENS.md](docs/SCREENS.md). The same pages are up at
<https://annot-screens.vercel.app>. Hover, the composer, the list, a note,
every device, the sheet, the report, and Settings.

## Try it

```bash
git clone <this repo> && cd annot
```

Open `chrome://extensions`, switch on **Developer mode**, press **Load
unpacked** and pick the `extension/` folder. Then open any page and click the
Annot icon in the toolbar (or `Alt+Shift+A`).

## Develop

```bash
npm install
npx playwright install chromium
npm test        # 429 end-to-end tests against a fake API
npm run check   # lint, format, i18n, unused assets, then the suite
npm run package # builds annot-<version>.zip for the store
```

`npm test` loads the real unpacked extension in Chromium and drives it the way
a reviewer does. `test/e2e/brutal/` is the adversarial pass: pages that rewrite
themselves, lie about coordinates, swallow every event, or are simply enormous
— and one where the page under review is the attacker.

## Where things are

| | |
| --- | --- |
| `extension/` | the extension itself — plain JS, no bundler, no framework |
| `extension/destinations/` | one adapter per destination; the core knows none of their APIs |
| `test/` | the Playwright suite, the fake APIs, and the brutal pass |
| `CLAUDE.md` | the full brief: architecture, every rule, and why each one is there |
| `docs/DESIGN.md` | the design tokens |
| `docs/PRIVACY.md` | the privacy policy, as published for the store |
| `docs/PUBLISHING.md` | Chrome Web Store steps (Bengali) |
| `docs/TESTING.md` | how the suite is put together |
| `docs/SMOKE.md` | the run that uses real accounts, and never runs in CI |

## Privacy

Annotations, screenshots and settings live in your browser's extension storage.
Nothing is uploaded to make the PDF. The only network calls Annot makes at all
are to the AI provider you chose, if you switched Writing help on, when you
press one of its buttons. [docs/PRIVACY.md](docs/PRIVACY.md) is the long
version. Security reports: [SECURITY.md](SECURITY.md).

## Credits

Type is [Inter](https://github.com/rsms/inter) by Rasmus Andersson and the
Inter Project Authors, bundled in `extension/fonts/` under the
[SIL Open Font License 1.1](extension/fonts/OFL-Inter.txt) so Annot never asks
Google for it.

Reviewer avatars use the **Loops** style from
[DiceBear](https://www.dicebear.com/styles/loops/), vendored in
`extension/loops.js` so Annot draws them offline. It is by DiceBear, released
under [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/).

The design language is [ElevenLabs'](docs/DESIGN.md), installed with
`npx getdesign@latest add elevenlabs`.

## Licence

[MIT](LICENSE) — © Risat Rajin.
