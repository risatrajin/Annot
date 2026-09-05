// A reviewer's avatar, drawn from their name and nothing else.
//
// The artwork is DiceBear's "Glyphs" style, vendored in glyphs.js under CC BY
// 4.0 (see the attribution there). DiceBear's own runtime is not used: its
// HTTP API would be a third-party request and BMQ makes none, and its npm
// build needs a bundler this codebase does not have. What is here is a small
// renderer for the style definition, which is a closed little format — a
// canvas of elements, one "shape" component with 35 variants, and one colour
// slot. Same name, same avatar, on every machine, offline.

(function (root) {
  const DEF = root.BMQGlyphsDefinition;

  /** FNV-1a: small, fast, and stable across browsers and versions. */
  function hash(text) {
    let h = 0x811c9dc5;
    for (let i = 0; i < text.length; i++) {
      h ^= text.charCodeAt(i);
      h = Math.imul(h, 0x01000193) >>> 0;
    }
    return h;
  }

  const escapeText = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  // Attribute values from the definition are generated data, but they are still
  // interpolated into markup, so they get the same treatment as anything else.
  const attr = (k, v) => `${k}="${escapeText(v)}"`;

  /**
   * Renders one element of the definition. `colors` maps a colour slot name to
   * the hex chosen for this avatar; `components` resolves a component
   * reference (only "shape" exists today) to its chosen variant.
   */
  function renderElement(node, colors, components, prefix) {
    if (node.type === "component") {
      const variant = components[node.name];
      if (!variant) return "";
      const inner = variant.elements.map((c) => renderElement(c, colors, components, prefix)).join("");
      const wrap = Object.entries(node.attributes || {}).map(([k, v]) => attr(k, v)).join(" ");
      return `<g ${wrap}>${inner}</g>`;
    }

    const attrs = Object.entries(node.attributes || {})
      .map(([k, v]) => {
        if (v && typeof v === "object" && v.type === "color") return attr(k, colors[v.name]);
        // The definition's ids are fixed, so two avatars in one document would
        // collide on them. Namespace both the ids and the url(#…) that use them.
        if (k === "id") return attr(k, `${prefix}${v}`);
        if (typeof v === "string" && v.includes("url(#")) return attr(k, v.replace(/url\(#([^)]+)\)/g, `url(#${prefix}$1)`));
        return attr(k, v);
      })
      .join(" ");
    const children = (node.children || []).map((c) => renderElement(c, colors, components, prefix)).join("");
    return children ? `<${node.name} ${attrs}>${children}</${node.name}>` : `<${node.name} ${attrs}/>`;
  }

  /**
   * An inline SVG string, sized by whatever box it is dropped into.
   * The name is used as the seed and as the accessible label, never as markup.
   */
  // The style paints a white square under everything. On a light card that is
  // invisible; inside the bar's dark chip it reads as a white ring around the
  // glyph. Dropping it lets whatever is behind show through, and the tint that
  // sits above it still carries the colour.
  const isGround = (node) => node.name === "path" && node.attributes?.fill === "white";

  function avatarSvg(name, { ground = false } = {}) {
    const seed = String(name || "").trim().toLowerCase();
    const h = hash(seed);

    const palette = DEF.colors.glyph.values;
    const variants = Object.keys(DEF.components.shape.variants);
    // Two independent draws, so two people are unlikely to share both.
    const colors = { glyph: palette[h % palette.length] };
    const components = { shape: DEF.components.shape.variants[variants[(h >>> 8) % variants.length]] };

    const canvas = DEF.canvas;
    const base = Object.entries(DEF.attributes || {}).map(([k, v]) => attr(k, v)).join(" ");
    const prefix = `bmq${h.toString(36)}-`;
    // The <mask> is defined with a white rect too, and dropping that one would
    // mask the whole avatar away — only the drawing group is filtered.
    const keep = (nodes) => nodes.filter((n) => ground || !isGround(n));
    const strip = (node) => (node.name === "mask" || !node.children ? node : { ...node, children: keep(node.children).map(strip) });
    const body = keep(canvas.elements).map((e) => renderElement(strip(e), colors, components, prefix)).join("");

    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${canvas.width} ${canvas.height}" ${base}` +
      ` role="img" aria-label="${escapeText(name || "Reviewer")}" focusable="false">${body}</svg>`;
  }

  /** Which variant and colour a name lands on. Handy for tests. */
  const pick = (name) => {
    const h = hash(String(name || "").trim().toLowerCase());
    const variants = Object.keys(DEF.components.shape.variants);
    return { color: DEF.colors.glyph.values[h % DEF.colors.glyph.values.length], variant: variants[(h >>> 8) % variants.length] };
  };

  root.BMQAvatar = { avatarSvg, pick, hash };
})(typeof globalThis !== "undefined" ? globalThis : self);
