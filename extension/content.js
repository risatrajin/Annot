// BMQ content script. Sleeps until this origin is switched on from the popup.
(() => {
  if (window.__bmq) return;
  window.__bmq = true;

  const LABELS = ["Bug", "Design", "Copy", "Question", "Idea"];
  // Set by demo/practice.js when the overlay runs inside the onboarding iframe:
  // same hover, same composer, same panel, but Send previews the batch instead
  // of sending it, and practice notes are kept well away from real ones.
  const PRACTICE = window.__bmqPractice || null;
  const SITE = PRACTICE?.site || location.hostname;
  const KEY = PRACTICE ? "bmqPracticeNotes" : "notes:" + location.origin;
  const send = (msg) => chrome.runtime.sendMessage(msg);
  const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const initials = (n) => (n || "?").trim().split(/\s+/).map((w) => w[0]).join("").slice(0, 2).toUpperCase();
  const when = (ts) => { const m = (Date.now() - ts) / 6e4; return m < 1 ? "just now" : m < 60 ? `${Math.round(m)}m ago` : m < 1440 ? `${Math.round(m / 60)}h ago` : new Date(ts).toLocaleDateString(); };
  const stamp = () => new Date().toISOString().slice(0, 10);
  const sentence = (s) => String(s || "").charAt(0).toUpperCase() + String(s || "").slice(1);

  let root = null, ui = {}, me = null, items = [], review = true, card = null, ghost = null, panelOpen = false;
  // Where notes go. Filled from background.js so the copy names the reviewer's
  // actual destination instead of hard-coding one.
  let dest = { name: "your destination", words: { container: "project", item: "note" } };
  // Per-note send state that only matters while a batch is in flight.
  // Anything worth keeping (sent, lastError) lives on the note itself.
  let sending = false;
  let hint = null; // { html, error } — survives panel re-renders while sending
  // A tool is connected and a place was chosen. Without it, BMQ makes reports
  // and never mentions sending.
  let linked = false;
  const liveStatus = new Map();

  const css = `
    :host { all: initial; }
    * { box-sizing: border-box; font-family: Inter, -apple-system, "Segoe UI", Roboto, sans-serif; }
    button { cursor: pointer; }
    .layer { position: absolute; top: 0; left: 0; width: 0; height: 0; z-index: 2147483000; }
    .hover { position: absolute; border: 2px solid #0e0f0c; border-radius: 6px; background: rgba(159,232,112,.14); pointer-events: none; z-index: 2147483000; }
    .hover .tag { position: absolute; left: -2px; top: -26px; background: #0e0f0c; color: #9fe870; font: 600 12px/16px Inter, sans-serif; padding: 4px 10px; border-radius: 999px; white-space: nowrap; }
    .hover.low .tag { top: auto; bottom: -26px; }
    .marker { position: absolute; width: 30px; height: 30px; margin: -15px 0 0 -15px; border-radius: 50%; background: #0e0f0c; color: #9fe870; border: 2px solid #fff;
      box-shadow: 0 2px 10px rgba(14,15,12,.35); display: grid; place-items: center; font: 700 13px/1 Inter, sans-serif; z-index: 2147483001; }
    .marker.sent { background: #9fe870; color: #0e0f0c; }
    .marker:hover, .marker.active { transform: scale(1.12); }
    .card { position: absolute; z-index: 2147483003; width: 340px; background: #fff; color: #0e0f0c; border-radius: 24px; box-shadow: 0 16px 48px rgba(14,15,12,.22); padding: 24px; font-size: 14px; line-height: 20px; }
    .card h4 { margin: 0 0 4px; font: 600 16px/24px Inter, sans-serif; padding-right: 28px; }
    .ctx { font: 400 12px/16px Inter, sans-serif; color: #868685; margin-bottom: 12px; }
    .card label { display: block; font: 600 14px/20px Inter, sans-serif; margin: 12px 0 6px; }
    .card input[type=text], .card textarea { width: 100%; background: #fff; color: #0e0f0c; border: 1px solid #0e0f0c; border-radius: 12px; padding: 10px 14px; font: 400 15px/22px Inter, sans-serif; }
    .card textarea { min-height: 78px; resize: vertical; }
    .card input:focus, .card textarea:focus { outline: 2px solid #9fe870; outline-offset: 0; }
    .chips { display: flex; flex-wrap: wrap; gap: 6px; }
    .chip { border: 1px solid #c9ccc6; background: #fff; color: #454745; font: 600 13px/18px Inter, sans-serif; padding: 4px 12px; border-radius: 999px; }
    .chip[aria-pressed="true"] { background: #0e0f0c; color: #9fe870; border-color: #0e0f0c; }
    .actions { display: flex; gap: 8px; margin-top: 18px; }
    .btn-p { background: #9fe870; color: #0e0f0c; border: 0; border-radius: 24px; padding: 11px 22px; font: 600 15px/22px Inter, sans-serif; }
    .btn-p:hover { background: #cdffad; } .btn-p:disabled { opacity: .5; cursor: default; }
    .btn-s { background: #e8ebe6; color: #0e0f0c; border: 0; border-radius: 24px; padding: 11px 22px; font: 600 15px/22px Inter, sans-serif; }
    .btn-t { background: #fff; color: #0e0f0c; border: 1px solid #0e0f0c; border-radius: 24px; padding: 7px 14px; font: 600 13px/18px Inter, sans-serif; }
    .btn-t.del { color: #d03238; border-color: #d03238; }
    .x { position: absolute; top: 14px; right: 14px; width: 30px; height: 30px; border-radius: 50%; border: 0; background: #e8ebe6; color: #0e0f0c; font-size: 13px; }
    .shot { display: block; width: 100%; border-radius: 12px; margin: 10px 0 4px; border: 1px solid #e8ebe6; }
    .row { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; font: 400 12px/16px Inter, sans-serif; color: #868685; margin-top: 8px; }
    .av { width: 26px; height: 26px; border-radius: 50%; background: #e8ebe6; color: #0e0f0c; display: grid; place-items: center; font: 700 11px/1 Inter, sans-serif; flex: none; }
    .pill { display: inline-flex; font: 600 12px/16px Inter, sans-serif; padding: 3px 10px; border-radius: 999px; background: #e8ebe6; color: #454745; }
    .pill.queued { background: #e8ebe6; color: #454745; }
    .pill.sending { background: #e2f6d5; color: #054d28; }
    .pill.failed { background: #fbe3e4; color: #a72027; }
    .why { font: 400 12px/16px Inter, sans-serif; color: #a72027; margin-top: 4px; }
    .why.soft { color: #868685; }
    .pill.bug { background: #fbe3e4; color: #d03238; } .pill.design { background: #e2f6d5; color: #054d28; } .pill.copy { background: #fff3c4; color: #4a3b1c; } .pill.question { background: #dcf3ff; color: #0b4f6c; } .pill.idea { background: #ffe4cf; color: #7a3d00; } .pill.sent { background: #0e0f0c; color: #9fe870; }
    .msg { white-space: pre-wrap; font: 400 15px/22px Inter, sans-serif; margin: 10px 0 0; }
    .fab { position: fixed; right: 20px; bottom: 20px; z-index: 2147483002; display: flex; align-items: center; gap: 6px; background: #0e0f0c; color: #fff; padding: 8px 8px 8px 16px; border-radius: 999px; box-shadow: 0 8px 30px rgba(14,15,12,.35); font: 600 13px/18px Inter, sans-serif; }
    .fab .dot { width: 8px; height: 8px; border-radius: 50%; background: #9fe870; }
    .fab button { border: 0; border-radius: 999px; padding: 7px 14px; font: 600 13px/18px Inter, sans-serif; background: #9fe870; color: #0e0f0c; }
    .fab button.ghost { background: #2c2f2a; color: #fff; }
    .fab button.ghost.on { background: #fff; color: #0e0f0c; }
    .panel { position: fixed; top: 0; right: 0; width: 380px; height: 100vh; z-index: 2147483002; background: #fff; color: #0e0f0c; display: flex; flex-direction: column; box-shadow: -8px 0 32px rgba(14,15,12,.15); }
    .ph { padding: 20px 24px 12px; display: flex; align-items: center; gap: 10px; }
    .ph h3 { margin: 0; font: 900 24px/28px Inter, sans-serif; letter-spacing: -.02em; flex: 1; }
    .ph .x { position: static; }
    .sub { padding: 0 24px 10px; font: 400 12px/16px Inter, sans-serif; color: #868685; }
    .list { flex: 1; overflow: auto; padding: 0 16px; }
    .item { display: grid; grid-template-columns: 30px 1fr; gap: 12px; padding: 14px 8px; border-top: 1px solid #e8ebe6; cursor: pointer; border-radius: 12px; }
    .item:hover { background: #e8ebe6; }
    .item .num { width: 30px; height: 30px; border-radius: 50%; background: #0e0f0c; color: #9fe870; display: grid; place-items: center; font: 700 13px/1 Inter, sans-serif; }
    .item.sent .num { background: #9fe870; color: #0e0f0c; }
    .item .t { font: 600 15px/20px Inter, sans-serif; margin: 4px 0 2px; }
    .item .d { font: 400 13px/18px Inter, sans-serif; color: #454745; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
    .item .m { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; margin-top: 8px; font: 400 12px/16px Inter, sans-serif; color: #868685; }
    .empty { margin: 8px; padding: 36px 24px; text-align: center; background: #e8ebe6; border-radius: 24px; color: #454745; font: 400 14px/20px Inter, sans-serif; }
    .empty b { display: block; font: 600 16px/24px Inter, sans-serif; color: #0e0f0c; margin-bottom: 4px; }
    .foot { padding: 14px 24px 20px; border-top: 1px solid #e8ebe6; display: flex; flex-direction: column; gap: 8px; }
    .foot .btn-p { width: 100%; }
    .foot .btn-s { width: 100%; }
    .foot .hint { font: 400 12px/16px Inter, sans-serif; color: #868685; text-align: center; margin: 0; }
    .foot .err { font: 400 12px/16px Inter, sans-serif; color: #d03238; text-align: center; margin: 0; }
    .foot .hint a { color: #0e0f0c; }
    /* Never in the way: a coach mark is dismissed by doing the thing, and a
       hint by time, so only a link inside one is clickable. */
    .coach { position: fixed; z-index: 2147483006; max-width: 300px; background: #0e0f0c; color: #fff; border-radius: 24px; padding: 16px 20px; box-shadow: 0 16px 40px rgba(14,15,12,.4); font: 400 14px/20px Inter, sans-serif; pointer-events: none; }
    .coach a { pointer-events: auto; }
    .coach b { display: block; font: 600 15px/22px Inter, sans-serif; color: #9fe870; margin-bottom: 2px; }
    .coach .step { font: 600 11px/16px Inter, sans-serif; color: #868685; letter-spacing: .06em; text-transform: uppercase; margin-bottom: 6px; }
    .coach .go { margin-top: 10px; background: transparent; border: 0; padding: 0; color: #9fe870; font: 600 13px/18px Inter, sans-serif; text-decoration: underline; }
    .preview { position: fixed; inset: 0; z-index: 2147483005; background: rgba(14,15,12,.55); display: grid; place-items: center; padding: 24px; }
    .preview .box { background: #fff; color: #0e0f0c; border-radius: 24px; padding: 32px; width: 460px; max-width: 100%; max-height: 86vh; overflow: auto; }
    .preview h2 { margin: 0 0 4px; font: 600 24px/31px Inter, sans-serif; letter-spacing: -.02em; }
    .preview .lede { margin: 0 0 20px; font: 400 15px/22px Inter, sans-serif; color: #454745; }
    .preview .parent { background: #e8ebe6; border-radius: 16px; padding: 16px 20px; }
    .preview .parent .k { font: 600 11px/16px Inter, sans-serif; color: #868685; letter-spacing: .06em; text-transform: uppercase; }
    .preview .parent .v { font: 600 16px/24px Inter, sans-serif; }
    .preview ul { list-style: none; margin: 12px 0 0; padding: 0; }
    .preview li { display: grid; grid-template-columns: 26px 1fr; gap: 10px; padding: 12px 4px; border-top: 1px solid #e8ebe6; }
    .preview li .n { width: 26px; height: 26px; border-radius: 50%; background: #0e0f0c; color: #9fe870; display: grid; place-items: center; font: 700 12px/1 Inter, sans-serif; }
    .preview li .t { font: 600 15px/20px Inter, sans-serif; }
    .preview li .m { font: 400 12px/16px Inter, sans-serif; color: #868685; margin-top: 2px; }
    .preview .btn-p { width: 100%; margin-top: 20px; }
    .toast { position: fixed; bottom: 80px; left: 50%; transform: translateX(-50%); z-index: 2147483004; background: #fff; color: #0e0f0c; padding: 12px 16px; border-radius: 24px; font: 400 14px/20px Inter, sans-serif; box-shadow: 0 12px 32px rgba(14,15,12,.2); display: flex; gap: 10px; align-items: center; }
    .toast i { width: 10px; height: 10px; border-radius: 50%; background: #9fe870; }
    .gate { position: fixed; inset: 0; z-index: 2147483005; background: rgba(14,15,12,.55); display: grid; place-items: center; }
    .gate form { background: #fff; border-radius: 24px; padding: 32px; width: 400px; max-width: 92vw; }
    .gate h2 { margin: 0 0 6px; font: 900 26px/32px Inter, sans-serif; letter-spacing: -.02em; }
    .gate p { margin: 0 0 16px; font: 400 15px/22px Inter, sans-serif; color: #454745; }
    .gate input { width: 100%; border: 1px solid #0e0f0c; border-radius: 12px; padding: 12px 16px; font: 400 16px/24px Inter, sans-serif; }
    .gate .btn-p { width: 100%; margin-top: 16px; }
  `;

  const el = (tag, cls, html) => { const n = document.createElement(tag); if (cls) n.className = cls; if (html != null) n.innerHTML = html; return n; };
  const inHost = (n) => root && root.host.contains(n);
  const $ = (s, r = root) => r.querySelector(s);
  const $$ = (s, r = root) => [...r.querySelectorAll(s)];

  // ---------- storage ----------
  async function load() { const o = await chrome.storage.local.get(KEY); items = o[KEY] || []; }
  async function persist() { await chrome.storage.local.set({ [KEY]: items }); }

  // ---------- mount ----------
  async function mount() {
    if (root) return;
    const s = await send({ type: "settings" });
    me = s.me || null;
    linked = !!s.linked;
    if (s.name) dest = { name: s.name, words: { ...dest.words, ...(s.words || {}) } };
    const host = el("div"); host.id = "bmq-host"; host.style.cssText = "all:initial;position:absolute;top:0;left:0;width:0;height:0;";
    document.documentElement.appendChild(host);
    // Closed in production so the page cannot reach into the overlay. The
    // bmqDebug flag opens it, which is how the Playwright suite drives the UI.
    const { bmqDebug } = await chrome.storage.local.get("bmqDebug");
    root = host.attachShadow({ mode: bmqDebug ? "open" : "closed" });
    root.appendChild(Object.assign(el("style"), { textContent: css }));
    ui.layer = el("div", "layer");
    ui.hover = el("div", "hover", `<span class="tag"></span>`); ui.hover.hidden = true;
    ui.fab = el("div", "fab", `<span class="dot"></span><span id="count">BMQ</span><button class="ghost on" data-act="mode" title="Toggle review mode">Review on</button><button data-act="panel">Notes</button>`);
    ui.fab.addEventListener("click", (e) => { const a = e.target.closest("[data-act]")?.dataset.act; if (a === "mode") toggleMode(); if (a === "panel") togglePanel(); });
    root.append(ui.layer, ui.hover, ui.fab);
    document.addEventListener("mousemove", onMove, true);
    document.addEventListener("click", onClick, true);
    document.addEventListener("keydown", onKey, true);
    window.addEventListener("resize", renderMarkers);
    await load();
    if (!me && PRACTICE) me = { name: "You" };
    if (!me) return gate();
    render();
    if (PRACTICE) { togglePanel(true); showCoach(); }
    else hintOnce("reviewOn", HINTS.reviewOn);
  }

  function unmount() {
    document.removeEventListener("mousemove", onMove, true);
    document.removeEventListener("click", onClick, true);
    document.removeEventListener("keydown", onKey, true);
    window.removeEventListener("resize", renderMarkers);
    root?.host.remove(); root = null; ui = {}; card = null; ghost = null;
  }

  function gate() {
    const g = el("div", "gate", `<form><h2>Who is reviewing?</h2><p>Your name goes on every note so the team knows who raised it.</p><input placeholder="Your name" required><button class="btn-p" type="submit">Start reviewing</button></form>`);
    root.appendChild(g);
    const input = $("input", g); setTimeout(() => input.focus(), 0);
    $("form", g).addEventListener("submit", (e) => { e.preventDefault(); const n = input.value.trim(); if (!n) return; me = { name: n }; chrome.storage.sync.set({ me }); g.remove(); render(); });
  }

  function toggleMode() { review = !review; const b = $('[data-act="mode"]'); b.textContent = review ? "Review on" : "Review off"; b.classList.toggle("on", review); ui.hover.hidden = true; closeCard(); }
  function togglePanel(force) { panelOpen = force ?? !panelOpen; ui.panel?.remove(); ui.panel = null; if (panelOpen) renderPanel(); }
  function onKey(e) { if (e.key === "Escape") { closeCard(); } }

  // ---------- hover + click ----------
  const describe = (n) => {
    const tag = n.tagName.toLowerCase();
    const txt = (n.innerText || n.alt || "").trim().replace(/\s+/g, " ");
    const name = { h1: "Heading", h2: "Heading", h3: "Heading", h4: "Heading", p: "Paragraph", button: "Button", a: "Link", img: "Image", svg: "Icon", nav: "Nav", header: "Header", footer: "Footer", article: "Card", section: "Section", ul: "List", li: "List item", input: "Input", select: "Select", textarea: "Text area", label: "Label", span: "Text", div: "Section", form: "Form", table: "Table" }[tag] || tag;
    return txt && txt.length < 32 && !/^(div|section|article|nav|ul|footer|header|form|table)$/.test(tag) ? `${name} “${txt}”` : name;
  };
  function pick(x, y) {
    ui.hover.hidden = true;
    let n = document.elementFromPoint(x, y);
    if (!n || inHost(n) || n === document.documentElement || n === document.body) return null;
    while (n.parentElement && n.parentElement !== document.body && /^(span|small|i|b|strong|em|svg|path|li)$/i.test(n.tagName) && !/^(div|section|article)$/i.test(n.parentElement.tagName)) n = n.parentElement;
    return n;
  }
  function onMove(e) {
    if (!root || !review || card || inHost(e.target)) { if (ui.hover) ui.hover.hidden = true; return; }
    const n = pick(e.clientX, e.clientY);
    if (!n) return;
    const r = n.getBoundingClientRect();
    ui.hover.hidden = false;
    ui.hover.style.left = r.left + scrollX - 2 + "px"; ui.hover.style.top = r.top + scrollY - 2 + "px";
    ui.hover.style.width = r.width + 4 + "px"; ui.hover.style.height = r.height + 4 + "px";
    ui.hover.classList.toggle("low", r.top < 30);
    $(".tag", ui.hover).textContent = describe(n) + " · click to add a note";
    coachDone("hover");
  }
  function onClick(e) {
    if (!root || !review || inHost(e.target)) return;
    e.preventDefault(); e.stopPropagation();
    if (card) closeCard();
    if (!me) return gate();
    const n = pick(e.clientX, e.clientY); if (!n) return;
    const r = n.getBoundingClientRect();
    openComposer({
      element: describe(n), selector: selectorFor(n),
      rel_x: (e.clientX - r.left) / (r.width || 1), rel_y: (e.clientY - r.top) / (r.height || 1),
      abs_x: e.clientX + scrollX, abs_y: e.clientY + scrollY, client: { x: e.clientX, y: e.clientY },
      rect: { x: r.left, y: r.top, w: r.width, h: r.height },
      meta: { browser: navigator.userAgent.match(/(Chrome|Edg|Firefox|Safari)\/[\d.]+/)?.[0] || "browser", viewport: `${innerWidth}x${innerHeight}` },
    });
  }
  function selectorFor(n) {
    if (n.id && document.querySelectorAll("#" + CSS.escape(n.id)).length === 1) return "#" + CSS.escape(n.id);
    const parts = []; let node = n;
    while (node && node !== document.body && parts.length < 6) {
      if (node.id && document.querySelectorAll("#" + CSS.escape(node.id)).length === 1) { parts.unshift("#" + CSS.escape(node.id)); break; }
      let part = node.tagName.toLowerCase();
      const sibs = [...node.parentElement.children].filter((c) => c.tagName === node.tagName);
      if (sibs.length > 1) part += `:nth-of-type(${sibs.indexOf(node) + 1})`;
      parts.unshift(part); node = node.parentElement;
    }
    return parts.join(" > ");
  }
  function locate(it) {
    try { const n = document.querySelector(it.selector); if (n) { const r = n.getBoundingClientRect(); if (r.width || r.height) return { x: r.left + scrollX + r.width * it.rel_x, y: r.top + scrollY + r.height * it.rel_y }; } } catch {}
    return { x: it.abs_x, y: it.abs_y };
  }

  // ---------- cards ----------
  function place(c, x, y) {
    root.appendChild(c); card = c;
    const w = 340, h = c.offsetHeight || 320, right = panelOpen ? 380 : 0;
    let left = x + 18, top = y + 18;
    if (left - scrollX + w > innerWidth - right - 12) left = x - w - 18;
    if (top - scrollY + h > innerHeight - 12) top = Math.max(y - h - 18, scrollY + 8);
    c.style.left = Math.max(scrollX + 8, left) + "px"; c.style.top = top + "px";
  }
  // `which` closes one specific card. Without it, whatever is open closes.
  // A composer that is still capturing its screenshot must only ever close
  // itself: by the time the capture returns, the reviewer may have opened a
  // second composer, and that one is not ours to remove.
  function closeCard(which) {
    if (which && which !== card) { which.remove(); which.marker?.remove(); return; }
    card?.remove(); card = null;
    ghost?.remove(); ghost = null;
  }

  function openComposer(d) {
    closeCard(); ui.hover.hidden = true;
    ghost = el("div", "marker active", String(items.length + 1)); ghost.style.left = d.abs_x + "px"; ghost.style.top = d.abs_y + "px"; ui.layer.appendChild(ghost);
    const mine = ghost;
    const c = el("div", "card", `<button class="x" data-act="cancel" aria-label="Close">✕</button>
      <h4>New note</h4><div class="ctx">On <b>${esc(d.element)}</b> · a cropped screenshot attaches on its own</div>
      <label>Title</label><input type="text" id="t" placeholder="What should change?" maxlength="120">
      <label>Description</label><textarea id="d" placeholder="Why, and what you expected instead"></textarea>
      <label>Labels</label><div class="chips">${LABELS.map((l) => `<button type="button" class="chip" data-l="${l}" aria-pressed="false">${l}</button>`).join("")}</div>
      <div class="actions"><button class="btn-p" data-act="add">Add to list</button><button class="btn-s" data-act="cancel">Cancel</button></div>`);
    c.marker = mine;
    place(c, d.abs_x, d.abs_y);
    setTimeout(() => $("#t", c).focus(), 0);
    c.addEventListener("click", (e) => { const ch = e.target.closest("[data-l]"); if (ch) ch.setAttribute("aria-pressed", ch.getAttribute("aria-pressed") !== "true"); });
    c.addEventListener("keydown", (e) => { e.stopPropagation(); if (e.key === "Escape") closeCard(); if ((e.metaKey || e.ctrlKey) && e.key === "Enter") submit(); });
    $$('[data-act="cancel"]', c).forEach((b) => b.onclick = closeCard);
    $('[data-act="add"]', c).onclick = submit;
    async function submit() {
      const title = $("#t", c).value.trim(); if (!title) return $("#t", c).focus();
      const btn = $('[data-act="add"]', c); btn.disabled = true; btn.textContent = "Capturing…";
      c.style.visibility = "hidden"; mine.style.visibility = "hidden"; ui.fab.style.visibility = "hidden"; if (ui.panel) ui.panel.style.visibility = "hidden";
      const shot = await screenshot(d).catch(() => null);
      ui.fab.style.visibility = ""; if (ui.panel) ui.panel.style.visibility = "";
      items.push({ id: "n-" + Date.now().toString(36), title, desc: $("#d", c).value.trim(), labels: $$('[data-l][aria-pressed="true"]', c).map((x) => x.dataset.l),
        element: d.element, selector: d.selector, rel_x: d.rel_x, rel_y: d.rel_y, abs_x: d.abs_x, abs_y: d.abs_y, screenshot: shot, meta: d.meta,
        page_url: location.href, page_title: document.title, author_name: me.name, created: Date.now(), sent: null });
      hint = null;
      const first = items.length === 1;
      await persist(); closeCard(c); togglePanel(true); render();
      coachDone("note");
      if (first) hintOnce("firstNote", HINTS.firstNote()); else toast(linked ? "Added. Send when the list is done." : "Added. Make the report when the list is done.");
    }
  }

  // Chrome grabs the visible tab; we crop to the clicked section plus breathing room.
  async function screenshot(d) {
    // Practice runs in an iframe, so a visible-tab capture would be cropped
    // against the wrong viewport. Nothing is sent anywhere either way.
    if (PRACTICE) return null;
    await new Promise((r) => requestAnimationFrame(() => setTimeout(r, 80)));
    const r = await send({ type: "capture" }); if (!r?.ok) return null;
    const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = r.dataUrl; });
    const s = img.width / innerWidth, pad = 48;
    const x0 = Math.max(0, d.rect.x - pad), y0 = Math.max(0, d.rect.y - pad), x1 = Math.min(innerWidth, d.rect.x + d.rect.w + pad), y1 = Math.min(innerHeight, d.rect.y + d.rect.h + pad);
    const w = Math.max(x1 - x0, Math.min(innerWidth, 520)), h = Math.max(y1 - y0, Math.min(innerHeight, 280));
    const cx = Math.max(0, Math.min(x0 - (w - (x1 - x0)) / 2, innerWidth - w)), cy = Math.max(0, Math.min(y0 - (h - (y1 - y0)) / 2, innerHeight - h));
    const canvas = document.createElement("canvas"); canvas.width = Math.round(w * s); canvas.height = Math.round(h * s);
    const ctx = canvas.getContext("2d");
    ctx.drawImage(img, cx * s, cy * s, w * s, h * s, 0, 0, canvas.width, canvas.height);
    ctx.lineWidth = 3 * s; ctx.strokeStyle = "#0e0f0c"; ctx.setLineDash([6 * s, 4 * s]);
    ctx.strokeRect((d.rect.x - cx) * s, (d.rect.y - cy) * s, d.rect.w * s, d.rect.h * s);
    ctx.setLineDash([]); ctx.beginPath(); ctx.arc((d.client.x - cx) * s, (d.client.y - cy) * s, 16 * s, 0, Math.PI * 2); ctx.fillStyle = "rgba(159,232,112,.55)"; ctx.fill(); ctx.stroke();
    return canvas.toDataURL("image/jpeg", 0.75);
  }

  function openDetail(it) {
    closeCard();
    const { x, y } = locate(it), i = items.indexOf(it) + 1;
    const c = el("div", "card", `<button class="x" data-act="close" aria-label="Close">✕</button>
      <h4>#${i} ${esc(it.title)}</h4>
      <div class="row"><span class="av">${esc(initials(it.author_name))}</span>${esc(it.author_name)} · ${when(it.created)} ${it.labels.map((l) => `<span class="pill ${l.toLowerCase()}">${l}</span>`).join("")}${it.sent ? `<span class="pill sent">In ${esc(dest.name)}</span>` : ""}</div>
      ${it.desc ? `<p class="msg">${esc(it.desc)}</p>` : ""}
      ${it.screenshot ? `<img class="shot" src="${it.screenshot}" alt="">` : ""}
      <div class="row">On <b>${esc(it.element)}</b> · ${esc(it.meta?.browser)} · ${esc(it.meta?.viewport)}</div>
      <div class="actions" style="justify-content:flex-end">${it.sent?.url ? `<a class="btn-t" href="${esc(it.sent.url)}" target="_blank">Open in ${esc(dest.name)} ↗</a>` : ""}<button class="btn-t del" data-act="del">Remove</button></div>`);
    place(c, x, y);
    c.addEventListener("keydown", (e) => e.stopPropagation());
    $('[data-act="close"]', c).onclick = closeCard;
    $('[data-act="del"]', c).onclick = async () => { items = items.filter((n) => n !== it); await persist(); closeCard(); render(); };
  }

  // ---------- coach marks and one-time hints ----------
  // One bubble at a time, ever. Coach marks run in practice mode and are
  // dismissed by doing the thing; hints run in a real review and are shown
  // once each, remembered in local.hints.

  const COACH = [
    { id: "hover", step: "Step 1 of 3", title: "Hover the page", text: "Move your cursor over anything. The section under it lights up." },
    { id: "note", step: "Step 2 of 3", title: "Click to write a note", text: "Click the section you just highlighted, say what should change, then Add to list." },
    { id: "panel", step: "Step 3 of 3", title: "Your list lives here", text: "Notes collect in this panel. When the list is done, look at the report." },
  ];
  const HINTS = {
    reviewOn: { title: "Review is on", text: "Hover anything, click to add a note." },
    firstNote: () => ({ title: "That is one", text: linked ? "Keep adding. Send when the list is done." : "Keep adding. Make the report when the list is done." }),
  };

  let bubble = null;
  let coachAt = PRACTICE ? 0 : -1;

  function clearBubble() { bubble?.remove(); bubble = null; }

  /** anchor: an element in the shadow root, or null to sit bottom-centre. */
  function showBubble({ step, title, text, html, anchor, place = "above" }) {
    clearBubble();
    const b = el("div", "coach", `${step ? `<div class="step">${esc(step)}</div>` : ""}<b>${esc(title)}</b>${html || esc(text)}`);
    root.appendChild(b);
    bubble = b;
    // Stay clear of the panel when it is open, so the bubble never covers the
    // list it is talking about.
    const right = (panelOpen ? 380 : 0) + 12;
    const r = anchor?.getBoundingClientRect();
    if (r && r.width) {
      const top = place === "above" ? r.top - b.offsetHeight - 12 : r.bottom + 12;
      b.style.top = Math.max(12, Math.min(innerHeight - b.offsetHeight - 12, top)) + "px";
      b.style.left = Math.max(12, Math.min(innerWidth - b.offsetWidth - right, r.left + r.width / 2 - b.offsetWidth / 2)) + "px";
    } else {
      b.style.bottom = "92px";
      b.style.left = Math.max(12, (innerWidth - right) / 2 - b.offsetWidth / 2) + "px";
    }
    return b;
  }

  function showCoach() {
    if (!PRACTICE || coachAt < 0 || coachAt >= COACH.length) return clearBubble();
    const c = COACH[coachAt];
    showBubble({ ...c, anchor: c.id === "panel" ? ui.panel : ui.fab, place: c.id === "panel" ? "below" : "above" });
  }

  /** Advances past `id` if that is the mark currently on screen. */
  function coachDone(id) {
    if (!PRACTICE || COACH[coachAt]?.id !== id) return;
    coachAt += 1;
    showCoach();
  }

  async function hintOnce(id, body) {
    if (PRACTICE) return;
    const { hints = {} } = await chrome.storage.local.get("hints");
    if (hints[id]) return;
    await chrome.storage.local.set({ hints: { ...hints, [id]: Date.now() } });
    const b = showBubble({ ...body, anchor: ui.fab });
    setTimeout(() => { if (bubble === b) clearBubble(); }, 9000);
  }

  // ---------- render ----------
  const STATUS = { queued: "Queued", sending: "Sending…", failed: "Failed" };
  function statusPill(it) {
    const live = liveStatus.get(it.id);
    if (live && live !== "sent") return `<span class="pill ${live}">${STATUS[live]}</span>`;
    if (it.sent) return `<span class="pill sent">In ${esc(dest.name)}</span>`;
    if (it.lastError) return `<span class="pill failed">Failed</span>`;
    return "";
  }
  const sendLabel = (pending) => (sending ? "Sending…" : `Send ${pending || ""} to ${dest.name}`);

  function render() { renderMarkers(); if (panelOpen) renderPanel(); const n = items.filter((i) => !i.sent).length; $("#count").textContent = !linked && !PRACTICE ? (items.length ? `${items.length} note${items.length === 1 ? "" : "s"}` : "BMQ") : n ? `${n} to send` : items.length ? "All sent" : "BMQ"; }
  function renderMarkers() {
    if (!root) return;
    $$(".marker:not(.active)", ui.layer).forEach((m) => m.remove());
    items.forEach((it, i) => {
      if (new URL(it.page_url).pathname !== location.pathname) return;
      const { x, y } = locate(it);
      const m = el("button", "marker" + (it.sent ? " sent" : ""), String(i + 1)); m.title = it.title; m.style.left = x + "px"; m.style.top = y + "px";
      m.onclick = (e) => { e.stopPropagation(); openDetail(it); }; ui.layer.appendChild(m);
    });
  }
  function renderPanel() {
    ui.panel?.remove();
    const pending = items.filter((i) => !i.sent);
    const p = el("div", "panel", `<div class="ph"><h3>Notes</h3><button class="x" data-act="close" aria-label="Close">✕</button></div>
      <div class="sub">${esc(SITE)} · ${items.length} note${items.length === 1 ? "" : "s"}${pending.length && pending.length !== items.length ? ` · ${pending.length} not sent` : ""}</div>
      <div class="list">${items.length ? items.map((it, i) => `<div class="item ${it.sent ? "sent" : ""}" data-id="${it.id}">
        <span class="num">${i + 1}</span><div><div class="t">${esc(it.title)}</div>${it.desc ? `<div class="d">${esc(it.desc)}</div>` : ""}
        <div class="m">${it.labels.map((l) => `<span class="pill ${l.toLowerCase()}">${l}</span>`).join("")}${statusPill(it)}<span>${esc(it.element)} · ${esc(it.author_name)} · ${when(it.created)}</span></div>
        ${it.lastError ? `<div class="why${it.sent ? " soft" : ""}">${esc(it.lastError.message)}</div>` : ""}</div></div>`).join("")
        : `<div class="empty"><b>No notes yet</b>Hover the page, click anything, write what should change.</div>`}</div>
      <div class="foot">
        ${PRACTICE ? `<button class="btn-p" data-act="send" ${pending.length ? "" : "disabled"}>Preview the report</button>`
          : linked ? `<button class="btn-p" data-act="send" ${pending.length && !sending ? "" : "disabled"}>${sendLabel(pending.length)}</button>
            <button class="btn-s" data-act="report" ${items.length ? "" : "disabled"}>Report with screenshots (PDF)</button>`
          : `<button class="btn-p" data-act="report" ${items.length ? "" : "disabled"}>Report with screenshots (PDF)</button>`}
        <p class="${hint?.error ? "err" : "hint"}" id="hint">${hint ? hint.html : PRACTICE || linked
          ? `${esc(sentence((dest.words.item || "note") + "s"))} with screenshots, under “Prototype review: ${esc(SITE)}” in your chosen ${esc(dest.words.container || "project")}.`
          : `Notes stay in this browser until you make a report. <a href="#" data-act="connect">Send to a tool instead</a>`}</p>
        <button class="btn-t" data-act="clear" style="align-self:center" ${items.length ? "" : "disabled"}>Clear list</button>
      </div>`);
    ui.panel = p; root.appendChild(p);
    p.addEventListener("keydown", (e) => e.stopPropagation());
    $('[data-act="close"]', p).onclick = () => togglePanel(false);
    $$(".item", p).forEach((row) => row.onclick = () => { const it = items.find((n) => n.id === row.dataset.id); if (new URL(it.page_url).pathname !== location.pathname) { location.href = it.page_url; return; } const { y } = locate(it); scrollTo({ top: y - innerHeight / 2, behavior: "smooth" }); setTimeout(() => openDetail(it), 250); });
    $('[data-act="clear"]', p).onclick = async () => { if (!confirm("Remove every note for this site from this browser?")) return; items = []; await persist(); render(); };
    const report = $('[data-act="report"]', p);
    if (report) report.onclick = () => send({ type: "report", html: reportHtml() });
    const sendBtn = $('[data-act="send"]', p);
    if (sendBtn) sendBtn.onclick = sendBatch;
    const connectLink = $('[data-act="connect"]', p);
    if (connectLink) connectLink.onclick = (e) => { e.preventDefault(); send({ type: "open-onboarding", flow: "connect", step: 1 }); };
  }

  function say(text, isError) { hint = { html: esc(text), error: !!isError }; paintHint(); }
  function sayHtml(html) { hint = { html, error: false }; paintHint(); }
  function paintHint() {
    const h = ui.panel && $("#hint", ui.panel);
    if (!h || !hint) return;
    h.className = hint.error ? "err" : "hint";
    h.innerHTML = hint.html;
  }

  // background.js reports each note as it lands. Persisting here, one note at a
  // time, is what makes a half-finished batch safe to press Send on again.
  async function onNoteStatus(u) {
    const it = items.find((n) => n.id === u.id);
    if (!it) return;
    liveStatus.set(u.id, u.status);
    if (u.status === "sent") {
      it.sent = { gid: u.gid, url: u.url, at: u.at || Date.now() };
      it.lastError = u.warning ? { message: u.warning, at: Date.now() } : null;
      await persist();
    } else if (u.status === "failed") {
      it.lastError = { message: u.error, at: Date.now() };
      await persist();
    }
    if (u.text) hint = { html: esc(u.text), error: false };
    render();
  }

  // Practice mode never calls the destination. It shows exactly what the batch
  // would create, then finishes onboarding.
  function previewBatch(pending) {
    clearBubble();
    coachAt = COACH.length;
    const p = el("div", "preview", `<div class="box">
      <h2>This is what your report holds</h2>
      <p class="lede">Nothing has been sent. In a real review this becomes a PDF with screenshots, or tasks in a tool like Asana if you connect one.</p>
      <div class="parent"><div class="k">Report</div><div class="v">Prototype review: ${esc(SITE)}</div></div>
      <ul>${pending.map((it, i) => `<li><span class="n">${i + 1}</span><div><div class="t">${esc(it.title)}</div>
        <div class="m">${it.labels.length ? `${it.labels.map(esc).join(", ")} · ` : ""}screenshot attached</div></div></li>`).join("")}</ul>
      <button class="btn-p" data-act="finish">Finish</button>
    </div>`);
    root.appendChild(p);
    $('[data-act="finish"]', p).onclick = async () => {
      $('[data-act="finish"]', p).disabled = true;
      items = [];
      await persist();
      await send({ type: "onboarding-set", flow: "start", step: 2, done: true });
      p.remove();
      render();
    };
  }

  async function sendBatch() {
    if (sending) return;
    const pending = items.filter((i) => !i.sent);
    if (!pending.length) return;
    if (PRACTICE) { coachDone("panel"); return previewBatch(pending); }

    sending = true;
    liveStatus.clear();
    pending.forEach((n) => liveStatus.set(n.id, "queued"));
    hint = { html: `Talking to ${esc(dest.name)}…`, error: false };
    render();

    const r = await send({ type: "send", notes: pending, host: location.hostname, origin: location.origin });

    sending = false;
    liveStatus.clear();
    render();

    if (!r.ok) { say(r.error, true); return; }

    // The per-note messages already wrote each result; this is the summary.
    const failed = items.filter((i) => !i.sent && i.lastError).length;
    if (failed) {
      say(`${r.sent} sent, ${failed} still waiting. Press Send again to retry ${failed === 1 ? "it" : "them"}.`, true);
    } else if (r.parent?.url) {
      sayHtml(`Done. <a href="${esc(r.parent.url)}" target="_blank" style="color:#0e0f0c">Open “${esc(r.parent.name)}” in ${esc(dest.name)} ↗</a>`);
      hintOnce("firstSend", {
        title: "Everything landed here",
        html: `<a href="${esc(r.parent.url)}" target="_blank" style="color:#9fe870">${esc(r.parent.name)} ↗</a><br>Next time it goes to the same ${esc(dest.words.parent || "task")}.`,
      });
    }
    if (r.sent) toast(`${r.sent} note${r.sent > 1 ? "s" : ""} sent to ${r.destination || dest.name}`);
  }

  chrome.runtime.onMessage.addListener((msg, _s, reply) => {
    if (msg.type === "start") mount().then(() => reply({ ok: true }));
    else if (msg.type === "stop") { unmount(); reply({ ok: true }); }
    else if (msg.type === "note-status") { onNoteStatus(msg).then(() => reply({ ok: true })); }
    return true;
  });

  function reportHtml() {
    return `<!doctype html><html><head><meta charset="utf-8"><title>Prototype review: ${esc(SITE)}</title>
<style>body{margin:0;background:#e8ebe6;color:#0e0f0c;font:16px/24px Inter,system-ui,sans-serif}main{max-width:820px;margin:0 auto;padding:40px 24px}h1{font-size:34px;line-height:40px;font-weight:900;letter-spacing:-.03em;margin:0 0 4px}.sub{color:#454745;margin:0 0 24px}.bar{display:flex;gap:8px;margin:0 0 24px}.bar button{background:#9fe870;color:#0e0f0c;border:0;border-radius:24px;padding:10px 20px;font:600 15px/22px Inter,sans-serif;cursor:pointer}.note{background:#fff;border-radius:24px;padding:24px;margin-bottom:16px;page-break-inside:avoid;break-inside:avoid}.note h2{font-size:18px;line-height:24px;margin:0 0 6px;display:flex;gap:10px;align-items:baseline}.note h2 span{display:inline-grid;place-items:center;width:28px;height:28px;border-radius:50%;background:#0e0f0c;color:#9fe870;font-size:13px;flex:none}.pill{display:inline-block;font:600 12px/16px Inter,sans-serif;padding:3px 10px;border-radius:999px;background:#e8ebe6;color:#454745;margin-right:4px}.meta{font-size:13px;line-height:18px;color:#868685;margin:6px 0 10px;word-break:break-all}p{margin:0 0 10px;white-space:pre-wrap}img{max-width:100%;border-radius:12px;border:1px solid #e8ebe6;display:block}@media print{body{background:#fff}.bar{display:none}.note{border:1px solid #e8ebe6}}</style></head><body><main>
<h1>Prototype review: ${esc(SITE)}</h1><p class="sub">${esc(location.origin)} · ${items.length} notes · ${stamp()} · exported by ${esc(me?.name || "")}</p>
<div class="bar"><button id="printBtn">Save as PDF</button></div>
${items.map((it, i) => `<section class="note"><h2><span>${i + 1}</span>${esc(it.title)}</h2><div>${it.labels.map((l) => `<span class="pill">${esc(l)}</span>`).join("")}</div><div class="meta">On ${esc(it.element)} · ${esc(it.page_url)} · ${esc(it.author_name)} · ${esc(it.meta?.browser)} · ${esc(it.meta?.viewport)}</div>${it.desc ? `<p>${esc(it.desc)}</p>` : ""}${it.screenshot ? `<img src="${it.screenshot}" alt="">` : ""}</section>`).join("")}
</main></body></html>`;
  }

  function toast(m) { const t = el("div", "toast", `<i></i>${esc(m)}`); root.appendChild(t); setTimeout(() => t.remove(), 2800); }

  if (PRACTICE) mount();
  else chrome.storage.local.get("activeOrigins").then(({ activeOrigins = [] }) => { if (activeOrigins.includes(location.origin)) mount(); });
})();
