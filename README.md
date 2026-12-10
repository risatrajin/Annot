# Annot

Review a live prototype the way you would review a document.

Switch Annot on, hover the page — the section under the cursor lights up —
click it and write what should change. Every annotation lands in a list beside
the page with a cropped screenshot of the thing it is about. When you are done,
one button hands the whole review back as a PDF.

It is a Chrome extension (Manifest V3) and nothing else. **No server, no
account, no analytics.** What you write stays in your browser until you ask for
it back.

### How it works

<table>
  <tr>
    <td width="50%" valign="top">
      <img src="preview/readme/01-note.jpg" alt="Click something on a live site and leave a note">
      <p><b>1 · Click anything</b><br>Hover lights up the section. One click opens a note on that spot.</p>
    </td>
    <td width="50%" valign="top">
      <img src="preview/readme/02-phones.jpg" alt="Same page open on real phone sizes">
      <p><b>2 · Check every screen</b><br>Open real phone sizes. A note remembers which device it was on.</p>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src="preview/readme/03-list.jpg" alt="Notes listed beside the page">
      <p><b>3 · List beside the page</b><br>Every note sits in a panel next to the prototype — nothing hidden underneath.</p>
    </td>
    <td width="50%" valign="top">
      <img src="preview/readme/04-pdf.jpg" alt="The review as one PDF">
      <p><b>4 · Hand over one PDF</b><br>Cover, then every note with its picture. Or save as one HTML file.</p>
    </td>
  </tr>
</table>

More screens: [docs/SCREENS.md](docs/SCREENS.md) · [annot-screens.vercel.app](https://annot-screens.vercel.app)

## What it does

- **Point at anything.** The element under the cursor is outlined. One click
  opens a small card. The screenshot is cropped to that element, with the rest
  of the page dimmed around it.
- **A list beside the page, not over it.** The panel pushes the page aside and
  the markers follow, so nothing is hidden behind it.
- **Every screen at once.** Fourteen real device sizes in real iframes — the
  page’s own media queries answer the height, not just the width — and a note
  written in one remembers which device it was on.
- **One PDF.** Cover, then every annotation with its picture. Save as HTML
  works too, as one self-contained file.
- **Your words, your keys.** Writing help (tidy, summarise, dictate) is one
  switch, off by default, and runs on an API key you supply. Nothing is sent
  without a press.
- **English and Bengali.**

Sending a review on to Asana, Google Docs, Notion or ClickUp is built and
tested end to end, but not offered in the UI in **0.2.0** — reports first. See
[CHANGELOG.md](CHANGELOG.md).

## Install (unpacked)

1. Clone the repo:

   ```bash
   git clone https://github.com/risatrajin/annot.git
   cd annot
   ```

2. Open `chrome://extensions`, turn on **Developer mode**, press **Load
   unpacked**, and pick the **`extension/`** folder — not the repo root.
3. Open any page and click the Annot icon in the toolbar (or press
   `Alt+Shift+A`).

Chrome, Edge, Brave, and other Chromium browsers all work the same way for
Load unpacked. The suite itself runs in Playwright’s Chromium.

## Develop

```bash
npm install
npx playwright install chromium
npm test        # end-to-end against fake destination APIs
npm run check   # lint, format, i18n, unused assets, then the suite
npm run package # builds annot-<version>.zip for the Chrome Web Store
```

`npm test` loads the real unpacked extension and drives it the way a reviewer
does. `test/e2e/brutal/` is the adversarial pass: pages that rewrite themselves,
lie about coordinates, swallow events, or are simply enormous — and one where
the page under review is the attacker.

Real accounts (optional): [docs/SMOKE.md](docs/SMOKE.md).

## Where things are

| Path | What it is |
| --- | --- |
| `extension/` | The extension — plain JS, no bundler, no framework |
| `extension/destinations/` | One adapter per destination; the core knows none of their APIs |
| `preview/` | The screen gallery site (also on Vercel) |
| `test/` | Playwright suite, fake APIs, and the brutal pass |
| `CLAUDE.md` | Full brief: architecture, every rule, and why |
| `docs/DESIGN.md` | Design tokens |
| `docs/PRIVACY.md` | Privacy policy, as published for the store |
| `docs/PUBLISHING.md` | Chrome Web Store steps |
| `docs/TESTING.md` | How the suite is put together |
| `docs/SMOKE.md` | Real-account smoke run (never in CI) |
| `docs/HANDOFF-CURSOR.md` | Handoff for continuing the work in Cursor |

## Privacy

Annotations, screenshots and settings live in your browser’s extension storage.
Nothing is uploaded to make the PDF. The only network calls Annot makes are to
the AI provider you chose — if you switched Writing help on — when you press
one of its buttons.

[docs/PRIVACY.md](docs/PRIVACY.md) is the long version. Security reports:
[SECURITY.md](SECURITY.md).

## Credits

Type is [Inter](https://github.com/rsms/inter) by Rasmus Andersson and the
Inter Project Authors, bundled in `extension/fonts/` under the
[SIL Open Font License 1.1](extension/fonts/OFL-Inter.txt).

Reviewer avatars use the **Loops** style from
[DiceBear](https://www.dicebear.com/styles/loops/), vendored in
`extension/loops.js` so Annot draws them offline ([CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/)).

The design language is [ElevenLabs’](docs/DESIGN.md), installed with
`npx getdesign@latest add elevenlabs`.

## Licence

[MIT](LICENSE) — © Risat Rajin.
