// Anchoring: how a note finds the thing it was written about, again.
//
// A selector first, because that is exact while it still matches. The words the
// element said when the note was written, because a prototype is renamed and
// re-nested between builds but the wording on a button is the reason the note
// exists. And the box it had, because a page that shows the same screen five
// times answers one selector with five elements, and only the geometry says
// which of them the reviewer was looking at.
//
// None of it touches the overlay's state: it takes a note and a document and
// answers with an element. That is why it can live here rather than in the
// middle of content.js, and why anchor.spec.mjs can be about this alone.
(function (root) {
  /** Every word a reviewer reads out of this file. See `t` in content.js. */
  const t = (key, ...subs) => {
    try {
      return chrome.i18n.getMessage(key, subs.length ? subs.map(String) : undefined) || key;
    } catch {
      // The extension was reloaded out from under this page: no runtime to
      // ask, and a key on screen beats a blank.
      return key;
    }
  };

  ("use strict");

  // What the element said when the note was written. It is what finds the
  // element again when the selector no longer does: a page is renamed and
  // re-nested between builds, but the words on a button are the reason the
  // note exists, so they are the last thing to change. Capped, because this
  // is a name for the element and not a copy of the page.
  const textOf = (n) => {
    const said = n.innerText || n.alt || n.getAttribute?.("aria-label") || n.value || "";
    return String(said).trim().replace(/\s+/g, " ").slice(0, 120);
  };

  // What an element can be named by, in the order they are trusted: an id
  // first, then whatever a test or a screen reader is given to find it with.
  const STABLE = ["data-testid", "data-test-id", "data-test", "data-qa", "aria-label", "name"];

  /** `tag[attr="value"]`, with the value quoted so a quote inside cannot end it. */
  const attrSel = (tag, a, v) => `${tag}[${a}="${String(v).replace(/["\\]/g, "\\$&")}"]`;

  /**
   * A selector that finds this element again on the next load — and finds only
   * it. A device-preview page shows the same screen five times over, so a path
   * that stops as soon as it looks specific enough matches all five copies and
   * the marker goes to whichever one comes first in the document. The walk
   * carries on up until exactly one element in the document answers.
   *
   * It stops at anything without a parent: an element that is not inside the
   * body — a sibling of it, or a subtree that has been moved — walks up to
   * <html>, whose parentElement is null, and reading its parent's children is
   * what used to throw and swallow the click with it.
   */
  function selectorFor(n, doc = document) {
    const one = (sel) => {
      try {
        return doc.querySelectorAll(sel).length === 1;
      } catch {
        return false;
      }
    };
    // What names this node on its own — but only when it is the only one
    // wearing it. Five copies of a screen have five of each data-testid.
    const named = (node) => {
      const tag = node.tagName?.toLowerCase();
      if (!tag) return null;
      if (node.id && one("#" + CSS.escape(node.id))) return "#" + CSS.escape(node.id);
      for (const a of STABLE) {
        const v = node.getAttribute?.(a);
        if (v && one(attrSel(tag, a, v))) return attrSel(tag, a, v);
      }
      return null;
    };
    const own = named(n);
    if (own) return own;

    // Two passes up the tree. nth-of-type is the readable one; a full
    // nth-child path is the one that cannot fail to tell two copies apart.
    let best = "";
    for (const everyStep of [false, true]) {
      const parts = [];
      let node = n;
      while (node?.parentElement && node !== doc.documentElement && parts.length < 12) {
        // A named ancestor ends the walk: everything under it is spelled out.
        const anchor = node === n ? null : named(node);
        if (anchor) {
          parts.unshift(anchor);
          best = parts.join(" > ");
          if (one(best)) return best;
          break;
        }
        let part = node.tagName.toLowerCase();
        const sibs = [...node.parentElement.children];
        const same = sibs.filter((c) => c.tagName === node.tagName);
        if (everyStep && sibs.length > 1) part += `:nth-child(${sibs.indexOf(node) + 1})`;
        else if (same.length > 1) part += `:nth-of-type(${same.indexOf(node) + 1})`;
        parts.unshift(part);
        best = parts.join(" > ");
        if (one(best)) return best;
        node = node.parentElement;
      }
    }
    // Nothing that picks out one element: the note keeps its coordinates and
    // the box it was written on, and its marker will say it is approximate.
    return best || (n.tagName ? n.tagName.toLowerCase() : "");
  }

  // The element a note was written on, by reference, for as long as this tab
  // is the one it was written in. A selector is for finding it again after a
  // reload; asking it again in the same session is how a marker ends up on a
  // different copy of the same card.
  const clicked = new Map();

  /** The box the element had when the note was written, in page coordinates. */
  function writtenRect(it) {
    if (!it.abs_w && !it.abs_h) return null;
    return {
      left: it.abs_x - it.abs_w * (it.rel_x ?? 0.5),
      top: it.abs_y - it.abs_h * (it.rel_y ?? 0.5),
      w: it.abs_w || 0,
      h: it.abs_h || 0,
    };
  }

  /**
   * The element a note points at. In this session that is the one that was
   * clicked, kept by reference. After a reload the selector is asked, and on a
   * page that repeats a screen it can still answer with several — then the one
   * whose box is closest to the box the note recorded is the copy the reviewer
   * was looking at. `sure` is false when nothing was found, or when several
   * were and the note is too old to have recorded a box to choose by.
   */
  function nodeFor(it, doc = document) {
    const live = clicked.get(it.id)?.deref?.();
    if (live?.isConnected && live.ownerDocument === doc) return { node: live, sure: true };

    let all = [];
    try {
      all = it.selector ? [...doc.querySelectorAll(it.selector)] : [];
    } catch {
      all = [];
    }
    const box = (n) => n.getBoundingClientRect();
    all = all.filter((n) => {
      const r = box(n);
      return r.width || r.height;
    });
    if (!all.length) return { node: null, sure: false };
    if (all.length === 1) return { node: all[0], sure: true };

    const want = writtenRect(it);
    if (!want) return { node: all[0], sure: false };
    const win = doc.defaultView || window;
    const sx = win.scrollX || 0,
      sy = win.scrollY || 0;
    const far = (n) => {
      const r = box(n);
      return (
        Math.abs(r.left + sx - want.left) +
        Math.abs(r.top + sy - want.top) +
        Math.abs(r.width - want.w) +
        Math.abs(r.height - want.h)
      );
    };
    return { node: all.reduce((a, b) => (far(b) < far(a) ? b : a)), sure: true };
  }
  /**
   * The element a note was written on, found by what it said rather than by
   * where it sits. Only ever one: two elements saying the same thing is not a
   * way to tell them apart, and putting the marker on the wrong one of them
   * is worse than admitting the element is gone.
   */
  function findByText(it, doc = document) {
    if (!it.anchorText || !it.tag) return null;
    let hit = null;
    for (const n of doc.getElementsByTagName(it.tag)) {
      if (textOf(n) !== it.anchorText) continue;
      if (hit) return null;
      hit = n;
    }
    if (!hit) return null;
    const r = hit.getBoundingClientRect();
    return r.width || r.height ? hit : null;
  }

  // Why a marker is where it is. "selector" is the element itself; "text" is
  // an element that says what this one said, which is a good guess and still
  // a guess; "where" is the coordinates it was written at, and nothing more.
  const ANCHOR_WHY = { text: t("anchorByText"), where: t("anchorWhere") };

  // Handed over at the bottom, after everything it names exists. A const read
  // before its declaration is a temporal dead zone, and that is exactly how an
  // earlier split of this codebase broke.
  root.AnnotAnchor = { textOf, STABLE, attrSel, selectorFor, clicked, writtenRect, nodeFor, findByText, ANCHOR_WHY };
})(globalThis);
