// A reviewer's avatar, drawn from their name and nothing else.
//
// The artwork is DiceBear's "Loops" style, vendored in loops.js under CC0.
// DiceBear's own runtime is not used: its HTTP API would be a third-party
// request and Annot makes none, and its npm build needs a bundler this codebase
// does not have. What is here is a renderer for the style definition — a
// canvas of elements, components that can nest and extend one another, and
// colour slots. Same name, same avatar, on every machine, offline.

(function (root) {
  const DEF = root.AnnotLoopsDefinition;

  /** FNV-1a: small, fast, and stable across browsers and versions. */
  function hash(text) {
    let h = 0x811c9dc5;
    for (let i = 0; i < text.length; i++) {
      h ^= text.charCodeAt(i);
      h = Math.imul(h, 0x01000193) >>> 0;
    }
    return h;
  }

  /** mulberry32: one seed, a stream of independent draws. */
  function rng(seed) {
    let a = seed >>> 0;
    return () => {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  const choose = (rand, list) => list[Math.floor(rand() * list.length)];

  // Duotone, from docs/DESIGN.md. The style ships twelve saturated backgrounds
  // and a black-or-white line, which would put a dozen accent colours into a
  // product whose whole rule is one. Every pair here is lime and ink, so an
  // avatar is two colours and the wall is one family — the variety comes from
  // the pattern rather than the hue.
  const DUOTONE = [
    { background: "#0e0f0c", line: "#9fe870" }, // ink / lime
    { background: "#163300", line: "#9fe870" }, // ink-deep / lime
    { background: "#054d28", line: "#c5edab" }, // positive-deep / lime neutral
    { background: "#9fe870", line: "#0e0f0c" }, // lime / ink
    { background: "#c5edab", line: "#163300" }, // lime neutral / ink-deep
    { background: "#e2f6d5", line: "#163300" }, // lime pale / ink-deep
  ];

  // ---- colour -------------------------------------------------------------
  const luminance = (hex) => {
    const [r, g, b] = [1, 3, 5]
      .map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
      .map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const contrast = (a, b) => {
    const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
    return (hi + 0.05) / (lo + 0.05);
  };

  /**
   * Resolves the colour slots. A duotone pair supplies whatever it names; any
   * slot it does not cover falls back to the style's own values, still
   * honouring a contrastTo constraint.
   */
  function pickColors(rand) {
    const pair = choose(rand, DUOTONE);
    const colors = {};
    const deferred = [];

    for (const [name, spec] of Object.entries(DEF.colors)) {
      if (pair[name]) colors[name] = pair[name];
      else if (spec.contrastTo) deferred.push([name, spec]);
      else colors[name] = choose(rand, spec.values);
    }
    // Resolved second: "the readable one against that background".
    for (const [name, spec] of deferred) {
      const against = colors[spec.contrastTo];
      colors[name] = against
        ? spec.values.reduce((best, v) => (contrast(v, against) > contrast(best, against) ? v : best))
        : choose(rand, spec.values);
    }
    return colors;
  }

  // ---- components ---------------------------------------------------------
  /** Follows `extends` to the component that actually holds the variants. */
  function definitionOf(name) {
    let c = DEF.components[name];
    const seen = new Set();
    while (c && c.extends && !seen.has(c.extends)) {
      seen.add(c.extends);
      c = DEF.components[c.extends];
    }
    return c;
  }

  /** Does a variant blend layers, rather than just drawing them? */
  function blends(variant) {
    const walk = (node) => /mix-blend-mode/.test(node?.attributes?.style || "") || (node?.children || []).some(walk);
    return (variant.elements || []).some(walk);
  }

  /**
   * One draw per component *name*, so tile02 turns independently of tile even
   * though they share artwork — which is the whole point of the grid.
   *
   * Two variants are ruled out where there is an alternative. The animation
   * ones, because an avatar in a toolbar should sit still. And any that blend
   * layers: Loops' default pattern lays an overlay pass over a plain one,
   * which mixes a third tone out of the two it was given, and the point here
   * is two.
   */
  function pickComponents(rand) {
    const picked = {};
    for (const name of Object.keys(DEF.components)) {
      const def = definitionOf(name);
      if (!def?.variants) continue;
      const names = Object.keys(def.variants);
      const flat = names.filter((n) => !blends(def.variants[n]));
      const usable = flat.length ? flat : names;
      const variant = names.includes("none") ? "none" : choose(rand, usable);
      let rotate = 0;
      if (def.rotate) {
        const { min = 0, max = 0, step = 1 } = def.rotate;
        const steps = Math.floor((max - min) / (step || 1)) + 1;
        rotate = min + Math.floor(rand() * steps) * (step || 1);
      }
      picked[name] = {
        variant,
        elements: def.variants[variant].elements || [],
        rotate,
        width: def.width,
        height: def.height,
      };
    }
    return picked;
  }

  // ---- rendering ----------------------------------------------------------
  const escapeText = (s) =>
    String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const attr = (k, v) => `${k}="${escapeText(v)}"`;

  function renderElement(node, colors, components, prefix) {
    if (node.type === "text") return escapeText(node.value ?? "");

    if (node.type === "component") {
      const c = components[node.name];
      if (!c) return "";
      const inner = c.elements.map((child) => renderElement(child, colors, components, prefix)).join("");
      const own = { ...(node.attributes || {}) };
      if (c.rotate) {
        // a turn of zero is a no-op, so it is left off
        // Turned about its own middle, so a rotated tile still tiles.
        const spin = `rotate(${c.rotate} ${(c.width || 0) / 2} ${(c.height || 0) / 2})`;
        own.transform = own.transform ? `${own.transform} ${spin}` : spin;
      }
      const wrap = Object.entries(own)
        .map(([k, v]) => attr(k, v))
        .join(" ");
      return `<g ${wrap}>${inner}</g>`;
    }

    const attrs = Object.entries(node.attributes || {})
      .map(([k, v]) => {
        if (v && typeof v === "object" && v.type === "color") return attr(k, colors[v.name]);
        // Ids are namespaced so two avatars in one document cannot collide.
        if (k === "id") return attr(k, `${prefix}${v}`);
        if (typeof v === "string" && v.includes("url(#"))
          return attr(k, v.replace(/url\(#([^)]+)\)/g, `url(#${prefix}$1)`));
        return attr(k, v);
      })
      .join(" ");
    const children = (node.children || []).map((c) => renderElement(c, colors, components, prefix)).join("");
    return children ? `<${node.name} ${attrs}>${children}</${node.name}>` : `<${node.name} ${attrs}/>`;
  }

  /**
   * An inline SVG string, sized by whatever box it is dropped into.
   * The name is the seed and the accessible label, never markup.
   */
  function avatarSvg(name) {
    const seed = String(name || "")
      .trim()
      .toLowerCase();
    const h = hash(seed);
    const rand = rng(h);

    const colors = pickColors(rand);
    const components = pickComponents(rand);
    const canvas = DEF.canvas;
    const prefix = `annot${h.toString(36)}-`;

    const base = Object.entries(DEF.attributes || {})
      .map(([k, v]) => attr(k, v))
      .join(" ");
    // The style paints no ground of its own — DiceBear applies the background
    // as an option — and its pattern blends against it, so it is drawn here.
    const ground = `<rect width="${canvas.width}" height="${canvas.height}" fill="${escapeText(colors.background)}"/>`;
    const body = canvas.elements.map((e) => renderElement(e, colors, components, prefix)).join("");

    return (
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${canvas.width} ${canvas.height}" ${base}` +
      ` role="img" aria-label="${escapeText(name || "Reviewer")}" focusable="false">${ground}${body}</svg>`
    );
  }

  /** What a name lands on. Handy for tests. */
  function pick(name) {
    const rand = rng(
      hash(
        String(name || "")
          .trim()
          .toLowerCase(),
      ),
    );
    const colors = pickColors(rand);
    const components = pickComponents(rand);
    return {
      background: colors.background,
      line: colors.line,
      // "default" lays an overlay pass over a plain one, so it draws each tile
      // twice; "alt" draws them once.
      pattern: components.pattern?.variant,
      rotations: Object.entries(components)
        .filter(([, c]) => c.width === 28)
        .map(([, c]) => c.rotate),
    };
  }

  root.AnnotAvatar = { avatarSvg, pick, hash };
})(typeof globalThis !== "undefined" ? globalThis : self);
