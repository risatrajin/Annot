// A reviewer's avatar, generated from their name and nothing else.
//
// DiceBear's hosted API would be a third-party network call, and BMQ makes
// none: every request goes to the reviewer's own destination. Its npm build
// would be a bundled dependency, and this codebase has no bundler. So the same
// idea is done here in about thirty lines: hash the name, pick a glyph and a
// colour pair from the design system, draw an SVG. Same name, same avatar,
// forever, on every machine, offline.
//
// Colours come only from docs/DESIGN.md tokens, so a wall of avatars still
// reads as one brand rather than a bag of random hues. Sage is deliberately
// absent: it is the canvas colour, and an avatar in it has no visible edge.

(function (root) {
  const PALETTE = [
    { bg: "#0e0f0c", fg: "#9fe870" }, // ink / lime
    { bg: "#9fe870", fg: "#0e0f0c" }, // lime / ink
    { bg: "#163300", fg: "#9fe870" }, // ink-deep / lime
    { bg: "#e2f6d5", fg: "#163300" }, // lime pale / ink-deep
    { bg: "#c5edab", fg: "#0e0f0c" }, // lime neutral / ink
    { bg: "#ffc091", fg: "#0e0f0c" }, // accent orange / ink
    { bg: "#38c8ff", fg: "#0e0f0c" }, // accent cyan / ink
  ];

  /** FNV-1a: small, fast, and stable across browsers and versions. */
  function hash(text) {
    let h = 0x811c9dc5;
    for (let i = 0; i < text.length; i++) {
      h ^= text.charCodeAt(i);
      h = Math.imul(h, 0x01000193) >>> 0;
    }
    return h;
  }

  /** The one character drawn in the middle. */
  function glyph(name) {
    const first = String(name || "").trim().match(/[\p{L}\p{N}]/u);
    return first ? first[0].toUpperCase() : "?";
  }

  const escape = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

  /**
   * An inline SVG string, sized by whatever box it is dropped into.
   * `title` gives screen readers something better than a letter.
   */
  function avatarSvg(name) {
    const seed = hash(String(name || "").trim().toLowerCase());
    const { bg, fg } = PALETTE[seed % PALETTE.length];
    // Two silhouettes, so two people sharing a first letter still differ.
    const rounded = (seed >> 3) % 2 === 0;
    const shape = rounded
      ? `<rect x="0" y="0" width="40" height="40" rx="20" fill="${bg}"/>`
      : `<rect x="0" y="0" width="40" height="40" rx="12" fill="${bg}"/>`;
    return `<svg viewBox="0 0 40 40" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="${escape(name || "Reviewer")}" focusable="false">
      ${shape}
      <text x="20" y="21" fill="${fg}" font-family="Inter, system-ui, sans-serif" font-size="18" font-weight="700"
        text-anchor="middle" dominant-baseline="central">${escape(glyph(name))}</text>
    </svg>`;
  }

  root.BMQAvatar = { avatarSvg, glyph, hash };
})(typeof globalThis !== "undefined" ? globalThis : self);
