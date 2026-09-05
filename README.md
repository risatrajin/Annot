# BMQ

Prototype review for teams: click anything on a live page, write what should change, send the batch to Asana with screenshots. Chrome extension, no backend.

- `extension/` — working starter (Manifest V3)
- `CLAUDE.md` — brief for Claude Code: architecture, rules, production task list
- `docs/DESIGN.md` — design tokens (Wise design language via getdesign)
- `docs/PUBLISHING.md` — Chrome Web Store steps (Bengali)
- `docs/TESTING.md` — how to test against a fake Asana
- `docs/PRIVACY.md` — privacy policy for the store listing

Load `extension/` unpacked at `chrome://extensions` to try it now.

## Credits

Type is [Plus Jakarta Sans](https://github.com/tokotype/PlusJakartaSans) by Tokotype,
bundled in `extension/fonts/` under the [SIL Open Font License 1.1](extension/fonts/OFL.txt)
so BMQ never asks Google for it.

Reviewer avatars use the **Glyphs** style from [DiceBear](https://www.dicebear.com/styles/glyphs/),
vendored in `extension/glyphs.js` so BMQ draws them offline. It is a remix of
[Abstract Avatars for All Creative Profile Use](https://www.figma.com/community/file/1249154526125777853)
by [Matt Houser](https://x.com/mattkhouser), licensed under
[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
