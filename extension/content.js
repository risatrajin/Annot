// BMQ content script. Sleeps until this origin is switched on from the popup.
(() => {
  if (window.__bmq) return;
  window.__bmq = true;

  // Reloading the extension gives the next injection a fresh isolated world,
  // so the guard above does not see the previous run — but that run's overlay
  // is still in the page, and its capturing click handler is still eating the
  // page's clicks. The DOM is shared across worlds, so a claim event on it is
  // how a new instance tells any older one to stand down.
  const CLAIM = "bmq:claim";
  let claiming = false;
  // The page shares this document, so it can dispatch this event too — and
  // standing BMQ down used to be one line of page script. The token lives in
  // extension storage, which the page cannot read.
  let claimToken = null;
  document.addEventListener(CLAIM, (e) => {
    if (claiming || !claimToken || e.detail !== claimToken) return;
    unmount();
  });

  /** Switches review off for this site, the same as pressing the toolbar icon. */
  async function stopReview() {
    if (card?.dirty?.()) return nudge(card);
    const r = await send({ type: "stop-review" });
    // If the message could not be delivered, at least stop being in the way.
    if (!r?.ok) unmount();
  }

  /** Reads (or mints) the token, then tells any older instance to stand down. */
  async function claim() {
    try {
      const { bmqClaim } = await chrome.storage.local.get("bmqClaim");
      claimToken = bmqClaim || `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
      if (!bmqClaim) await chrome.storage.local.set({ bmqClaim: claimToken });
    } catch {
      // Storage is gone (the extension was reloaded): sweeping still works.
      claimToken = null;
    }
    claiming = true;
    if (claimToken) document.dispatchEvent(new CustomEvent(CLAIM, { detail: claimToken }));
    claiming = false;
    // And sweep up after any instance that died without unmounting.
    document.querySelectorAll("#bmq-host").forEach((n) => n.remove());
  }

  const DEFAULT_LABELS = ["Bug", "Design", "Copy", "Question", "Idea"];
  // How badly it is wanted. A note without one is not nagged about: older
  // notes have none, and neither does one written in a hurry.
  const PRIORITIES = [{ id: "must", name: "Must" }, { id: "should", name: "Should" }, { id: "nice", name: "Nice" }];
  const priorityName = (id) => PRIORITIES.find((p) => p.id === id)?.name || "";
  const labels = () => (prefs.reports.labels?.length ? prefs.reports.labels : DEFAULT_LABELS);
  const SITE = location.hostname;
  const KEY = "notes:" + location.origin;
  /**
   * Every message to background.js. chrome.runtime.sendMessage rejects when
   * the extension has been reloaded or updated under an open tab, and there
   * are two dozen call sites: catching it here is what stops each of them
   * rejecting into nothing.
   */
  const send = async (msg) => {
    try {
      return await chrome.runtime.sendMessage(msg);
    } catch (err) {
      const gone = /context invalidated|Receiving end does not exist/i.test(err.message || "");
      return { ok: false, error: gone ? "BMQ was reloaded. Refresh this page to carry on." : err.message };
    }
  };
  const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  /**
   * A link BMQ is willing to offer. Escaping keeps a URL inside its attribute;
   * it does nothing about what the URL then does, and some of these addresses
   * are written by the page under review (an iframe's src).
   */
  const safeUrl = (url) => {
    try { return /^https?:$/.test(new URL(url, location.href).protocol) ? url : ""; } catch { return ""; }
  };
  /** A picture BMQ made: a JPEG or PNG data URL, and nothing else. */
  const safeShot = (url) => (/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(String(url || "")) ? url : "");
  const when = (ts) => { const m = (Date.now() - ts) / 6e4; return m < 1 ? "just now" : m < 60 ? `${Math.round(m)}m ago` : m < 1440 ? `${Math.round(m / 60)}h ago` : new Date(ts).toLocaleDateString(); };
  const stamp = () => new Date().toISOString().slice(0, 10);

  // A prototype's screen is its whole address, not just its path: hash routers
  // (#/pricing) and query routers (?tab=pricing) are how most of them work,
  // and both used to look like the same page as everything else.
  const routeOf = (url) => { try { const u = new URL(url, location.href); return (u.pathname || "/") + u.search + u.hash; } catch { return String(url || "/"); } };
  const here = () => routeOf(location.href);
  const onThisRoute = (it) => routeOf(it.page_url) === here();
  const sentence = (s) => String(s || "").charAt(0).toUpperCase() + String(s || "").slice(1);
  // A label is the reviewer's own words: it is text, never markup, and never a
  // class name of its own — "Copy edit" would be two classes, and a label
  // called "sent" or "failed" would take a state's styling.
  // The five BMQ ships with have a picture of their own, exported from the
  // panel's Figma. They are the one coloured thing in the overlay: a label is
  // picked out at a glance or it is only a word, and five words down the side
  // of a list read as five of the same thing. A label the reviewer added in
  // Settings has no picture, so its tile carries its first letter instead.
  const LABEL_ICONS = { bug: "bug-01", design: "ai-paintbrush", copy: "edit-01", question: "cursor-info-02", idea: "flame" };
  const labelIcon = (l) => LABEL_ICONS[String(l || "").trim().toLowerCase()] || "";

  /** Whether writing help can actually do anything here. */
  const writingWorks = () => prefs.writing.mode === "key";
  /**
   * Whether the mic can record. One key buys everything: the provider that
   * tidies a note is the one that listens to it. Not every provider takes
   * audio — Claude does not — so the answer comes from the provider list
   * rather than from the switch alone.
   */
  const micRecords = () => writingWorks() && !!providers.find((p) => p.id === prefs.writing.provider)?.hears;
  const providerName = () => providers.find((p) => p.id === prefs.writing.provider)?.name || "your provider";

    // ---- dictation ------------------------------------------------------------
  // BMQ has no recogniser of its own, and asks for no microphone. Every
  // desktop already ships dictation that types into whatever field has the
  // focus — including a textarea inside a closed shadow root — and it is
  // better than anything an extension could run: it is the reviewer's own
  // language, their own vocabulary, and their own privacy decision.
  //
  // So the mic is a signpost, not a recorder. Pressing it puts the caret in
  // the field and says which keys start dictation on this machine.
  //
  // Which keys those are is a guess, and it has to be correctable: macOS lets
  // dictation be any of four shortcuts, and lets the Globe key be rebound to
  // something else entirely — so a reviewer can press fn twice and get the
  // emoji picker. BMQ cannot read that setting, because no extension can read
  // System Settings; what it can do is take the reviewer's word for it and
  // say the right thing from then on. `prefs.speech.shortcut` is that word.
  // `caps` are the keys as they are printed on the keyboard, `name` names them
  // in words, and `line` is the whole instruction. All three are kept because
  // each covers for the others: ⌘ alone reads as "place of interest sign" to a
  // screen reader, and "Right Command" alone is a phrase you have to translate
  // back into a key. The caps are monochrome by design — an emoji globe would
  // put a second colour on a card that has none.
  const SHORTCUTS = {
    fn: { caps: ["fn", "fn"], name: "fn twice (the Globe key)", line: "Press fn twice, then speak. Text lands here." },
    control: { caps: ["⌃", "⌃"], name: "⌃ Control twice", line: "Press Control twice, then speak. Text lands here." },
    rightCommand: { caps: ["⌘", "⌘"], name: "⌘ Right Command twice", line: "Press Right Command twice, then speak. Text lands here." },
    bothCommands: { caps: ["⌘", "⌘"], name: "⌘ ⌘ Both Command keys", line: "Press both Command keys, then speak. Text lands here." },
    winH: { caps: ["⊞", "H"], name: "⊞ Win + H", line: "Press Win + H, then speak. Text lands here." },
    // The presets are the ones a system offers out of the box. A shortcut can
    // be anything — fn + K, Ctrl + Alt + D, a key on a foot pedal — so the
    // last option is a field, not a dead end. Typing the keys is what is
    // asked for rather than pressing them: macOS's own default is fn, and the
    // fn key sends no keydown at all, so a recorder would fail on exactly the
    // most common answer.
    custom: { caps: [], name: "Some other keys — I'll type them", line: null },
  };
  // What each platform can be asked. A choice made on one machine follows the
  // reviewer to the other through sync, where it may make no sense — a Mac
  // shortcut on a Windows box — so the list is also what makes a stored choice
  // valid here.
  const PLATFORM_SHORTCUTS = {
    mac: ["fn", "control", "rightCommand", "bothCommands", "custom"],
    windows: ["winH", "custom"],
    other: ["custom"],
  };
  const HINT_MS = 6000;

  /** Mac, Windows or neither. userAgentData where there is one, the UA string where there is not. */
  function platformKind() {
    const platform = String(navigator.userAgentData?.platform || navigator.userAgent || "");
    if (/mac|iphone|ipad|ipod/i.test(platform)) return "mac";
    if (/win/i.test(platform)) return "windows";
    return "other";
  }

  /** The shortcut in force here: what the reviewer chose, or this platform's default. */
  function shortcutId() {
    const here = PLATFORM_SHORTCUTS[platformKind()];
    const chosen = prefs.speech?.shortcut;
    return here.includes(chosen) ? chosen : here[0];
  }

  /** The keys and the words for them: a preset's own, or the reviewer's. */
  function dictationSteps() {
    const id = shortcutId();
    if (id !== "custom") return { caps: SHORTCUTS[id].caps, line: SHORTCUTS[id].line };
    const keys = (prefs.speech?.keys || "").trim();
    // Nothing typed yet is not a shortcut anyone can follow, so it says the
    // only true thing left: start it however you start it.
    if (!keys) return { caps: [], line: "Start your system's dictation, then speak. Text lands here." };
    // "fn + K" is two keys to press, and reads as two caps.
    return { caps: keys.split("+").map((k) => k.trim()).filter(Boolean), line: `Press ${keys}, then speak. Text lands here.` };
  }

  /**
   * The instruction, drawn: the keys as caps, then the sentence that names
   * them. The caps are hidden from screen readers — a row of symbols is not
   * something to read aloud, and the sentence after them says the same thing
   * in words.
   */
  function paintDictation(into) {
    const { caps, line } = dictationSteps();
    into.textContent = "";
    for (const cap of caps) {
      const k = el("kbd", "cap");
      k.textContent = cap;
      k.setAttribute("aria-hidden", "true");
      into.append(k);
    }
    into.append(line);
    return into;
  }
  /** Whether the reviewer has ever said which shortcut is theirs. */
  const shortcutKnown = () => PLATFORM_SHORTCUTS[platformKind()].includes(prefs.speech?.shortcut);

  /**
   * The card the mic opens the first time. A grey line under the field is easy
   * to miss and impossible to argue with — and the guess in it is wrong for
   * anyone who has rebound the Globe key. This says the same thing where it
   * cannot be missed, and puts the correction in the same place as the claim.
   *
   * Once the shortcut is known the card stops appearing: the mic goes back to
   * focusing the field and writing the line, which is all a reviewer who
   * already knows the keys wants from it.
   */
  function openDictation(field, { onDone } = {}) {
    if ($(".modal")) return;
    const kind = platformKind();
    const options = PLATFORM_SHORTCUTS[kind];
    // Where the shortcut actually lives. Choosing one here changes nothing on
    // the machine — a reviewer who reads this picker as a setting will pick
    // the keys they want, press them, and get nothing.
    const where = kind === "mac"
      ? "Picking here does not change your Mac — it only tells BMQ what to remind you of. The real switch is System Settings → Keyboard → Dictation, which is also where dictation is turned on in the first place."
      : kind === "windows"
        ? "Picking here does not change Windows — it only tells BMQ what to remind you of. The real switch is Settings → Accessibility → Speech."
        : "Picking here does not change your system — it only tells BMQ what to remind you of. The real switch is in your keyboard settings.";

    const m = el("div", "modal", `<div class="box">
      <button class="x" data-act="close" aria-label="Close">✕</button>
      <h2>Dictate into this note</h2>
      <p class="lede">BMQ records nothing and asks for no microphone, and this button does not start anything. Your computer listens, and you start it with the keys below — what it types lands in the note as if you had typed it.</p>
      ${options.length > 1 ? `<label for="dictShortcut">Which keys you press</label>
      <select id="dictShortcut">${options.map((id) => `<option value="${id}"${shortcutId() === id ? " selected" : ""}>${esc(SHORTCUTS[id].name)}</option>`).join("")}</select>` : ""}
      <div id="dictKeysBox" class="${shortcutId() === "custom" ? "" : "hide"}">
        <label for="dictKeys">Which keys?</label>
        <input type="text" id="dictKeys" maxlength="40" autocomplete="off" placeholder="fn + K" value="${esc(prefs.speech?.keys || "")}">
      </div>
      <p class="outcome keys" id="dictLine"></p>
      <p class="fine">${esc(where)}</p>
      <p class="fine">${writingWorks()
        ? `${esc(providerName())} takes no audio, so the mic cannot record into a note. Pick a provider that does and it will.`
        : "With your own API key, this mic records instead — press it, speak, press it again, and what you said is written into the note. The same key adds Tidy and Summarize."}</p>
      <div class="row2">
        <button class="btn-p" type="button" data-act="dictate">Got it — now press those keys</button>
        <button class="btn-t" type="button" data-act="key">${writingWorks() ? "Change provider" : "Use an API key instead"}</button>
      </div>
    </div>`);
    root.appendChild(m);

    const close = asDialog(m, () => {
      m.remove();
      // asDialog hands the focus back to whatever opened the dialog, which is
      // the mic. Here the next thing to happen is speech, and speech goes
      // wherever the caret is — so the field takes it back, a tick later.
      setTimeout(() => field?.focus({ preventScroll: true }), 0);
      onDone?.();
    });

    const keysBox = $("#dictKeysBox", m);
    const keys = $("#dictKeys", m);
    const redraw = () => paintDictation($("#dictLine", m));
    redraw();

    // The line under the picker is the answer to it, so it changes with it.
    $("#dictShortcut", m)?.addEventListener("change", async (e) => {
      keysBox.classList.toggle("hide", e.target.value !== "custom");
      await savePrefs({ speech: { shortcut: e.target.value } });
      redraw();
      if (e.target.value === "custom") keys.focus();
    });
    // Typed, not recorded: sync storage counts writes, so the keystrokes are
    // let go of before one is spent.
    let typing = null;
    keys.addEventListener("input", () => {
      clearTimeout(typing);
      typing = setTimeout(async () => { await savePrefs({ speech: { keys: keys.value.trim() } }); redraw(); }, 400);
    });
    $('[data-act="close"]', m).onclick = close;
    // The other half of the answer: this card is what the mic does without a
    // key, and the way to the one that records should not be a scavenger hunt.
    $('[data-act="key"]', m).onclick = () => { m.remove(); openSettings(); };
    $('[data-act="dictate"]', m).onclick = async () => {
      clearTimeout(typing);
      // Whatever is on screen is the answer, including the one nobody touched:
      // pressing this is what settles it, so the card stops asking.
      await savePrefs({ speech: { shortcut: shortcutId(), keys: keys.value.trim() } });
      close();
    };
  }


  let root = null, ui = {}, me = null, items = [], review = true, card = null, ghost = null, panelOpen = false, light = null;
  // The id of a note waiting to be pointed at something again, and the toast
  // that says so. A note whose element has moved is the reviewer's to fix:
  // they can see where the thing went, and BMQ cannot.
  let repoint = null, repointSaid = null;
  // Markers off, while the page underneath them is being looked at. Browse
  // does this too, but Browse also gives the page its clicks back — this is
  // for reading the page with review still on. Per mount, so a reload always
  // brings them back: markers nobody can find are worse than markers in the
  // way.
  let marksOff = false;
  // What the panel is showing: "all", or one priority.
  let filter = "all", query = "", order = "written";
  // Notes the reviewer has ticked in the panel, by id. A selection is what
  // they are doing this minute, so it is not stored and does not survive the
  // overlay — but it does survive a repaint, which is why it is ids and not
  // note objects.
  const picked = new Set();
  // What the reviewer is looking at, in their own words ("v3", "sprint 12").
  // Kept per origin in sync, so their other machine says the same thing.
  let version = "";
  // Where notes go. Filled from background.js so the copy names the reviewer's
  // actual destination instead of hard-coding one.
  const NO_DEST = { name: "your tool", words: { container: "project", item: "note" } };
  let dest = { ...NO_DEST };
  // Per-note send state that only matters while a batch is in flight.
  // Anything worth keeping (sent, lastError) lives on the note itself.
  let sending = false;
  let hint = null; // { html, error } — survives panel re-renders while sending
  // A tool is connected and a place was chosen. Without it, BMQ makes reports
  // and never mentions sending.
  let linked = false;
  let connected = false;
  let destContainer = "";
  // Preferences from background.js. The API key is never among them.
  let prefs = { writing: { mode: "off", provider: "anthropic", hasKey: false }, speech: { shortcut: "", keys: "" }, viewport: { devices: null }, reports: { labels: [], pageSize: "A4", screenshots: true, reporter: true, crop: "context" }, destinations: { autoSend: false } };
  let providers = [];
  const liveStatus = new Map();

  const css = `
    :host { all: initial; --bmq-font: "BMQ Plus Jakarta Sans", "Plus Jakarta Sans", Inter, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; }
    * { box-sizing: border-box; font-family: var(--bmq-font); }
    button { cursor: pointer; }

    /* One focus language for the whole overlay. Chrome's own blue ring was
       showing on everything except the bar, which had a lime one. Ink reads on
       the lime primary and on the dark bar; the lime halo reads on white. */
    :where(button, input, select, textarea, a, [tabindex]):focus-visible {
      outline: 2px solid #0e0f0c;
      outline-offset: 2px;
      box-shadow: 0 0 0 5px rgba(159,232,112,.6);
    }
    .bar :where(button, [tabindex]):focus-visible { outline-color: #9fe870; box-shadow: 0 0 0 5px rgba(159,232,112,.28); }

    /* A press should be felt. Nothing here moves far enough to shift a layout. */
    :where(.btn-p, .btn-s, .btn-t, .chip, .opt, .dest, .x, .ico, .link):active { transform: scale(.97); }
    .marker:active { transform: scale(1.04); }
    :where(.btn-p, .btn-s, .btn-t, .chip, .opt, .dest, .x, .link) { transition: transform .1s ease, background .14s ease, color .14s ease, border-color .14s ease; }
    /* Motion. Everything arrives from where it belongs; nothing travels far,
       and nothing takes longer than a glance. All of it is off under
       prefers-reduced-motion, at the end of this stylesheet. */
    @keyframes bmq-rise { from { opacity: 0; transform: translateY(10px) } to { opacity: 1; transform: none } }
    @keyframes bmq-pop { from { opacity: 0; transform: scale(.96) translateY(6px) } to { opacity: 1; transform: none } }
    @keyframes bmq-fade { from { opacity: 0 } to { opacity: 1 } }
    @keyframes bmq-panel-in { from { transform: translateX(100%) } to { transform: none } }
    @keyframes bmq-panel-out { from { transform: none } to { transform: translateX(100%) } }
    /* Bottom, not transform: the toast is centred with one already, and the
       shifted variant moves it again to clear the panel. */
    @keyframes bmq-toast-in { from { opacity: 0; bottom: 66px } to { opacity: 1; bottom: 80px } }
    @keyframes bmq-drop { 0% { opacity: 0; transform: scale(.4) } 60% { transform: scale(1.14) } 100% { opacity: 1; transform: none } }

    .layer { position: absolute; top: 0; left: 0; width: 0; height: 0; z-index: 2147483000; }
    /* The highlight travels between elements rather than teleporting — but
       not on the way in, or it would fly across the page from wherever it was
       last. */
    .hover.fixed { position: fixed; }
    .hover { position: absolute; border: 2px solid #0e0f0c; border-radius: 6px; background: rgba(159,232,112,.14); pointer-events: none; z-index: 2147483000;
      transition: left .12s ease-out, top .12s ease-out, width .12s ease-out, height .12s ease-out; }
    .hover.jump { transition: none; }
    .hover .tag { position: absolute; left: -2px; top: -26px; background: #0e0f0c; color: #9fe870; font: 600 12px/16px var(--bmq-font); padding: 4px 10px; border-radius: 999px; white-space: nowrap; }
    .hover.low .tag { top: auto; bottom: -26px; }
    /* The cover over an embedded page: visible enough to explain itself,
       quiet enough to see the embed through. */
    .frame { animation: bmq-fade .2s ease-out both; position: absolute; border: 2px dashed #0e0f0c; border-radius: 8px; background: rgba(232,235,230,.55); cursor: pointer; display: flex; align-items: flex-start; justify-content: center; padding: 8px; }
    .frame .lab { background: #0e0f0c; color: #9fe870; font: 600 12px/16px var(--bmq-font); padding: 4px 10px; border-radius: 999px; white-space: nowrap; max-width: 100%; overflow: hidden; text-overflow: ellipsis; }
    .frame .lab a { color: #9fe870; }
    /* Only a marker that has just appeared: the eye should follow the one
       that was added, not every one on the screen at every repaint. */
    .marker.new { animation: bmq-drop .3s cubic-bezier(.34,1.4,.64,1) backwards; }
    /* Approximate: BMQ could not find the element and put the marker where the
       note was written. A dashed 2px border on a 30px circle reads as a cog,
       and worse inside a device frame, where the wall scales it down. Muted
       and solid instead: the same shape, plainly less certain. */
    .marker.approx { background: #56594f; color: #e8ebe6; opacity: .92; }
    /* Several notes on the same thing. A ring rather than a number of its own,
       so it never reads as note number 3. */
    .marker.many { background: #0e0f0c; color: #9fe870; box-shadow: 0 0 0 3px #9fe870, 0 0 0 4px #0e0f0c; }
    .card.pile { width: 300px; }
    .pile-list { display: flex; flex-direction: column; gap: 2px; margin-top: 8px; }
    .pile-row { display: grid; grid-template-columns: 26px 1fr; gap: 10px; align-items: center; width: 100%; text-align: left; background: none; border: 0; padding: 6px 4px; border-radius: 12px; font: inherit; color: inherit; }
    .pile-row:hover { background: #e8ebe6; }
    .pile-row .num { width: 26px; height: 26px; border-radius: 50%; background: #0e0f0c; color: #9fe870; display: grid; place-items: center; font: 700 12px/1 var(--bmq-font); }
    .pile-row .t { font: 600 14px/20px var(--bmq-font); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .marker { position: absolute; width: 30px; height: 30px; margin: -15px 0 0 -15px; border-radius: 50%; background: #0e0f0c; color: #9fe870; border: 2px solid #fff;
      box-shadow: 0 2px 10px rgba(14,15,12,.35); display: grid; place-items: center; font: 700 13px/1 var(--bmq-font); z-index: 2147483001; }
    /* display:grid beats the browser's own [hidden]. The composer's own marker
       is hidden while the note is being written on a device — its coordinates
       are that phone's, and drawn out here they land on another one. */
    .marker[hidden] { display: none; }
    .marker.sent { background: #9fe870; color: #0e0f0c; }
    .marker:hover, .marker.active { transform: scale(1.12); }
    .card.fixed { position: fixed; }

    /* The note itself, to its own Figma: what a second press on a marker
       opens. 372 wide, 10px corners, the note's number and labels over the
       title, the picture it was written with, and one row of actions — three
       round icons and Retake as the black pill. */
    .card.detail { width: 372px; padding: 24px 0 10px; border-radius: 10px; font: 400 13px/18px var(--bmq-font); }
    .card.detail .d-x { position: absolute; right: 10px; top: 9px; width: 20px; height: 20px; padding: 0; border: 0; background: transparent; }
    .card.detail .d-x .glyph { display: block; width: 20px; height: 20px; background: #0e0f0c; opacity: .35;
      -webkit-mask: var(--glyph) center / contain no-repeat; mask: var(--glyph) center / contain no-repeat; transition: opacity .15s ease-out; }
    .card.detail .d-x:hover .glyph { opacity: 1; }
    .card.detail .d-head { padding: 0 24px 6px; }
    .card.detail .d-meta { display: flex; flex-wrap: wrap; align-items: baseline; gap: 10px; margin-bottom: 6px; font: 500 14px/normal var(--bmq-font); }
    .card.detail .d-meta .n { color: rgba(0,0,0,.6); }
    .card.detail .d-meta .tag { color: #666; }
    .card.detail .d-meta .tag.must { color: #a72027; } .card.detail .d-meta .tag.should { color: #454745; } .card.detail .d-meta .tag.nice { color: #2b7a3d; }
    .card.detail .d-who { display: flex; align-items: center; gap: 6px; margin-bottom: 8px; font: 400 12px/16px var(--bmq-font); color: #9a9c99; }
    .card.detail .d-who .av, .card.detail .d-who .av svg { width: 18px; height: 18px; border-radius: 50%; display: block; }
    .card.detail .d-meta .out { font: 500 12px/16px var(--bmq-font); color: #0e0f0c; }
    .card.detail h4 { margin: 0; padding: 0; font: 600 18px/normal var(--bmq-font); color: #000; }
    .card.detail .d-desc { margin: 10px 0 0; white-space: pre-wrap; font: 400 13px/18px var(--bmq-font); color: rgba(0,0,0,.8); }
    .card.detail .fine { display: block; margin: 8px 0 0; font: 400 12px/16px var(--bmq-font); color: #666; }
    .card.detail .fine.warn { color: #a72027; }
    .card.detail .fine.ok { color: #2b7a3d; }
    .card.detail .d-shot { margin: 10px 24px 0; height: 202px; border-radius: 8px; overflow: hidden; background: #f2f3f1; }
    .card.detail .d-shot .shots { display: grid; grid-template-columns: 1fr; height: 100%; gap: 2px; }
    .card.detail .d-shot .shots.two { grid-template-columns: 1fr 1fr; }
    .card.detail .d-shot figure { position: relative; margin: 0; height: 100%; overflow: hidden; }
    /* The crop is already framed around the element, so show all of it rather
       than filling the window with the middle of it. */
    .card.detail .d-shot img { display: block; width: 100%; height: 100%; object-fit: contain; object-position: center; }
    .card.detail .d-shot figcaption { position: absolute; left: 6px; bottom: 6px; padding: 2px 8px; border-radius: 999px;
      background: rgba(14,15,12,.72); color: #fff; font: 600 11px/15px var(--bmq-font); }
    .card.detail .d-acts { display: flex; align-items: center; gap: 10px; padding: 8px 24px 0; }
    .card.detail .d-icons { display: flex; align-items: center; gap: 10px; flex: 1 0 0; min-width: 0; }
    .card.detail .d-ico { width: 32px; height: 32px; padding: 0; display: grid; place-items: center; border: 0; border-radius: 40px; background: #fff; transition: background .15s ease-out; }
    .card.detail .d-ico .glyph { width: 24px; height: 24px; background: #0e0f0c; opacity: .75;
      -webkit-mask: var(--glyph) center / contain no-repeat; mask: var(--glyph) center / contain no-repeat; transition: opacity .15s ease-out, background .15s ease-out; }
    .card.detail .d-ico:hover { background: #f2f3f1; }
    .card.detail .d-ico:hover .glyph { opacity: 1; }
    .card.detail .d-ico.del:hover .glyph { background: #a72027; opacity: 1; }
    .card.detail .d-ico[aria-pressed="true"] { background: #9fe870; }
    .card.detail .d-ico[aria-pressed="true"] .glyph { opacity: 1; }
    .card.detail .d-retake { height: 29px; min-width: 102px; padding: 0 14px; border: 0; border-radius: 40px; background: #000; color: #fff;
      font: 600 13px/normal var(--bmq-font); transition: opacity .15s ease-out; }
    .card.detail .d-retake:hover { opacity: .85; }
    .card.detail .d-retake:disabled { opacity: .45; }
    .card.detail .d-open { display: block; width: 100%; height: 100%; padding: 0; border: 0; background: none; cursor: zoom-in; }
    .card.detail .d-open:focus-visible { outline: 2px solid #0e0f0c; outline-offset: -2px; }
    .card.detail .d-status { padding: 0 24px; }

    /* The picture, full window: over everything, including the wall and the
       card it was opened from. */
    .lightbox { position: fixed; inset: 0; z-index: 2147483020; display: grid; grid-template-rows: auto 1fr;
      background: rgba(14,15,12,.88); animation: bmq-fade .16s ease-out both; }
    .lightbox .lb-top { display: flex; align-items: center; gap: 12px; padding: 12px 16px; color: #e8ebe6; }
    .lightbox .lb-cap { flex: 1 0 0; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font: 600 13px/18px var(--bmq-font); }
    .lightbox .lb-tools { display: flex; align-items: center; gap: 8px; }
    .lightbox .lb-b { height: 32px; min-width: 32px; padding: 0 12px; border: 0; border-radius: 40px; background: rgba(255,255,255,.14); color: #fff;
      font: 600 13px/32px var(--bmq-font); transition: background .15s ease-out; }
    .lightbox .lb-b:hover { background: rgba(255,255,255,.28); }
    .lightbox .lb-b[hidden] { display: none; }
    .lightbox .lb-x { display: grid; place-items: center; padding: 0; }
    .lightbox .lb-x .glyph { width: 20px; height: 20px; background: #fff;
      -webkit-mask: var(--glyph) center / contain no-repeat; mask: var(--glyph) center / contain no-repeat; }
    .lightbox .lb-stage { display: grid; place-items: center; overflow: hidden; padding: 0 16px 16px; }
    .lightbox .lb-stage img { max-width: 100%; max-height: 100%; border-radius: 8px; background: #fff; cursor: zoom-in;
      box-shadow: 0 24px 64px rgba(0,0,0,.5); }
    /* Its own pixels, with room to move around a picture bigger than the window. */
    .lightbox .lb-stage.actual { overflow: auto; place-items: start center; }
    .lightbox .lb-stage.actual img { max-width: none; max-height: none; cursor: zoom-out; }
    @media (prefers-reduced-motion: reduce) { .lightbox { animation: none; } .lightbox .lb-b { transition: none; } }

    .card.detail .d-status:empty { display: none; }
    @media (prefers-reduced-motion: reduce) {
      .card.detail .d-ico, .card.detail .d-ico .glyph, .card.detail .d-retake, .card.detail .d-x .glyph { transition: none; }
    }

    /* The composer, to the design: one field, a toolbar under it, one button.
       320 wide, 10px corners, and the toolbar floating on the card's own
       translucent white. */
    .card.compose { width: 320px; padding: 2px 0 0; background: #fff; border-radius: 10px;
      box-shadow: 0 16px 48px rgba(14,15,12,.22); }
    .card.compose .note-head { position: relative; display: grid; place-items: center; padding: 10px 0; }
    .card.compose .note-grip { width: 36px; height: 3px; padding: 0; border: 0; border-radius: 40px; background: #d9d9d9; cursor: grab; }
    .card.compose .note-grip:hover { background: #b9bbb7; }
    .card.compose.moving .note-grip { cursor: grabbing; }
    .card.compose.moving { user-select: none; }
    .card.compose .note-tags { padding: 3px 16px 0; min-height: 22px; font: 500 13px/19px var(--bmq-font); color: #008cff; white-space: pre-wrap; }
    /* Over the field, which is a positioned layer of its own. */
    .card.compose .note-x { position: absolute; right: 6px; top: 0; z-index: 4; width: 20px; height: 20px; padding: 0; border: 0; background: transparent; }
    .card.compose .note-x .glyph { display: block; width: 20px; height: 20px; background: #0e0f0c; opacity: .35;
      -webkit-mask: var(--glyph) center / contain no-repeat; mask: var(--glyph) center / contain no-repeat; }
    .card.compose .note-x:hover .glyph { opacity: 1; }
    .card.compose .note-field { position: relative; padding: 3px 16px 0; min-height: 80px; }
    .card.compose .note-field textarea { width: 100%; min-height: 74px; border: 0; padding: 0; background: transparent; resize: none;
      font: 400 16px/23px var(--bmq-font); color: #0e0f0c; position: relative; z-index: 1; }
    .card.compose .note-field textarea::placeholder { color: rgba(0,0,0,.5); }
    .card.compose .note-field textarea:focus-visible { outline: none; box-shadow: none; }
    .card.compose .microw { padding: 0 16px; }
    .card.compose .err { padding: 0 16px; }
    .card.compose .note-embed { margin: 6px 0 0; padding: 0 16px; font: 400 12px/16px var(--bmq-font); color: #a72027; }
    .card.compose .note-embed a { color: #0e0f0c; }
    .card.compose .note-tools { display: flex; align-items: center; gap: 8px; margin: 0; padding: 8px 10px; border-top: 1px solid #ececec; border-radius: 0 0 10px 10px; background: #fff; }
    .card.compose .note-icons { display: flex; align-items: center; gap: 4px; flex: 1 1 auto; min-width: 0; }
    .card.compose .tool { width: 32px; height: 32px; flex: none; display: grid; place-items: center; padding: 0; border: 0; border-radius: 40px; background: transparent; }
    .card.compose .tool:disabled, .card.compose .tool.off { opacity: .35; }
    .card.compose .tool.off:hover { background: transparent; }
    .card.compose .tool .glyph { width: 20px; height: 20px; display: block; background: #0e0f0c;
      -webkit-mask: var(--glyph) center / contain no-repeat; mask: var(--glyph) center / contain no-repeat; }
    .card.compose .tool:hover, .card.compose .tool[aria-expanded="true"] { background: #fff; }
    .card.compose .tool[aria-pressed="true"] { background: #fff; }
    .card.compose .tool[aria-pressed="true"] .glyph { background: #008cff; }
    /* The composer's mic is one of its tools, and pulses in place. */
    .card.compose .mic.tool { position: relative; border: 0; background: transparent; }
    .card.compose .mic.tool .glyph { width: 20px; height: 20px; }
    .card.compose .mic.tool:hover { background: #fff; }
    .card.compose .mic.tool.on { background: #9fe870; border: 0; }
    .card.compose .mic.tool.on .glyph { background: #0e0f0c; }
    .card.compose .mic.tool.on::after { inset: -4px; }
    .card.compose .add { flex: none; width: 102px; height: 29px; border: 0; border-radius: 40px; background: #0e0f0c; color: #fff;
      padding: 0 10px; font: 600 13px/1 var(--bmq-font); }
    .card.compose .add:hover { background: #2a2c28; }
    .card.compose .add:disabled { opacity: .6; }
    .card.compose .tidy { margin: 0; }
    .card.compose .tidy .btn-t { padding: 6px 12px; font: 600 13px/18px var(--bmq-font); }
    .card.compose .discard { margin: 10px 16px 0; }
    /* The little lists the toolbar opens. */
    .note-menu { position: absolute; left: 12px; right: 12px; bottom: 54px; z-index: 3; background: #fff; border-radius: 12px; padding: 6px;
      box-shadow: 0 12px 32px rgba(14,15,12,.24); border: 1px solid #e8ebe6; animation: bmq-pop .16s ease-out both; }
    .note-menu .opt { display: flex; align-items: center; gap: 10px; width: 100%; text-align: left; padding: 7px 8px; border: 0; border-radius: 8px;
      background: transparent; font: 500 14px/20px var(--bmq-font); color: #0e0f0c; }
    .note-menu .opt:hover { background: #e8ebe6; }
    .note-menu .opt .box { width: 18px; height: 18px; flex: none; border-radius: 5px; border: 1px solid #c9ccc6; display: grid; place-items: center;
      font: 700 11px/1 var(--bmq-font); color: transparent; }
    .note-menu .opt[aria-checked="true"] .box { background: #008cff; border-color: #008cff; color: #fff; }
    @media (prefers-reduced-motion: reduce) { .note-menu { animation: none; } }
    .card { animation: bmq-pop .18s cubic-bezier(.22,.9,.3,1) both; position: absolute; z-index: 2147483003; width: 340px; background: #fff; color: #0e0f0c; border-radius: 24px; box-shadow: 0 16px 48px rgba(14,15,12,.22); padding: 24px; font-size: 14px; line-height: 20px; }
    .card h4 { margin: 0 0 4px; font: 600 16px/24px var(--bmq-font); padding-right: 28px; }
    .ctx { font: 400 12px/16px var(--bmq-font); color: #868685; margin-bottom: 12px; }
    .ctx.warn { color: #a72027; }
    .ctx a { color: #0e0f0c; }
    .card label { display: block; font: 600 14px/20px var(--bmq-font); margin: 12px 0 6px; }
    .card input[type=text], .card textarea { width: 100%; background: #fff; color: #0e0f0c; border: 1px solid #0e0f0c; border-radius: 12px; padding: 10px 14px; font: 400 15px/22px var(--bmq-font); }
    .card textarea { min-height: 78px; resize: vertical; }
    .card input:focus-visible, .card textarea:focus-visible { outline: 2px solid #0e0f0c; outline-offset: 1px; }
    .chips { display: flex; flex-wrap: wrap; gap: 6px; }
    .chip { border: 1px solid #c9ccc6; background: #fff; color: #454745; font: 600 13px/18px var(--bmq-font); padding: 4px 12px; border-radius: 999px; }
    .chip[aria-pressed="true"] { background: #0e0f0c; color: #9fe870; border-color: #0e0f0c; }
    .actions { display: flex; gap: 8px; margin-top: 18px; }
    .btn-p { background: #9fe870; color: #0e0f0c; border: 0; border-radius: 24px; padding: 11px 22px; font: 600 15px/22px var(--bmq-font); }
    .btn-p:hover { background: #cdffad; } .btn-p:disabled { opacity: .5; cursor: default; }
    .btn-s { background: #e8ebe6; color: #0e0f0c; border: 0; border-radius: 24px; padding: 11px 22px; font: 600 15px/22px var(--bmq-font); }
    .btn-t { background: #fff; color: #0e0f0c; border: 1px solid #0e0f0c; border-radius: 24px; padding: 7px 14px; font: 600 13px/18px var(--bmq-font); }
    .btn-t.del { color: #d03238; border-color: #d03238; }
    .x { position: absolute; top: 14px; right: 14px; width: 30px; height: 30px; border-radius: 50%; border: 0; background: #e8ebe6; color: #0e0f0c; font-size: 13px; }
    .shot { display: block; width: 100%; border-radius: 12px; margin: 10px 0 4px; border: 1px solid #e8ebe6; }
    .row { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; font: 400 12px/16px var(--bmq-font); color: #868685; margin-top: 8px; }
    .av { width: 28px; height: 28px; flex: none; display: block; border-radius: 10px; overflow: hidden; }
    .av svg { display: block; width: 100%; height: 100%; }
    .pill { display: inline-flex; font: 600 12px/16px var(--bmq-font); padding: 3px 10px; border-radius: 999px; background: #e8ebe6; color: #454745; }
    .pill.queued { background: #e8ebe6; color: #454745; }
    .pill.sending { background: #e2f6d5; color: #054d28; }
    .pill.failed { background: #fbe3e4; color: #a72027; }
    .why { font: 400 12px/16px var(--bmq-font); color: #a72027; margin-top: 4px; }
    .why.soft { color: #868685; }
    /* A label is a tile on its row now, not a pill, so the five coloured pills
       went with it. The one left says where a note went. */
    .pill.sent { background: #0e0f0c; color: #fff; }
    .msg { white-space: pre-wrap; font: 400 15px/22px var(--bmq-font); margin: 10px 0 0; }
    /* The bar (Mavcil 73-245): one pill standing on the bottom edge of the
       page, with a concave tail flaring out of each bottom corner — so it
       reads as attached to the edge rather than floating over it. */
    .bar { position: fixed; left: 50%; bottom: 0; z-index: 2147483002; display: flex; align-items: flex-end;
      animation: bmq-rise .3s cubic-bezier(.22,.9,.3,1) both;
      filter: drop-shadow(0 5.92px 14.8px rgba(11,27,43,.10)) drop-shadow(0 .74px 1.48px rgba(11,27,43,.04)); }
    .bar.placed { transition: left .3s cubic-bezier(.22,.8,.3,1); }
    /* Anything centred on the window has to make room for the panel. */
    .toast.shifted { transform: translateX(calc(-50% - var(--bmq-panel, 380px) / 2)); }
    /* The tail is the file's own shape, masked so it takes the pill's colour.
       One asset, mirrored for the other end. */
    .bar .tail { width: 13px; height: 16px; flex: none; background: #353739;
      -webkit-mask: var(--tail) center / contain no-repeat; mask: var(--tail) center / contain no-repeat; }
    .bar .tail.right { transform: scaleX(-1); }
    .bar .pill { height: 52px; width: 500px; max-width: 100%; flex: 1 1 auto; min-width: 0; display: flex; align-items: center; justify-content: space-between; gap: 12px;
      padding: 12px 20px; background: #353739; border-radius: 18px 18px 0 0; }
    /* Narrow, the labels give way before anything else: the switch and the
       icons are what the bar is for, and a truncated word still reads. */
    .bar .mode { display: flex; align-items: center; gap: 10px; flex: 0 1 auto; min-width: 0; }
    /* Narrow, the mode that is off gives way first: the lit one carries the
       count, and is the one worth the room. */
    .bar .lab { overflow: hidden; text-overflow: ellipsis; }
    .bar .lab { flex: none; }
    /* The lit one is the last thing to give, and only ever by truncating. */
    .bar.tight .lab.on { flex: 0 1 auto; min-width: 0; }
    .bar.snug .lab.off { display: none; }
    /* Too narrow for everything: the device wall needs a window it can put ten
       frames in, so its pair is what goes — the switch and the ✕ are what the
       bar is for. Nothing is allowed to overflow the pill, because what spills
       out of it lands on the label and eats its clicks. */
    .bar.tight .tools .ico[data-act="desktop"], .bar.tight .tools .ico[data-act="mobile"] { display: none; }
    .bar.snug .pill { gap: 10px; }
    .bar.tight .pill { padding: 12px 14px; gap: 8px; }
    .bar.tight .mode { gap: 8px; }
    .bar .tools { display: flex; align-items: center; gap: 20px; flex: none; }

    /* Icons are drawn as masks so state can colour them: the file bakes a
       colour into each export, and the viewport pair has to change. */
    .bar .glyph { display: block; width: 24px; height: 24px; flex: none; background: currentColor;
      -webkit-mask: var(--glyph) center / contain no-repeat; mask: var(--glyph) center / contain no-repeat; }
    /* A 38px disc behind whichever icon is under the cursor, the way the file
       has it — grown from nothing rather than appearing. */
    .bar .ico { position: relative; width: 24px; height: 24px; padding: 0; border: 0; background: transparent; display: grid; place-items: center;
      flex: none; color: rgba(255,255,255,.55); transition: color .14s ease; }
    .bar .ico::before { content: ""; position: absolute; width: 38px; height: 38px; border-radius: 50%; background: rgba(255,255,255,.14);
      opacity: 0; transform: scale(.6); transition: opacity .16s ease, transform .2s cubic-bezier(.34,1.5,.64,1); }
    .bar .ico:hover { color: #fff; }
    .bar .ico:hover::before, .bar .ico:focus-visible::before { opacity: 1; transform: none; }
    .bar .ico[aria-pressed="true"] { color: #fff; }
    .bar .ico[aria-pressed="true"]::before { opacity: .55; transform: none; }
    .bar .ico .glyph { position: relative; }
    .bar button:focus-visible { outline: 2px solid #99ff5d; outline-offset: 4px; border-radius: 6px; }
    @media (prefers-reduced-motion: reduce) { .bar .ico::before { transition: none; } }

    /* Browse and Feedback are the switch said in words, and each is also the
       way into that mode — Feedback brings the list with it. */
    .bar .lab { font: 400 14px/1 var(--bmq-font); white-space: nowrap; background: transparent; border: 0; padding: 0; margin: 0;
      transition: color .14s ease; }
    .bar .lab.off { color: rgba(255,255,255,.4); }
    .bar .lab.on { color: #fff; }
    .bar .lab:hover { color: #fff; }

    /* The switch, from the file's two frames. The knob is wider than the track
       and overhangs it; the indicator is a power symbol that opens from a bar
       into a ring as Feedback gives way to Browse. */
    .bar .sw { position: relative; width: 51px; height: 28px; padding: 0; border: 0; background: transparent; overflow: hidden; flex: none; }
    .bar .sw .track { position: absolute; top: 5px; left: 12px; width: 35px; height: 18px; border-radius: 42px; background: #6f6f6f;
      transition: background .22s ease, left .26s cubic-bezier(.34,1.4,.64,1); }
    .bar .sw[aria-checked="true"] .track { left: 3px; background: #99ff5d; }
    .bar .sw .well { position: absolute; top: 4px; left: 2px; width: 30px; height: 20px; border-radius: 99px;
      background: linear-gradient(184.898deg, rgba(0,0,0,.3) 14.407%, rgba(0,0,0,0) 87.75%), #787b7c;
      box-shadow: .161px .161px .645px 0 rgba(0,0,0,.3), inset .242px -.444px .605px 0 rgba(0,0,0,.19), inset 0 .202px .121px 0 rgba(255,255,255,.19);
      transition: left .26s cubic-bezier(.34,1.4,.64,1); }
    .bar .sw[aria-checked="true"] .well { left: 18px; }
    .bar .sw .knob { position: absolute; top: 5px; left: 3px; width: 28px; height: 18px; border-radius: 99px; background: #585d61;
      box-shadow: -.403px .605px .968px .847px rgba(0,0,0,.46), 1.048px 1.129px 2.339px 1.452px rgba(0,0,0,.25), .081px .806px .484px 0 rgba(0,0,0,.58),
        inset .282px 0 .484px 0 rgba(255,255,255,.44), inset -.081px .444px .363px .161px rgba(255,255,255,.12), inset -.121px -.363px .403px 0 rgba(0,0,0,.75),
        inset 0 -1.21px 1.048px 0 rgba(0,0,0,.37), inset -.524px .565px .968px 0 rgba(255,255,255,.25);
      display: grid; place-items: center; transition: left .26s cubic-bezier(.34,1.4,.64,1); }
    .bar .sw[aria-checked="true"] .knob { left: 19px; }
    .bar .sw .ind { width: 10px; height: 10px; border-radius: 20px; background: transparent; border: 1px solid #939799; box-sizing: border-box;
      transition: width .22s ease, height .22s ease, border-color .22s ease, border-width .22s ease, background .22s ease; }
    .bar .sw[aria-checked="true"] .ind { width: 4px; height: 10px; border-width: 0; background: #99ff5d; }
    /* Plus Jakarta's ascent and descent are lopsided, so centring the line box
       leaves the letters sitting low. Trim the box to the cap height and the
       baseline, and flex centring then centres what you actually see. */
    .bar .lab { text-box-trim: both; text-box-edge: cap alphabetic; text-box: trim-both cap alphabetic; }
    /* Everything reviewed in this browser, one row a prototype. */
    .reviews { display: flex; flex-direction: column; gap: 2px; margin: 4px 0 12px; max-height: 46vh; overflow: auto; }
    .rev { display: flex; align-items: center; gap: 12px; padding: 10px 12px; border-radius: 12px; }
    .rev:hover { background: #e8ebe6; }
    .rev.here { background: #e8ebe6; }
    .rev .rev-t { font: 600 15px/22px var(--bmq-font); display: flex; align-items: center; gap: 8px; }
    .rev .rev-m { font: 400 13px/18px var(--bmq-font); color: #868685; display: flex; flex-wrap: wrap; align-items: center; gap: 6px; margin-top: 2px; }
    .rev .btn-t { flex: none; }
    .panel.enter { animation: bmq-panel-in .26s cubic-bezier(.22,.8,.3,1) both; }
    .panel.leaving { animation: bmq-panel-out .2s ease-in both; }
    /* The panel follows its own Figma (Mavcil 85-1051): a grey tray carrying
       the title, the four tools and the search, and one white card under them
       holding the list and everything the list can be done with. */
    .panel { position: fixed; top: 0; right: 0; width: min(380px, 62vw); height: 100vh; z-index: 2147483002; background: #efefef; color: #0e0f0c;
      display: flex; flex-direction: column; gap: 14px; padding: 20px 8px 8px; box-shadow: -8px 0 32px rgba(14,15,12,.15); }
    .ph { padding: 0 12px; display: flex; align-items: center; gap: 14px; }
    .ph h3 { margin: 0; font: 500 24px/normal var(--bmq-font); letter-spacing: -1.2px; color: #000; flex: 1; }
    .ph .x { position: static; width: 24px; height: 24px; padding: 0; border: 0; background: transparent; display: grid; place-items: center; }
    .ph .x .glyph { display: block; width: 24px; height: 24px; background: #858585;
      -webkit-mask: var(--glyph) center / contain no-repeat; mask: var(--glyph) center / contain no-repeat; transition: background .14s ease; }
    .ph .x:hover .glyph, .ph .x[aria-pressed="true"] .glyph { background: #000; }
    /* One card, and the list scrolls inside it rather than past it. */
    .pcard { flex: 1; min-height: 0; background: #fff; border-radius: 10px; padding: 12px; display: flex; flex-direction: column; gap: 20px; }
    .list { flex: 1; min-height: 0; overflow: auto; }
    /* What the order sorted by, said out loud above each run of rows. */
    /* What the order sorted by, said out loud above each run of rows. */
    .grp { padding: 18px 0 8px; font: 600 11px/16px var(--bmq-font); letter-spacing: .08em; text-transform: uppercase; color: #7f7f7f; display: flex; align-items: center; gap: 8px; }
    .grp span { font: 500 11px/16px var(--bmq-font); letter-spacing: 0; text-transform: none; background: #f2f2f2; border-radius: 999px; padding: 1px 8px; }
    .grp:first-child { padding-top: 0; }
    /* A row is its label beside its body. The tiles are strung together by a
       short connector, so a list reads as one thread rather than as rows in a
       table — which is also why the connector belongs to the row below it and
       never crosses a grouping heading. */
    .item { display: flex; align-items: stretch; gap: 6px; }
    .item + .item { margin-top: 16px; position: relative; }
    .item + .item::before { content: ""; position: absolute; left: 12px; top: -16px; width: 4px; height: 16px; background: #f2f2f2; }
    /* The tile is the note's label, and pressing it is how the label is
       chosen — a note written without one shows a + rather than nothing,
       because an empty tile says only that something is missing. */
    .item .tile { flex: none; width: 28px; padding: 0 4px; border: 0; border-radius: 6px; background: #f2f2f2; display: grid; place-items: center; }
    .item .tile img { display: block; width: 20px; height: 20px; }
    .item .tile .glyph { display: block; width: 20px; height: 20px; background: #7d7d7d;
      -webkit-mask: var(--glyph) center / contain no-repeat; mask: var(--glyph) center / contain no-repeat; }
    .item .tile .ltr { font: 700 12px/1 var(--bmq-font); color: #7d7d7d; }
    .item .tile:hover, .item .tile[aria-expanded="true"] { background: #e6e6e6; }
    .item .body { flex: 1; min-width: 0; display: flex; align-items: center; gap: 14px; padding: 12px 12px 14px 14px; border-radius: 6px; background: #fff; transition: background .12s ease; }
    .item:hover .body, .item.picked .body { background: #f8f8f8; }
    /* The row opens the note, so the row is a button — a div with an onclick
       could not be reached by a keyboard at all. */
    .item .open { flex: 1; min-width: 0; display: block; width: 100%; text-align: left; background: none; border: 0; padding: 0; margin: 0; font: inherit; color: inherit; }
    .item .m { display: flex; align-items: center; gap: 7px; font: 400 11px/normal var(--bmq-font); color: rgba(0,0,0,.4); text-transform: uppercase; }
    .item .m .num { font-weight: 600; color: #000; }
    .item .m .dot { flex: none; width: 4px; height: 4px; border-radius: 50%; background: #d9d9d9; }
    .item .m .when { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .item .t { font: 500 14px/normal var(--bmq-font); color: #000; margin-top: 8px; }
    /* Only what the meta line has no room for, and only when there is any:
       how it went to the tool, how badly it is wanted, and the screen or the
       build when they are not the ones in front of you. */
    .item .st { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; margin-top: 8px; }
    .item .pick { flex: none; align-self: center; width: 18px; height: 18px; border-radius: 5px; border: 1.5px solid #cfcfcf; background: transparent;
      display: grid; place-items: center; font: 700 11px/1 var(--bmq-font); color: transparent; padding: 0; transition: background .12s ease, border-color .12s ease; }
    .item .pick[aria-checked="true"] { background: #0e0f0c; border-color: #0e0f0c; color: #fff; }
    .bulk { display: flex; align-items: center; gap: 20px; padding: 4px 0 9px; font: 500 14px/normal var(--bmq-font); letter-spacing: -.28px; }
    .bulk .n { flex: 1; min-width: 0; color: #7f7f7f; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .bulk .lnk, .bulk select { flex: none; background: transparent; border: 0; padding: 0; font: inherit; color: #7f7f7f; }
    .bulk .lnk:hover, .bulk select:hover { color: #000; }
    .bulk .lnk.del { color: #f33; }
    .bulk .lnk:focus-visible, .bulk select:focus-visible { outline: 2px solid #0e0f0c; outline-offset: 2px; border-radius: 4px; }
    .card .err { margin: 10px 0 0; font: 600 13px/18px var(--bmq-font); color: #a72027; }
    .discard { animation: bmq-pop .16s ease-out both; margin-top: 10px; padding: 12px 14px; background: #fbe3e4; border-radius: 12px; font: 600 13px/18px var(--bmq-font); color: #a72027; }
    .discard .grow { display: block; margin-bottom: 10px; }
    .discard .row2 { display: flex; gap: 8px; }
    .discard .btn-t { background: transparent; }
    .card.nudge { animation: bmq-nudge 320ms ease-out; }
    @keyframes bmq-nudge { 0%, 100% { transform: translateX(0) } 20% { transform: translateX(-5px) } 55% { transform: translateX(5px) } 80% { transform: translateX(-2px) } }
    @media (prefers-reduced-motion: reduce) { .card.nudge { animation: none; } }
    .hint .link, .err .link { background: none; border: 0; padding: 0 0 0 6px; font: 600 13px/18px var(--bmq-font); color: #0e0f0c; text-decoration: underline; cursor: pointer; }
    .note-menu.wide { width: 280px; }
    .note-menu .opt.line { display: block; text-align: left; }
    .note-menu .opt.line span { display: block; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    /* A pasted picture, while the note is being written. Small, so the card
       stays a card: the note is the point, the picture is a reference. */
    .note-menu.wide { width: 280px; }
    .note-menu .opt.line { display: block; text-align: left; }
    .note-menu .opt.line span { display: block; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .ref-shelf { position: relative; margin: 8px 0 0; }
    .ref-shelf img { display: block; width: 100%; max-height: 140px; object-fit: contain; object-position: left; background: #e8ebe6; border-radius: 12px; border: 1px solid #e8ebe6; }
    .ref-shelf .x { position: absolute; top: 6px; right: 6px; width: 24px; height: 24px; border-radius: 50%; border: 0; background: #0e0f0c; color: #f4f4f4; font: 600 12px/1 var(--bmq-font); display: grid; place-items: center; padding: 0; }
    .ref { margin: 10px 0 0; }
    .ref img { width: 100%; border-radius: 12px; border: 1px solid #e8ebe6; display: block; }
    .ref figcaption { font: 600 11px/16px var(--bmq-font); color: #868685; margin-top: 4px; }
    .shots { display: grid; gap: 10px; margin-top: 10px; }
    .shots.two { grid-template-columns: 1fr 1fr; }
    .shots figure { margin: 0; }
    .shots figcaption { font: 600 11px/16px var(--bmq-font); color: #868685; margin-top: 4px; }
    .shots img { width: 100%; border-radius: 12px; border: 1px solid #e8ebe6; display: block; }
    .find { display: flex; gap: 5px; padding: 0 12px; align-items: stretch; }
    .find input { flex: 1; min-width: 0; background: #fff; color: #0e0f0c; border: 1px solid #eee; border-radius: 50px; padding: 12px 16px;
      font: 400 14px/normal var(--bmq-font); letter-spacing: -.56px; }
    .find input::placeholder { color: rgba(0,0,0,.4); }
    .find input::-webkit-search-cancel-button { -webkit-appearance: none; appearance: none; }
    /* The chips that used to sit under the search — All, and one per priority
       — are behind this button now. A row of them was a row of counts nobody
       read, and the design has one control where they were. */
    .find .sift { flex: none; width: 36px; background: #fff; border: 1px solid #eee; border-radius: 50px; display: grid; place-items: center; padding: 0; }
    .find .sift .glyph { display: block; width: 20px; height: 20px; background: #858585;
      -webkit-mask: var(--glyph) center / contain no-repeat; mask: var(--glyph) center / contain no-repeat; transition: background .14s ease; }
    .find .sift[aria-expanded="true"] { border-color: #000; }
    .find .sift[aria-expanded="true"] .glyph, .find .sift:hover .glyph { background: #000; }
    /* Narrowed or reordered, the button says so without being opened. */
    .find .sift.on::after { content: ""; position: absolute; margin: -22px 0 0 22px; width: 6px; height: 6px; border-radius: 50%; background: #000; }
    .pick-crop { background: #fff; color: #0e0f0c; border: 1px solid #0e0f0c; border-radius: 12px; padding: 5px 8px; font: 600 12px/16px var(--bmq-font); }
    .pick-crop:focus-visible { outline: 2px solid #0e0f0c; outline-offset: 1px; }
    .find input:focus-visible, .find .sift:focus-visible { outline: 2px solid #0e0f0c; outline-offset: 1px; }
    /* What the sift button opens, and what a row's label tile opens: the same
       small menu, placed against whatever was pressed. */
    .pmenu { position: fixed; z-index: 2147483006; width: 232px; max-height: min(420px, calc(100vh - 120px)); overflow: auto;
      background: #fff; border: 1px solid #eee; border-radius: 12px; padding: 6px; box-shadow: 0 12px 32px rgba(14,15,12,.18);
      animation: bmq-pop .16s ease-out both; }
    .pmenu .opt { display: flex; align-items: center; gap: 10px; width: 100%; text-align: left; padding: 7px 8px; border: 0; border-radius: 8px;
      background: transparent; font: 500 14px/20px var(--bmq-font); color: #0e0f0c; }
    .pmenu .opt:hover { background: #f2f2f2; }
    .pmenu .opt img { width: 18px; height: 18px; flex: none; display: block; }
    .pmenu .opt .box { width: 18px; height: 18px; flex: none; border-radius: 5px; border: 1.5px solid #cfcfcf; display: grid; place-items: center;
      font: 700 11px/1 var(--bmq-font); color: transparent; }
    .pmenu .opt[aria-checked="true"] .box { background: #0e0f0c; border-color: #0e0f0c; color: #fff; }
    .pmenu .opt .n { margin-left: auto; color: #7f7f7f; font: 500 13px/20px var(--bmq-font); }
    .pmenu .pmenu-t { font: 600 11px/16px var(--bmq-font); letter-spacing: .08em; text-transform: uppercase; color: #7f7f7f; padding: 8px 8px 4px; }
    @media (prefers-reduced-motion: reduce) { .pmenu { animation: none; } }
    .pill.where { background: #fff; color: #454745; border: 1px solid #e8ebe6; }
    .pill.must { background: #fbe3e4; color: #a72027; } .pill.should { background: #e8ebe6; color: #454745; } .pill.nice { background: #e2f6d5; color: #054d28; }
    .empty { padding: 36px 24px; text-align: center; background: #f8f8f8; border-radius: 10px; color: #7f7f7f; font: 400 14px/20px var(--bmq-font); }
    .empty b { display: block; font: 500 16px/24px var(--bmq-font); color: #000; margin-bottom: 4px; }
    /* Black is the primary here, as on the composer and the note card: the
       design this panel follows has no lime in it. */
    .foot { flex: none; padding: 0; border-top: 0; display: flex; flex-direction: column; align-items: center; gap: 14px; }
    .foot .btn-p { width: 100%; background: #000; color: #fff; border: 0; border-radius: 8px; padding: 20px 16px;
      font: 500 16px/normal var(--bmq-font); letter-spacing: -.32px; }
    .foot .btn-p[disabled] { background: #cfcfcf; color: #fff; }
    .foot .btn-s { width: 100%; background: #fff; color: #000; border: 1px solid #e6e6e6; border-radius: 8px; padding: 16px;
      font: 500 15px/normal var(--bmq-font); letter-spacing: -.3px; }
    .foot .btn-s[disabled] { color: #cfcfcf; border-color: #f2f2f2; }
    .foot .lnk { background: transparent; border: 0; padding: 0; font: 500 14px/normal var(--bmq-font); letter-spacing: -.28px; color: #7f7f7f; }
    .foot .lnk:hover { color: #000; }
    .foot .lnk[disabled] { color: #cfcfcf; }
    .foot .lnk:focus-visible { outline: 2px solid #0e0f0c; outline-offset: 2px; border-radius: 4px; }
    .foot .row2 { display: flex; gap: 20px; justify-content: center; }
    .foot .hint { font: 400 12px/16px var(--bmq-font); color: #7f7f7f; text-align: center; margin: 0; }
    .foot .err { font: 400 12px/16px var(--bmq-font); color: #f33; text-align: center; margin: 0; }
    .foot .hint a { color: #000; }
    /* Never in the way: a hint goes on its own, so only a link inside one is
       clickable. */
    /* Every screen at once. A frame is a real viewport, so the page's own
       breakpoints answer it — which a narrowed column can never do. */
    .wall { position: fixed; inset: 0; z-index: 2147482900; background: #22241f; color: #f4f4f4; display: flex; flex-direction: column;
      animation: bmq-fade .18s ease-out both; }
    .wall-top { display: flex; align-items: center; gap: 14px; padding: 14px 18px; border-bottom: 1px solid rgba(255,255,255,.12); }
    .wall-top b { font: 600 16px/24px var(--bmq-font); }
    .wall-top .fine { flex: 1 1 auto; margin: 0; color: #9a9c99; font: 400 12px/16px var(--bmq-font); }
    .wall-top .zoom { display: flex; align-items: center; gap: 8px; font: 600 12px/16px var(--bmq-font); color: #9a9c99; }
    .wall-top select { background: #353739; color: #f4f4f4; border: 1px solid rgba(255,255,255,.2); border-radius: 10px; padding: 6px 8px; font: 600 12px/16px var(--bmq-font); }
    .wall-top .btn-t { background: transparent; color: #f4f4f4; border-color: rgba(255,255,255,.3); }
    .wall-top .x { position: static; background: rgba(255,255,255,.12); color: #f4f4f4; }
    /* Room at the bottom for the bar, which stays in front of all of this. */
    .wall-scroll { flex: 1 1 auto; overflow: auto; display: flex; align-items: flex-start; gap: 22px; padding: 22px 22px 96px; }
    /* The frame is its real size and then scaled, so the room it takes is the
       scaled size — otherwise every device would leave a gap the width of a
       phone next to it. */
    .wall .dev { margin: 0; flex: none; width: calc(var(--w) * 1px * var(--z, 1)); }
    /* A device arriving on the wall, and one leaving it. */
    .wall .dev.coming { animation: bmq-pop .24s cubic-bezier(.22,.9,.3,1) both; }
    .wall .dev.going { animation: bmq-pop .18s ease-in reverse both; }
    .wall .box { position: relative; width: 100%; height: calc(var(--h) * 1px * var(--z, 1)); }
    .wall .dev figcaption { display: flex; align-items: baseline; gap: 8px; margin: 0 0 8px; font: 600 13px/18px var(--bmq-font); }
    .wall .dev figcaption .px { color: #9a9c99; font-weight: 400; }
    .wall .dev figcaption .only { margin-left: auto; background: transparent; border: 1px solid rgba(255,255,255,.3); color: #f4f4f4;
      border-radius: 999px; width: 22px; height: 22px; display: grid; place-items: center; font: 600 11px/1 var(--bmq-font); padding: 0; align-self: center; }
    .wall .dev figcaption .only:hover { background: rgba(255,255,255,.12); }
    .wall .screen { position: absolute; top: 0; left: 0; width: calc(var(--w) * 1px); height: calc(var(--h) * 1px);
      background: #fff; border-radius: 14px; overflow: hidden; box-shadow: 0 14px 40px rgba(0,0,0,.35);
      transform: scale(var(--z, 1)); transform-origin: top left; }
    .wall .screen iframe { width: 100%; height: 100%; border: 0; display: block; }
    /* Inside the screen, so a marker sits where the note was written and is
       scaled with the frame it belongs to. */
    .wall .marks { position: absolute; inset: 0; pointer-events: none; }
    .wall .marks .marker { pointer-events: auto; }
    .wall .blocked { position: absolute; inset: 0; margin: 0; display: grid; place-items: center; padding: 24px; text-align: center;
      background: #e8ebe6; color: #454745; font: 400 14px/20px var(--bmq-font); }
    /* display:grid beats the browser's own [hidden], so say it here. */
    .wall .blocked[hidden] { display: none; }
    @media (prefers-reduced-motion: reduce) { .wall { animation: none; } }

    /* The widths, over the bar: the same dark plate the bar is drawn in. */
    /* Above the bar: a menu the bar opens must not be covered by it. */
    .picks { position: fixed; z-index: 2147483005; width: 300px; max-width: calc(100vw - 24px); max-height: min(560px, calc(100vh - 140px)); display: flex; flex-direction: column;
      padding: 10px; border-radius: 20px; background: #353739; color: #f4f4f4;
      box-shadow: 0 18px 44px rgba(14,15,12,.45); animation: bmq-pop .18s cubic-bezier(.22,.9,.3,1) both; }
    .picks-list { flex: 1 1 auto; overflow: auto; min-height: 0; }
    .picks-f { flex: none; display: flex; align-items: center; gap: 10px; padding: 8px 6px 2px; }
    .picks-f .btn-t { background: transparent; color: #f4f4f4; border-color: rgba(255,255,255,.3); }
    .picks-f .fine { margin: 0; font: 400 11px/15px var(--bmq-font); color: #9a9c99; }
    .picks-t { flex: none; font: 600 11px/16px var(--bmq-font); letter-spacing: .08em; text-transform: uppercase; color: #9a9c99; padding: 4px 10px 8px; }
    .picks .size { display: grid; grid-template-columns: 20px 1fr auto; align-items: center; gap: 2px 10px; width: 100%; text-align: left; padding: 8px 10px; border: 0; border-radius: 12px; background: transparent; color: #f4f4f4; }
    .picks .size:hover { background: rgba(255,255,255,.08); }
    .picks .size .box { width: 20px; height: 20px; border-radius: 6px; border: 1px solid rgba(255,255,255,.4); display: grid; place-items: center;
      font: 700 12px/1 var(--bmq-font); color: transparent; transition: background .12s ease, border-color .12s ease; }
    .picks .size[aria-checked="true"] .box { background: #99ff5d; border-color: #99ff5d; color: #0e0f0c; }
    .picks .size .nm { font: 600 14px/20px var(--bmq-font); }
    .picks .size .px { font: 600 13px/20px var(--bmq-font); color: #9a9c99; }
    .picks .size .note { grid-column: 2 / -1; font: 400 12px/16px var(--bmq-font); color: #9a9c99; }
    /* Off is dimmed, not recoloured: the name stays readable either way. */
    .picks .size[aria-checked="false"] .nm { color: #9a9c99; }
    @media (prefers-reduced-motion: reduce) {
      .picks, .wall .dev.coming, .wall .dev.going { animation: none; }
      .picks .size .box, .item .pick { transition: none; }
    }
    .coach { animation: bmq-pop .22s cubic-bezier(.22,.9,.3,1) both; position: fixed; z-index: 2147483006; max-width: 300px; background: #0e0f0c; color: #fff; border-radius: 24px; padding: 16px 20px; box-shadow: 0 16px 40px rgba(14,15,12,.4); font: 400 14px/20px var(--bmq-font); pointer-events: none; }
    .coach a, .coach button { pointer-events: auto; }
    .coach .tour-acts { margin-top: 12px; gap: 8px; align-items: center; }
    .coach .tour-acts .btn-t { padding: 6px 14px; }
    .coach .tour-acts .link { background: none; border: 0; padding: 0; font: 600 13px/18px var(--bmq-font); color: #9fe870; text-decoration: underline; text-underline-offset: 3px; }
    .coach b { display: block; font: 600 15px/22px var(--bmq-font); color: #9fe870; margin-bottom: 2px; }
    .coach .step { font: 600 11px/16px var(--bmq-font); color: #868685; letter-spacing: .06em; text-transform: uppercase; margin-bottom: 6px; }
    .modal { animation: bmq-fade .16s ease-out both; position: fixed; inset: 0; z-index: 2147483005; background: rgba(14,15,12,.55); display: grid; place-items: center; padding: 24px; }
    .modal .box { animation: bmq-pop .22s cubic-bezier(.22,.9,.3,1) both; position: relative; background: #fff; color: #0e0f0c; border-radius: 24px; padding: 32px; width: 420px; max-width: 100%; max-height: 86vh; overflow: auto; }
    .modal h2 { margin: 0 0 6px; font: 600 24px/31px var(--bmq-font); letter-spacing: -.02em; }
    .modal .box.wide h2 { margin-bottom: 22px; }
    .modal .lede { margin: 0 0 20px; font: 400 15px/22px var(--bmq-font); color: #454745; }
    .modal label { display: block; font: 600 14px/20px var(--bmq-font); margin: 0 0 6px; }
    .modal input[type=text] { width: 100%; background: #fff; color: #0e0f0c; border: 1px solid #0e0f0c; border-radius: 12px; padding: 12px 16px; font: 400 16px/24px var(--bmq-font); }
    .modal input:focus-visible, .modal select:focus-visible, .modal textarea:focus-visible { outline: 2px solid #0e0f0c; outline-offset: 1px; }
    .modal .btn-p { width: 100%; margin-top: 16px; }
    .modal .x { position: absolute; top: 18px; right: 18px; }
    .modal .box.wide { width: 520px; }
    .modal .sec { border-top: 1px solid #e8ebe6; margin-top: 20px; padding-top: 16px; }
    .modal .sec:first-of-type { border-top: 0; margin-top: 4px; padding-top: 0; }
    .modal .sec h3 { margin: 0 0 12px; font: 600 16px/24px var(--bmq-font); }
    /* A settings section is a form: every control gets air above its label,
       and its footnotes read from the left like the rest of it. The centred
       .fine is for the first-run and connect cards, which are prose. */
    .modal .sec label { margin-top: 20px; margin-bottom: 8px; }
    .modal .sec h3 + label, .modal .sec > label:first-child { margin-top: 0; }
    .modal .sec .fine { text-align: left; margin-top: 8px; }
    .modal .sec .check { margin-top: 12px; }
    .modal .sec .row2 { margin-top: 12px; }
    .modal .sec .fine + .btn-t, .modal .sec .fine + .btn-p { margin-top: 12px; }
    .modal select { width: 100%; background: #fff; color: #0e0f0c; border: 1px solid #0e0f0c; border-radius: 12px; padding: 11px 14px; font: 400 15px/22px var(--bmq-font); }
    .modal input[type=password] { width: 100%; background: #fff; color: #0e0f0c; border: 1px solid #0e0f0c; border-radius: 12px; padding: 12px 16px; font: 400 16px/24px var(--bmq-font); }
    .modal .row2 { display: flex; gap: 8px; align-items: center; margin-top: 12px; }
    .modal .row2 input[type=text] { flex: 1; }
    .modal .grow { flex: 1; }
    .modal .fine.left { text-align: left; margin-top: 8px; }
    .modal .fine.warn { color: #a72027; }
    .modal .fine.ok { color: #054d28; }
    .modal .err { color: #a72027; font: 400 13px/18px var(--bmq-font); margin: 8px 0 0; min-height: 1px; }
    .switchrow { display: flex; align-items: flex-start; gap: 16px; margin: 14px 0 0; }
    .switchrow:first-of-type { margin-top: 0; }
    .switchrow.off { opacity: .45; }
    .switchrow .grow { flex: 1 1 auto; font: 400 14px/20px var(--bmq-font); color: #454745; }
    .switchrow .grow b { display: block; font: 600 15px/22px var(--bmq-font); color: #0e0f0c; }
    .switchrow .fine { margin: 4px 0 0; }
    .sw2:disabled { cursor: default; }
    .sw2 { flex: none; width: 48px; height: 28px; margin-top: 2px; border-radius: 999px; border: 1px solid #0e0f0c; background: #fff; padding: 2px; display: flex; align-items: center; transition: background .18s ease, border-color .18s ease; }
    .sw2 .knob { width: 22px; height: 22px; border-radius: 50%; background: #0e0f0c; transition: transform .22s cubic-bezier(.34,1.4,.64,1); }
    .sw2[aria-checked="true"] { background: #9fe870; border-color: #9fe870; }
    .sw2[aria-checked="true"] .knob { transform: translateX(20px); }
    .modal .check { display: flex; align-items: center; gap: 10px; margin-top: 14px; font: 400 15px/22px var(--bmq-font); }
    .modal .check input { width: 18px; height: 18px; flex: none; accent-color: #0e0f0c; }
    .modal .check.off { color: #868685; }
    .modal .av.big { width: 64px; height: 64px; border-radius: 50%; overflow: hidden; }
    .modal .av img, .bar .av img, .card .av img { display: block; width: 100%; height: 100%; object-fit: cover; }
    .modal .chip.set { display: inline-flex; align-items: center; gap: 6px; }
    .modal .chip.set button { border: 0; background: transparent; padding: 0; color: #868685; font: 600 12px/16px var(--bmq-font); cursor: pointer; }
    .modal .dests { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; margin: 16px 0 0; }
    .modal .dest { display: flex; flex-direction: column; gap: 2px; padding: 16px; border-radius: 16px; border: 0; background: #e8ebe6; text-align: left; font: inherit; }
    .modal .dest .nm { font: 600 15px/22px var(--bmq-font); }
    .modal .dest .soon { font: 600 12px/16px var(--bmq-font); color: #868685; }
    .modal .dest[disabled] { opacity: .55; cursor: default; }
    .modal .list { margin-top: 12px; border: 1px solid #e8ebe6; border-radius: 16px; max-height: 210px; overflow: auto; }
    .modal .opt { display: block; width: 100%; padding: 11px 16px; border: 0; background: #fff; text-align: left; font: 400 15px/22px var(--bmq-font); color: #0e0f0c; }
    .modal .opt:hover { background: #e8ebe6; }
    .modal .opt[aria-pressed="true"] { background: #0e0f0c; color: #fff; }
    .modal .outcome { margin-top: 16px; padding: 16px; border-radius: 16px; background: #e2f6d5; font: 400 15px/22px var(--bmq-font); }
    .modal .link { background: transparent; border: 0; color: #454745; font: 400 14px/20px var(--bmq-font); text-decoration: underline; padding: 8px 0; cursor: pointer; display: block; }
    .modal .hide { display: none; }
    .tidy { display: flex; align-items: center; gap: 10px; margin-top: 8px; }
    .tidy .fine { margin: 0; }

    /* Dictation is the machine's own, so there is nothing to paint while it
       runs — only the line under the field saying how to start it. */
    .field { position: relative; }
    .field textarea { padding-right: 40px; position: relative; z-index: 1; }
    .field .mic { position: absolute; right: 8px; bottom: 8px; z-index: 2; width: 28px; height: 28px; padding: 0; border: 1px solid #0e0f0c; border-radius: 50%; background: #fff; color: #0e0f0c; display: grid; place-items: center; }
    .mic .glyph, .mic svg { width: 15px; height: 15px; display: block; }
    /* Recording. The ring is the one thing on the card that moves, and it is
       off entirely under prefers-reduced-motion like everything else. */
    .mic.on { background: #9fe870; border-color: #9fe870; }
    .mic.on::after { content: ""; position: absolute; inset: -5px; border-radius: 50%; border: 2px solid #9fe870; animation: bmq-pulse 1.2s ease-out infinite; }
    @keyframes bmq-pulse { from { opacity: .7; transform: scale(.86) } to { opacity: 0; transform: scale(1.3) } }
    .mic.busy { opacity: .55; cursor: progress; }
    .microw .live { color: #0e0f0c; font-weight: 600; }
    .cap { display: inline-grid; place-items: center; min-width: 20px; height: 20px; padding: 0 5px; margin-right: 4px; border: 1px solid #0e0f0c; border-radius: 6px; background: #fff; font: 600 12px/1 var(--bmq-font); font-style: normal; vertical-align: -3px; }
    .keys .cap:last-of-type { margin-right: 8px; }
    .microw .link.inline { background: none; border: 0; padding: 0; font: 600 13px/18px var(--bmq-font); color: #0e0f0c; text-decoration: underline; cursor: pointer; }
    .microw { display: flex; gap: 10px; align-items: baseline; }
    .microw .fine { margin: 6px 0 0; }
    .microw .fine:empty { display: none; }
    @media (prefers-reduced-motion: reduce) {
      /* Everything arrives, nothing travels. */
      .mic.on::after { display: none; }
      .bar, .card, .panel.enter, .panel.leaving, .modal, .modal .box, .toast, .toast.out,
      .marker.new, .discard, .offer, .coach, .frame { animation: none !important; }
      .bar.placed, .hover, .sw2, .sw2 .knob { transition: none !important; }
    }
    .offer { animation: bmq-pop .16s ease-out both; margin-top: 10px; padding: 12px 14px; background: #e2f6d5; border-radius: 12px; }
    .offer .was { margin: 0; font: 400 14px/20px var(--bmq-font); color: #0e0f0c; white-space: pre-wrap; }
    /* Masked like the bar's icons; without the mask this is a filled square,
       which is what the panel's gear was until now. */
    .ph .x .glyph { display: block; width: 18px; height: 18px; margin: 0 auto; background: #0e0f0c;
      -webkit-mask: var(--glyph) center / contain no-repeat; mask: var(--glyph) center / contain no-repeat; }
    .modal .fine { margin: 12px 0 0; font: 400 13px/18px var(--bmq-font); color: #868685; text-align: center; }
    .modal .preview { display: flex; align-items: center; gap: 12px; margin: 0 0 20px; padding: 12px 16px; background: #e8ebe6; border-radius: 16px; font: 400 14px/20px var(--bmq-font); color: #454745; }
    .modal .preview .av { width: 44px; height: 44px; flex: none; display: block; border-radius: 14px; overflow: hidden; }
    /* A toast is something to read, never something to press — and a sticky
       one sits over the page for as long as the reviewer is pointing at
       something, which is exactly when they need to click through it. */
    .toast { pointer-events: none; animation: bmq-toast-in .2s ease-out both; position: fixed; bottom: 80px; left: 50%; transform: translateX(-50%); z-index: 2147483004; background: #fff; color: #0e0f0c; padding: 12px 16px; border-radius: 24px; font: 400 14px/20px var(--bmq-font); box-shadow: 0 12px 32px rgba(14,15,12,.2); display: flex; gap: 10px; align-items: center; }
    .toast.out { animation: bmq-fade .18s ease-in reverse both; }
    .toast i { width: 10px; height: 10px; border-radius: 50%; background: #9fe870; }
  `;

  /** The reviewer's picture if they uploaded one, otherwise the generated one. */
  const avatarFor = (name, uploaded) =>
    safeShot(uploaded) ? `<img src="${esc(safeShot(uploaded))}" alt="${esc(name || "Reviewer")}" width="100" height="100">` : BMQAvatar.avatarSvg(name);
  const myAvatar = () => avatarFor(me?.name || "", me?.avatar);

  const el = (tag, cls, html) => { const n = document.createElement(tag); if (cls) n.className = cls; if (html != null) n.innerHTML = html; return n; };
  const inHost = (n) => root && root.host.contains(n);
  /** Was this pointer event inside that element's box? */
  const within = (n, e) => {
    const r = n.getBoundingClientRect();
    return e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom;
  };
  const $ = (s, r = root) => r.querySelector(s);
  const $$ = (s, r = root) => [...r.querySelectorAll(s)];

  // ---------- storage ----------
  async function load() { const o = await chrome.storage.local.get(KEY); items = o[KEY] || []; }
  /** Says something went wrong, wherever the reviewer is looking. */
  function warn(text) {
    if (panelOpen && ui.panel) say(text, true);
    else toast(text);
  }

  // What this tab last wrote, so its own change coming back through
  // storage.onChanged is not mistaken for another tab's. Chrome hands the
  // stored copy back with its keys in sorted order, so the comparison has to
  // be one that does not care about key order.
  const canon = (value) => JSON.stringify(value, (k, v) =>
    (v && typeof v === "object" && !Array.isArray(v) ? Object.fromEntries(Object.keys(v).sort().map((key) => [key, v[key]])) : v));
  let ours = null;
  let writing = Promise.resolve();

  /**
   * Every change to the list is applied to what is on disk rather than to what
   * this tab happens to be holding — a second tab on the same prototype has
   * its own copy, and whoever wrote last used to win the whole array.
   *
   * `mutate` takes the stored list and returns the new one. Writes are queued,
   * so two changes in the same tab cannot read the same list and race.
   *
   * A write that fails leaves the note on screen and not on disk, which is the
   * worst of both: it looks saved until the page is reloaded. Say so instead.
   */
  async function commit(mutate) {
    const done = writing.then(async () => {
      const { [KEY]: stored } = await chrome.storage.local.get(KEY);
      const next = mutate(Array.isArray(stored) ? stored : []);
      items = next;
      ours = canon(next);
      await chrome.storage.local.set({ [KEY]: next });
      return true;
    }).catch((err) => {
      warn(`This browser would not save the note: ${err.message}`);
      return false;
    });
    writing = done.then(() => {}, () => {});
    return done;
  }

  /** The same change, wherever the note now lives in the stored list. */
  const editing = (id, change) => (list) => list.map((n) => (n.id === id ? change(n) : n));

  // Another tab wrote. Take what it wrote rather than arguing with it.
  chrome.storage.onChanged.addListener((changes, area) => {
    // Preferences are synced, so a key added in another tab — or on another
    // machine — has to reach this one. Without it the mic goes on being a
    // signpost here until the page is reloaded.
    if (root && area === "sync" && changes.prefs) refreshSettings();
    if (!root || area !== "local" || !changes[KEY]) return;
    const next = Array.isArray(changes[KEY].newValue) ? changes[KEY].newValue : [];
    const json = canon(next);
    if (json === ours) return; // our own write, coming back
    ours = json;
    items = next;
    const open = card?.note;
    if (open) {
      const fresh = items.find((n) => n.id === open.id);
      // A card open on a note another tab removed has nothing left to show;
      // one whose note changed is reopened on the new version. An edit in
      // progress is left alone — it is unsaved work like any other.
      if (!card.leave) {
        if (!fresh) closeCard();
        else if (canon(fresh) !== canon(open)) { closeCard(); openDetail(fresh); }
      }
    }
    render();
  });

  async function readVersion() {
    const { versions = {} } = await chrome.storage.sync.get("versions");
    version = versions[location.origin] || "";
  }
  async function saveVersion(value) {
    try {
      const { versions = {} } = await chrome.storage.sync.get("versions");
      const next = { ...versions };
      if (value) next[location.origin] = value; else delete next[location.origin];
      await chrome.storage.sync.set({ versions: next });
      version = value;
      return true;
    } catch (err) {
      warn(`Chrome would not save the version: ${err.message}`);
      return false;
    }
  }

  // ---------- mount ----------
  // Mounting reads storage and asks background.js three questions before the
  // overlay exists, and `root` is only set at the end of that. Two calls that
  // overlap — the script mounting itself from activeOrigins while a "start"
  // message arrives, which is a click on the toolbar icon during page load —
  // both used to sail past the guard and build a bar each.
  let mounting = null;

  async function mount() {
    if (root) return;
    if (mounting) return mounting;
    mounting = build().finally(() => { mounting = null; });
    return mounting;
  }

  async function build() {
    await claim();
    await readVersion();
    takeSettings(await send({ type: "settings" }), { first: true });
    // `all: initial` is what keeps the page's styling out of the overlay — but
    // the two properties it is specified *not* to reset are direction and
    // unicode-bidi, so on a page with dir="rtl" the whole overlay flipped: the
    // bar's icons swapped ends, the panel's rows read right to left, and the
    // ✕ landed where the history icon should be. They are set by hand.
    // BMQ's own text is English wherever the page's is not; if the overlay is
    // ever translated, it follows the reviewer's locale, never the page's.
    const host = el("div"); host.id = "bmq-host";
    host.style.cssText = "all:initial;direction:ltr;unicode-bidi:isolate;position:absolute;top:0;left:0;width:0;height:0;";
    document.documentElement.appendChild(host);
    // Closed in production so the page cannot reach into the overlay. The
    // bmqDebug flag opens it, which is how the Playwright suite drives the UI.
    loadFont();
    const { bmqDebug } = await chrome.storage.local.get("bmqDebug");
    root = host.attachShadow({ mode: bmqDebug ? "open" : "closed" });
    root.appendChild(Object.assign(el("style"), { textContent: css }));
    ui.layer = el("div", "layer");
    ui.hover = el("div", "hover", `<span class="tag"></span>`); ui.hover.hidden = true;
    ui.bar = buildBar();
    root.append(ui.layer, ui.hover, ui.bar);
    root.addEventListener("click", (e) => { if (!e.bmqRelayed) clickLanded = clickSeq; }, true);
    document.addEventListener("mousemove", onMove, true);
    document.addEventListener("click", onClick, true);
    document.addEventListener("keydown", onKey, true);
    window.addEventListener("resize", onResize);
    watchRoutes();
    await load();
    // The first review on any site starts by asking who is reviewing. Once a
    // name exists this never appears again.
    if (!me) return askWhoIsReviewing();
    render();
    // Text metrics settle once the face is in, and the plates resize with them.
    document.fonts?.ready?.then(placeBar).catch(() => {});
    startTour();
    // Anything else calling itself #bmq-host is from an instance that did not
    // get to clean up. Ours is the one we just made.
    document.querySelectorAll("#bmq-host").forEach((n) => { if (n !== root?.host) n.remove(); });
  }

  const iconUrl = (name) => chrome.runtime.getURL(`icons/ui/${name}.svg`);

  // The panel narrows on a small window, so its width is asked for rather than
  // written down twice. 380 is what the CSS starts from, and what to assume
  // before there is a panel to measure.
  const PANEL_W = 380;
  const panelWidth = () => (panelOpen ? Math.round(ui.panel?.getBoundingClientRect().width || PANEL_W) : 0);
  const EDGE = 8; // how close the bar may come to the window's edge, or the panel's
  // What the pill needs, in the order things are given up — decided here
  // rather than left to flex, which would rather show seven pixels of a word
  // than none of it.
  //
  // Browse goes first: it is the mode that is off, and the switch beside it
  // already says which one that is. The viewport pair goes next, because the
  // device wall wants a window it can put ten frames in and this is not one.
  // The switch and the ✕ never go: they are what the bar is for.
  const BAR_BOTH = 320; // both labels
  const BAR_FITS = 240; // the viewport pair
  let lastPanel = null; // whether the panel was open the last time the bar was placed

  /**
   * The bar is one pill now, so there is no outline to draw — only somewhere
   * to put it. It is centred in what is free rather than in the window: with
   * the panel open it used to sit under it, and the point where the notes
   * count appeared to be was the panel's "Clear list".
   *
   * Centred on whole pixels. Half of an odd width puts every edge in the
   * overlay between two device pixels, which is what makes them look chewed.
   * It travels only when it is making room for the panel — every other
   * re-measure, the first one, a font settling, a resize, has to land where it
   * belongs rather than sliding there.
   */
  function placeBar() {
    if (!ui.bar) return;
    // What is left of the window once the panel has its share. The bar is told
    // its ceiling before it is measured, so a window too narrow for both — a
    // small screen, or a page zoomed in, which is the same thing in CSS
    // pixels — makes the bar narrower rather than pushing it off the left edge
    // and under the panel, which is where it used to go.
    const wide = panelWidth();
    // The panel is not always 380 wide any more, and four things have to keep
    // clear of it — the bar, a note card, a coach bubble and a toast. Two of
    // those are CSS, so the measurement is published as a custom property
    // rather than written down again in each of them.
    root.host.style.setProperty("--bmq-panel", `${wide}px`);
    const free = innerWidth - wide;
    // 120 still holds the switch and an icon; below that there is nothing
    // useful to draw, and being on screen beats being complete.
    const ceiling = Math.max(120, free - EDGE * 2);
    ui.bar.classList.toggle("snug", ceiling < BAR_BOTH);
    ui.bar.classList.toggle("tight", ceiling < BAR_FITS);
    ui.bar.style.maxWidth = `${ceiling}px`;
    const width = Math.round(ui.bar.getBoundingClientRect().width);
    if (!width) return;
    ui.bar.classList.toggle("placed", lastPanel !== null && lastPanel !== panelOpen);
    lastPanel = panelOpen;
    // Centred in what is free, then held inside it: never off the left edge,
    // never under the panel.
    const room = Math.max(EDGE, free - width - EDGE);
    ui.bar.style.left = `${Math.round(Math.min(room, Math.max(EDGE, (free - width) / 2)))}px`;
  }

  // ---------- desktop / mobile ----------
  // A content script cannot change the viewport, so this narrows the document
  // to a phone width and dims what is left. The page reflows and can be
  // reviewed at that width; what it cannot do is re-evaluate the page's own
  // media queries, which follow the real viewport.
  // The widths worth reviewing at. Names, because "390" means nothing at a
  // glance and "iPhone 14" does.
  // The sizes Chrome's own device list uses, so a review at "iPhone 14" here
  // means the same thing as a review at "iPhone 14" in DevTools.
  // Devices worth reviewing on, in CSS pixels, portrait. Kept current: the
  // phones people actually carry, the fold in both of its shapes, and the two
  // tablets a layout usually breaks on.
  const MOBILE_SIZES = [
    { id: "s24", w: 360, h: 780, name: "Galaxy S24", note: "and S23, S25" },
    { id: "se", w: 375, h: 667, name: "iPhone SE", note: "and iPhone 8" },
    { id: "s24u", w: 384, h: 832, name: "Galaxy S24 Ultra", note: "and S25 Ultra" },
    { id: "ip15", w: 393, h: 852, name: "iPhone 15", note: "and 14, 16" },
    { id: "ip16p", w: 402, h: 874, name: "iPhone 16 Pro", note: "" },
    { id: "a55", w: 412, h: 915, name: "Galaxy A55", note: "the common mid-range Android" },
    { id: "pixel9", w: 412, h: 923, name: "Pixel 9", note: "and Pixel 8" },
    { id: "ip16pm", w: 440, h: 956, name: "iPhone 16 Pro Max", note: "the widest phone" },
    { id: "pixel9xl", w: 448, h: 992, name: "Pixel 9 Pro XL", note: "" },
    { id: "fold-shut", w: 344, h: 882, name: "Galaxy Z Fold, closed", note: "the narrowest screen there is" },
    { id: "fold-open", w: 673, h: 841, name: "Galaxy Z Fold, open", note: "a tablet in a pocket" },
    { id: "ipadmini", w: 744, h: 1133, name: "iPad mini", note: "" },
    { id: "ipadair", w: 820, h: 1180, name: "iPad Air", note: "portrait tablet" },
    { id: "ipadpro", w: 1024, h: 1366, name: 'iPad Pro 13"', note: "where a desktop layout starts" },
  ];
  let viewport = "desktop";

  /** What a note records it was written at, outside a device frame. */
  const viewportLabel = () => `${innerWidth}x${innerHeight}`;

  /** The devices the wall shows. All of them until the reviewer says otherwise. */
  // The wall can be turned on its side. A device is a pair of numbers; which
  // one is the width is the orientation, and the label a note records has to
  // say which — a note written at 852×393 is not a note about 393×852.
  let landscape = false;
  const dimOf = (d) => (landscape ? { w: d.h, h: d.w } : { w: d.w, h: d.h });
  const labelOf = (d) => { const { w, h } = dimOf(d); return `${d.name} ${w}×${h}`; };
  // One device on its own, at the size it really is. null is the whole wall.
  let alone = null;
  // Scrolling one frame scrolls the rest with it, which is the whole point of
  // putting them side by side.
  let together = false, syncedAt = 0;

  const shownDevices = () => {
    const picked = prefs.viewport?.devices;
    const list = Array.isArray(picked) ? MOBILE_SIZES.filter((d) => picked.includes(d.id)) : MOBILE_SIZES;
    return list.length ? list : MOBILE_SIZES;
  };

  /**
   * Every device at once, each in a frame of its own real size.
   *
   * Narrowing the document can only ever change its width, and the page's own
   * media queries go on answering the window. A frame is a viewport: the
   * height applies, the breakpoints fire, and what is on screen is what the
   * phone would show. The frames load this same page, so a site that refuses
   * to be framed says so in its own cell rather than failing quietly.
   */
  let wall = null;

  /** Which devices are on the wall, and the dropdown that changes that. */
  let picks = null;

  function closePicks() {
    picks?.remove();
    picks = null;
    if (wall) $('[data-act="picks"]', wall)?.setAttribute("aria-expanded", "false");
    resumeTour();
  }

  /** `ids` paints ahead of the preference write, so the wall answers at once. */
  /** What is actually on the wall: one device when one has been singled out. */
  const onWall = (ids = null) => {
    const list = ids ? MOBILE_SIZES.filter((d) => ids.includes(d.id)) : shownDevices();
    const one = MOBILE_SIZES.find((d) => d.id === alone);
    return one ? [one] : list;
  };

  function paintPicks(ids = null) {
    const on = onWall(ids);
    $("#pickCount", wall).textContent = on.length === MOBILE_SIZES.length
      ? `All ${MOBILE_SIZES.length} devices`
      : `${on.length} of ${MOBILE_SIZES.length} devices`;
    // A frame arrives and leaves rather than blinking in and out of the row.
    $$(".dev", wall).forEach((figure) => {
      const wanted = on.some((d) => d.id === figure.dataset.id);
      if (wanted === !figure.hidden && !figure.classList.contains("going")) return;
      clearTimeout(figure.timer);
      figure.classList.remove("going", "coming");
      if (wanted) {
        figure.hidden = false;
        figure.classList.add("coming");
        figure.timer = setTimeout(() => figure.classList.remove("coming"), 260);
      } else {
        figure.classList.add("going");
        figure.timer = setTimeout(() => { figure.classList.remove("going"); figure.hidden = true; }, 180);
      }
    });
  }

  function togglePicks(anchor) {
    if (picks) return closePicks();
    clearBubble();
    const on = shownDevices();
    picks = el("div", "picks", `<div class="picks-t"><span>Show</span><button class="x" type="button" data-act="picks-close" aria-label="Close">✕</button></div>
      <div class="picks-list">${MOBILE_SIZES.map((d) => `
      <button type="button" class="size" data-id="${d.id}" role="checkbox" aria-checked="${on.includes(d)}">
        <span class="box" aria-hidden="true">✓</span>
        <span class="nm">${esc(d.name)}</span><span class="px">${d.w} × ${d.h}</span>
        ${d.note ? `<span class="note">${esc(d.note)}</span>` : ""}
      </button>`).join("")}</div>
      <div class="picks-f"><button type="button" class="btn-t" data-act="pick-all">All</button><span class="fine">Each frame is a real viewport.</span></div>`);
    wall.appendChild(picks);
    anchor.setAttribute("aria-expanded", "true");
    const r = anchor.getBoundingClientRect();
    picks.style.top = r.bottom + 8 + "px";
    picks.style.left = Math.max(12, Math.min(innerWidth - picks.offsetWidth - 12, r.right - picks.offsetWidth)) + "px";

    // The dropdown stays put while devices are switched on and off: picking
    // more than one is the whole point of it.
    const box = picks; // the row's own handler must work even if the menu has gone
    const save = async (ids) => {
      $$("[data-id]", box).forEach((b) => b.setAttribute("aria-checked", String(ids.includes(b.dataset.id))));
      // Picking devices is picking devices: with one singled out it would
      // otherwise look like the press did nothing.
      if (alone) { alone = null; $('[data-act="all"]', wall).hidden = true; }
      paintPicks(ids); // the wall answers the press, not the storage write
      await savePrefs({ viewport: { devices: ids } });
    };
    $$(".size[data-id]", picks).forEach((b) => b.onclick = () => {
      const id = b.dataset.id;
      const now = shownDevices().map((d) => d.id);
      const next = now.includes(id) ? now.filter((x) => x !== id) : [...now, id];
      // Never all of them off: an empty wall says nothing.
      save(next.length ? next : now);
    });
    $('[data-act="pick-all"]', picks).onclick = () => save(MOBILE_SIZES.map((d) => d.id));
    $('[data-act="picks-close"]', picks).onclick = closePicks;
    picks.addEventListener("keydown", (e) => { e.stopPropagation(); if (e.key === "Escape") closePicks(); });
  }

  /**
   * Puts every other frame where this one is. The scrolls this causes arrive
   * as scroll events of their own, so a short window after a sync is ignored
   * rather than the frames bouncing off each other forever.
   */
  function scrollTogether(view) {
    if (!together || !wall || Date.now() - syncedAt < 120) return;
    syncedAt = Date.now();
    const top = view.scrollY;
    for (const f of $$("iframe", wall)) {
      let other = null;
      try { other = f.contentWindow; } catch { other = null; }
      if (!other || other === view) continue;
      // Frames are different heights, so the short ones stop at their bottom.
      try { other.scrollTo(0, top); } catch { /* a frame that went away */ }
    }
  }

  function closeWall() {
    closePicks();
    // Orientation, singling one out and scrolling together are all things
    // about the wall that is open, not preferences that outlive it.
    landscape = false; alone = null; together = false;
    const had = !!wall;
    wall?.remove();
    wall = null;
    ui.hover?.classList.remove("fixed");
    if (ui.hover) ui.hover.hidden = true;
    document.documentElement.classList.remove("bmq-walled");
    if (had) render(); // the page's own markers come back with the page
  }

  function openWall() {
    if (wall) return;
    tourDid("sizes");
    const url = location.href;
    wall = el("div", "wall", `
      <div class="wall-top">
        <b>Every screen</b>
        <span class="fine">${esc(routeOf(url))} · live, in a frame each. Hover and click inside one to write a note against that device.</span>
        <button class="btn-t" type="button" data-act="picks" aria-expanded="false"><span id="pickCount"></span> ▾</button>
        <button class="btn-t" type="button" data-act="turn" aria-pressed="false" title="Turn every device on its side">Landscape</button>
        <button class="btn-t" type="button" data-act="together" aria-pressed="false" title="Scrolling one frame scrolls the rest">Scroll together</button>
        <button class="btn-t" type="button" data-act="all" hidden>Show all</button>
        <label class="zoom">Zoom
          <select id="wallZoom">
            <option value="fit" selected>Fit</option>
            <option value="1">100%</option>
            <option value="0.75">75%</option>
            <option value="0.5">50%</option>
          </select>
        </label>
        <button class="btn-t" type="button" data-act="wall-reload">Reload all</button>
        <button class="x" type="button" data-act="wall-close" aria-label="Close">✕</button>
      </div>
      <div class="wall-scroll">${MOBILE_SIZES.map((d) => `
        <figure class="dev" data-id="${d.id}" data-w="${d.w}" style="--w:${d.w};--h:${d.h}"${onWall().includes(d) ? "" : " hidden"}>
          <figcaption><b>${esc(d.name)}</b><span class="px">${d.w} × ${d.h}</span><button type="button" class="only" data-only="${d.id}" aria-label="Show ${esc(d.name)} on its own" title="Show this one on its own">⤢</button></figcaption>
          <div class="box"><div class="screen">
            <iframe title="${esc(d.name)}" src="${esc(url)}" loading="lazy"></iframe>
            <p class="blocked" hidden>This page will not be shown inside a frame, so it cannot be previewed here. Use the phone widths on the bar instead.</p>
          </div></div>
        </figure>`).join("")}</div>`);
    root.appendChild(wall);
    document.documentElement.classList.add("bmq-walled");

    const zoomTo = (value) => {
      // Fit what is on the wall: singling out an iPad should not go on
      // leaving room for one that is not there.
      const tallest = Math.max(...onWall().map((d) => dimOf(d).h));
      const room = innerHeight - 150;
      const z = value === "fit" ? Math.min(1, room / tallest) : Number(value);
      wall.style.setProperty("--z", String(z));
    };
    const refit = () => zoomTo($("#wallZoom", wall).value);
    zoomTo("fit");
    $("#wallZoom", wall).addEventListener("change", (e) => zoomTo(e.target.value));

    /** Writes the current orientation onto every frame, and its caption too. */
    const paintSizes = () => {
      for (const figure of $$(".dev", wall)) {
        const d = MOBILE_SIZES.find((x) => x.id === figure.dataset.id);
        if (!d) continue;
        const { w, h } = dimOf(d);
        figure.style.setProperty("--w", String(w));
        figure.style.setProperty("--h", String(h));
        $(".px", figure).textContent = `${w} × ${h}`;
      }
      refit();
      renderFrameMarks();
    };

    $('[data-act="turn"]', wall).onclick = (e) => {
      landscape = !landscape;
      e.currentTarget.setAttribute("aria-pressed", String(landscape));
      e.currentTarget.textContent = landscape ? "Portrait" : "Landscape";
      // A frame that changes size re-runs the page's own media queries, so
      // nothing has to be reloaded for the layout to answer.
      paintSizes();
    };

    $('[data-act="together"]', wall).onclick = (e) => {
      together = !together;
      e.currentTarget.setAttribute("aria-pressed", String(together));
    };

    const showAll = () => {
      alone = null;
      $('[data-act="all"]', wall).hidden = true;
      paintPicks();
      refit();
      renderFrameMarks();
    };
    $('[data-act="all"]', wall).onclick = showAll;
    $$("[data-only]", wall).forEach((b) => b.onclick = (e) => {
      e.stopPropagation();
      alone = alone === b.dataset.only ? null : b.dataset.only;
      $('[data-act="all"]', wall).hidden = !alone;
      paintPicks();
      refit();
      renderFrameMarks();
    });

    // A site that refuses to be framed leaves an empty box; say so in it.
    $$("iframe", wall).forEach((f) => {
      f.addEventListener("load", () => {
        let ok = false;
        try { ok = !!f.contentDocument?.body; } catch { ok = false; }
        if (!ok) { f.hidden = true; $(".blocked", f.parentElement).hidden = false; return; }
        const device = MOBILE_SIZES.find((d) => d.id === f.closest(".dev").dataset.id);
        wireFrame(f, device);
        renderFrameMarks();
        // The frame scrolls on its own, and the marks scroll with it.
        try {
          const view = f.contentDocument.defaultView;
          view.addEventListener("scroll", () => { renderFrameMarks(); scrollTogether(view); }, { passive: true });
        } catch { /* gone */ }
      });
    });

    // The page is behind the wall now. Its markers and its embed covers are
    // positioned in page coordinates, so leaving them up puts a note's number
    // over whichever device happens to be at those pixels — or in the gap
    // between two of them. closeWall() has always repainted; opening did not.
    render();

    paintPicks();
    $('[data-act="picks"]', wall).onclick = (e) => togglePicks(e.currentTarget);
    $('[data-act="wall-close"]', wall).onclick = () => setViewport("desktop");
    $('[data-act="wall-reload"]', wall).onclick = () => $$("iframe", wall).forEach((f) => { f.src = url; });
    wall.addEventListener("keydown", (e) => { e.stopPropagation(); if (e.key === "Escape") closeWall(); });
    setTimeout(() => $('[data-act="wall-close"]', wall)?.focus({ preventScroll: true }), 0);
  }

  /**
   * The wall is for reviewing, not only for looking. The frames are the same
   * origin as the page, so BMQ can listen inside them: hover highlights, a
   * click writes a note, and the note remembers which device it was taken on.
   *
   * Everything is worked out in screen coordinates — the frame's box plus the
   * element's box inside it, times the wall's zoom — because that is where the
   * highlight, the card and the screenshot crop all live.
   */
  function wireFrame(f, device) {
    let doc = null;
    try { doc = f.contentDocument; } catch { doc = null; }
    if (!doc?.body) return;

    const zoom = () => Number(getComputedStyle(wall).getPropertyValue("--z")) || 1;
    const onScreen = (rect) => {
      const box = f.getBoundingClientRect();
      const z = zoom();
      return { x: box.left + rect.left * z, y: box.top + rect.top * z, w: rect.width * z, h: rect.height * z };
    };
    const under = (e) => {
      const n = doc.elementFromPoint(e.clientX, e.clientY);
      return n && n !== doc.documentElement && n !== doc.body ? n : null;
    };

    doc.addEventListener("mousemove", (e) => {
      if (!review || !wall || card) { ui.hover.hidden = true; return; }
      const n = under(e);
      if (!n) { ui.hover.hidden = true; return; }
      const s = onScreen(n.getBoundingClientRect());
      ui.hover.hidden = false;
      ui.hover.classList.add("fixed");
      ui.hover.style.left = s.x - 2 + "px";
      ui.hover.style.top = s.y - 2 + "px";
      ui.hover.style.width = s.w + 4 + "px";
      ui.hover.style.height = s.h + 4 + "px";
      ui.hover.classList.toggle("low", s.y < 30);
      $(".tag", ui.hover).textContent = `${describe(n)} · ${device.name}`;
    }, true);

    doc.addEventListener("click", (e) => {
      if (!review || !wall) return;
      e.preventDefault();
      e.stopPropagation();
      if (card?.dirty?.()) return nudge(card);
      const n = under(e);
      if (!n) return;
      if (!me) return askWhoIsReviewing();
      ui.hover.hidden = true;

      const rect = n.getBoundingClientRect();
      const s = onScreen(rect);
      const point = onScreen({ left: e.clientX, top: e.clientY, width: 0, height: 0 });
      let element = "Section", selector = "", tag = "", anchorText = "";
      try { element = describe(n); selector = selectorFor(n, doc); tag = n.tagName.toLowerCase(); anchorText = textOf(n); } catch { /* keep the fallbacks */ }

      openComposer({
        element, selector, tag, anchorText, embedded: null,
        node: n,
        rectNow: () => {
          const b = onScreen(n.getBoundingClientRect());
          return { rect: { x: b.x, y: b.y, w: b.w, h: b.h } };
        },
        // A frame scrolls on its own, so what is out of view scrolls inside it.
        ensureVisible: () => {
          const view = doc.defaultView;
          const keep = { x: view.scrollX, y: view.scrollY };
          const b = n.getBoundingClientRect();
          if (b.top < 0 || b.bottom > view.innerHeight || b.left < 0 || b.right > view.innerWidth) n.scrollIntoView({ block: "center", inline: "nearest", behavior: "instant" });
          return () => view.scrollTo(keep.x, keep.y);
        },
        rel_x: (e.clientX - rect.left) / (rect.width || 1), rel_y: (e.clientY - rect.top) / (rect.height || 1),
        // Where it is in the page itself, so the marker finds it outside the wall too.
        abs_x: e.clientX + (doc.defaultView?.scrollX || 0), abs_y: e.clientY + (doc.defaultView?.scrollY || 0),
        abs_w: rect.width, abs_h: rect.height,
        client: { x: point.x, y: point.y },
        rect: { x: s.x, y: s.y, w: s.w, h: s.h },
        page_url: doc.location.href, page_title: doc.title,
        device: labelOf(device),
        meta: { browser: navigator.userAgent.match(/(Chrome|Edg|Firefox|Safari)\/[\d.]+/)?.[0] || "browser", viewport: `${dimOf(device).w}x${dimOf(device).h} ${device.name} (device frame)` },
        fixed: true,
      });
    }, true);
  }

  /**
   * Mobile is the wall now. Narrowing this page could only ever change its
   * width, and the frames do the real thing — so the button that used to
   * squeeze the document opens every screen instead, and desktop closes it.
   */
  function setViewport(next) {
    viewport = next;
    if (next === "mobile") openWall(); else closeWall();
    paintBar();
  }

  // Plus Jakarta Sans, bundled — nothing is fetched from Google. A @font-face
  // rule inside a shadow root is ignored by Chrome, so the faces go on the
  // document's font set instead. Same variable file, one entry per subset, so
  // a page only downloads the ranges it actually renders.
  const SUBSETS = [
    { name: "latin", range: "U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD" },
    { name: "latin-ext", range: "U+0100-02BA, U+02BD-02C5, U+02C7-02CC, U+02CE-02D7, U+02DD-02FF, U+0304, U+0308, U+0329, U+1D00-1DBF, U+1E00-1E9F, U+1EF2-1EFF, U+2020, U+20A0-20AB, U+20AD-20C0, U+2113, U+2C60-2C7F, U+A720-A7FF" },
    { name: "vietnamese", range: "U+0102-0103, U+0110-0111, U+0128-0129, U+0168-0169, U+01A0-01A1, U+01AF-01B0, U+0300-0301, U+0303-0304, U+0308-0309, U+0323, U+0329, U+1EA0-1EF9, U+20AB" },
    { name: "cyrillic-ext", range: "U+0460-052F, U+1C80-1C8A, U+20B4, U+2DE0-2DFF, U+A640-A69F, U+FE2E-FE2F" },
  ];

  let fontsLoaded = false;
  function loadFont() {
    if (fontsLoaded || !self.FontFace || !document.fonts) return;
    fontsLoaded = true;
    for (const { name, range } of SUBSETS) {
      try {
        const face = new FontFace("BMQ Plus Jakarta Sans", `url(${chrome.runtime.getURL(`fonts/plus-jakarta-sans-${name}.woff2`)}) format("woff2")`, {
          weight: "400 700",
          display: "swap",
          unicodeRange: range,
        });
        document.fonts.add(face);
        face.load().catch(() => {});
      } catch { /* a page with a hostile CSP for fonts; the fallback stack holds */ }
    }
  }

  /**
   * The bar. Clicking the toolbar icon is what puts it here; there is no popup,
   * so everything the popup used to hold lives on it.
   */
  /**
   * The bar (Mavcil 73-245). One pill sitting on the bottom edge of the page,
   * with a small concave tail flaring out of each bottom corner. On the left,
   * Browse and Feedback either side of the switch, and the note count rides in
   * the Feedback label rather than in a chip of its own. On the right, the
   * two viewport icons and the ✕ that switches review off for the site.
   *
   * What it no longer carries: the avatar, the name and the settings gear.
   * Nothing went with them — renaming is Settings → Profile, and Settings is
   * the panel header's gear.
   */
  function buildBar() {
    const icon = (name) => `<i class="glyph" style="--glyph:url(${iconUrl(name)})"></i>`;
    const bar = el("div", "bar", `
      <span class="tail left" aria-hidden="true" style="--tail:url(${iconUrl("bar-tail")})"></span>
      <div class="pill">
        <div class="mode">
          <button class="lab off" data-act="browse" id="browseLabel">Browse</button>
          <button class="sw" data-act="mode" role="switch" aria-checked="true" aria-label="Feedback mode"><span class="track"></span><span class="well"></span><span class="knob"><span class="ind"></span></span></button>
          <button class="lab on" data-act="feedback" id="feedbackLabel">Feedback</button>
        </div>
        <div class="tools">
          <button class="ico" data-act="desktop" title="Desktop width" aria-label="Desktop width" aria-pressed="true">${icon("modern-tv")}</button>
          <button class="ico" data-act="mobile" title="Mobile width" aria-label="Mobile width" aria-pressed="false">${icon("smart-phone-02")}</button>
          <button class="ico" data-act="off" title="Switch review off for this site" aria-label="Switch review off for this site">${icon("x")}</button>
        </div>
      </div>
      <span class="tail right" aria-hidden="true" style="--tail:url(${iconUrl("bar-tail")})"></span>`);

    bar.addEventListener("click", (e) => {
      const act = e.target.closest("[data-act]")?.dataset.act;
      if (!act) return;
      try {
        if (act === "mode") toggleMode();
        // The labels are the switch said in words, and Feedback is also how
        // the list is reached: there is no chip for it any more, so pressing
        // it brings the panel with it — and brings it back after the panel's
        // own ✕ has closed it.
        if (act === "browse" && review) toggleMode();
        if (act === "feedback") {
          tourDid("list");
          if (!review) toggleMode(); else togglePanel(true); // toggleMode brings the list
        }
        if (act === "off") stopReview();
        if (act === "desktop") setViewport("desktop");
        if (act === "mobile") setViewport("mobile");
      } catch (err) {
        // A button that does nothing tells nobody why. This one does.
        warn(`That did not open: ${err?.message || err}`);
      }
    });
    return bar;
  }

  function paintBar() {
    if (!ui.bar) return;
    const sw = $('[data-act="mode"]', ui.bar);
    sw.setAttribute("aria-checked", String(review));
    // Browse is the reading state, so the count belongs to Feedback and is
    // said in its own label rather than in a chip beside it.
    ui.bar.dataset.mode = review ? "feedback" : "browse";
    const browse = $("#browseLabel", ui.bar), feedback = $("#feedbackLabel", ui.bar);
    browse.className = review ? "lab off" : "lab on";
    feedback.className = review ? "lab on" : "lab off";
    // A narrow window truncates a label away; the name has to survive that.
    browse.title = "Browse the page";
    const n = items.length;
    feedback.textContent = review && n ? `Feedback (${n > 99 ? "99+" : n})` : "Feedback";
    feedback.setAttribute("aria-label", !review ? "Feedback" : n === 1 ? "Feedback, 1 note" : `Feedback, ${n} notes`);
    feedback.title = review && n ? `${n} note${n === 1 ? "" : "s"} — open the list` : "Feedback";

    $('[data-act="desktop"]', ui.bar).setAttribute("aria-pressed", String(viewport === "desktop"));
    $('[data-act="mobile"]', ui.bar).setAttribute("aria-pressed", String(viewport === "mobile"));
    placeBar();
  }

  function onResize() { if (orphaned()) return; holdScale(); renderMarkers(); renderFrames(); placeBar(); }

  /**
   * A single-page prototype changes screens without ever loading a page, and
   * nothing here would notice: the markers for the old screen would sit over
   * the new one's content.
   *
   * popstate and hashchange arrive as DOM events, so they can be listened for.
   * The page's own pushState cannot: a content script has its own globals, so
   * patching history would only patch our copy of it. Chrome's Navigation API
   * reports it where it exists, and where it does not, comparing a string on a
   * timer is cheap enough.
   */
  let routeTimer = null;
  let lastRoute = "";
  function watchRoutes() {
    lastRoute = here();
    addEventListener("popstate", onRoute);
    addEventListener("hashchange", onRoute);
    try { window.navigation?.addEventListener?.("navigatesuccess", onRoute); } catch { /* not in this Chrome */ }
    routeTimer = setInterval(onRoute, 400);
  }

  function onRoute() {
    if (!root) return;
    const now = here();
    if (now === lastRoute) return;
    lastRoute = now;
    // The screen under the cursor is gone; anything hanging over it should go
    // with it. A composer being written is left alone — it holds the route it
    // was opened on.
    if (!card?.dirty?.()) closeCard();
    ui.hover.hidden = true;
    clearBubble();
    render();
  }

  function stopWatchingRoutes() {
    clearInterval(routeTimer);
    routeTimer = null;
    removeEventListener("popstate", onRoute);
    removeEventListener("hashchange", onRoute);
    try { window.navigation?.removeEventListener?.("navigatesuccess", onRoute); } catch { /* same */ }
  }

  /**
   * The extension was reloaded, updated or switched off under this page. The
   * overlay's own world is still running, but everything it talks to has gone:
   * chrome.runtime.getURL throws from then on, and it is called from every
   * repaint — so a mousemove handler turns into an error a second for as long
   * as the tab stays open. Fifty-five of them in two seconds is what this
   * used to be.
   *
   * Saying it once is right; saying it for ever is not. The overlay stands
   * down instead, leaving the page as it was before BMQ was on it, and the
   * next load of the page brings a working one back.
   */
  function orphaned() {
    if (chrome.runtime?.id) return false;
    // Standing down touches the same dead API in places, and there is nothing
    // useful to do about that at this point: what matters is that it stops.
    try { unmount(); } catch { /* already going */ }
    review = false;
    return true;
  }

  function unmount() {
    if (!root) return;
    // A recording has nowhere to put its words once the overlay is gone, and
    // would go on holding the microphone open.
    card?.stopVoice?.();
    // Everything that only made sense while this mount was up.
    drawn.clear();
    liveStatus.clear();
    undone = null;
    tourAt = -1;
    picked.clear();
    repoint = null;
    repointSaid = null;
    marksOff = false;
    clearTimeout(removeWithUndo.timer);
    document.removeEventListener("mousemove", onMove, true);
    document.removeEventListener("click", onClick, true);
    document.removeEventListener("keydown", onKey, true);
    window.removeEventListener("resize", onResize);
    stopWatchingRoutes();
    frameWatch?.disconnect();
    // Leave the page exactly as it was found.
    closeWall();
    viewport = "desktop";
    root?.host.remove(); root = null; ui = {}; card = null; ghost = null; light = null;
  }

  /**
   * What every modal in the overlay owes the reviewer: it is a dialog, it
   * takes the focus, it keeps the focus, it gives it back, and — unless it is
   * the one that has to be answered — Escape and the backdrop close it.
   *
   * Escape used to be listened for on the modal itself while nothing inside
   * was focused, so the key never reached it.
   */
  let dialogs = 0;
  function asDialog(m, close, { dismissable = true } = {}) {
    clearBubble(); // a hint has nothing to say behind a dialog
    const box = $(".box", m);
    box.setAttribute("role", "dialog");
    box.setAttribute("aria-modal", "true");
    box.tabIndex = -1;
    const heading = $("h2", box);
    if (heading) {
      heading.id = heading.id || `bmq-dlg-${++dialogs}`;
      box.setAttribute("aria-labelledby", heading.id);
    }

    const inside = () => $$("button, input, select, textarea, a[href]", box).filter((n) => !n.disabled && n.type !== "hidden" && n.offsetParent !== null);
    const previously = root.activeElement;
    setTimeout(() => (inside().find((n) => n.tagName === "INPUT") || inside()[0] || box).focus(), 0);

    const leave = () => {
      close();
      // Back where it came from, so a keyboard does not start again at the top.
      if (previously?.isConnected) previously.focus();
      resumeTour();
    };

    m.addEventListener("keydown", (e) => {
      e.stopPropagation(); // the page and the overlay both listen for keys
      if (e.key === "Escape" && dismissable) { e.preventDefault(); leave(); return; }
      if (e.key !== "Tab") return;
      // Trapped: a dialog the eye cannot leave should not be one the Tab key
      // can leave either.
      const stops = inside();
      if (!stops.length) return;
      const first = stops[0], last = stops[stops.length - 1];
      const on = root.activeElement;
      if (e.shiftKey && (on === first || on === box)) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && on === last) { e.preventDefault(); first.focus(); }
    });

    if (dismissable) m.addEventListener("mousedown", (e) => { if (e.target === m) leave(); });
    if (dismissable) m.dismiss = leave; // so Escape reaches it from anywhere
    return leave;
  }

  /**
   * The whole first run: one modal over the page the reviewer is already on.
   * Shown the first time review is switched on and never again, because a
   * name in sync.me is what "already set up" means.
   */
  function askWhoIsReviewing() {
    const m = el("div", "modal", `<form class="box">
      <h2>Who is reviewing?</h2>
      <p class="lede">Your name goes on every note, so the team knows who raised it.</p>
      <div class="preview"><span class="av" id="avPreview">${BMQAvatar.avatarSvg("")}</span><span id="avName">Your avatar</span></div>
      <label for="who">Your name</label>
      <input type="text" id="who" placeholder="Your name" autocomplete="name" maxlength="80">
      <button class="btn-p" type="submit" data-act="start" disabled>Start reviewing</button>
      <p class="fine">Notes stay in this browser until you make a report.</p>
    </form>`);
    m.dataset.kind = "first-run"; // the one card that has to be answered
    root.appendChild(m);

    const input = $("#who", m);
    const start = $('[data-act="start"]', m);
    asDialog(m, () => {}, { dismissable: false });
    const preview = $("#avPreview", m);
    const previewName = $("#avName", m);
    input.addEventListener("input", () => {
      const name = input.value.trim();
      start.disabled = !name;
      // Everyone gets an avatar, drawn from the name as it is typed.
      preview.innerHTML = BMQAvatar.avatarSvg(name);
      previewName.textContent = name || "Your avatar";
    });

    $("form", m).addEventListener("submit", async (e) => {
      e.preventDefault(); // Enter submits
      const name = input.value.trim();
      if (!name) return;
      start.disabled = true;
      const r = await send({ type: "set-reviewer", name });
      if (!r?.ok) { start.disabled = false; return; }
      me = r.me;
      m.remove();
      render();
      startTour();
    });
  }

  /**
   * Settings, from the gear on the bar. The popup used to hold this: who you
   * are, where notes go, and how to disconnect.
   */
  /** Scales and centre-crops a picked image to a circle-sized square. */
  function cropToCircle(file, size = 96) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error("That file could not be read."));
      reader.onload = () => {
        const img = new Image();
        img.onerror = () => reject(new Error("That file is not an image."));
        img.onload = () => {
          const side = Math.min(img.width, img.height);
          const canvas = document.createElement("canvas");
          canvas.width = canvas.height = size;
          const ctx = canvas.getContext("2d");
          ctx.drawImage(img, (img.width - side) / 2, (img.height - side) / 2, side, side, 0, 0, size, size);
          // sync storage allows 8 KB an item and the name shares it, so step
          // the quality down until it fits rather than refusing a big photo.
          let out = "";
          for (const q of [0.72, 0.6, 0.48, 0.36]) {
            out = canvas.toDataURL("image/jpeg", q);
            if (out.length <= 5800) return resolve(out);
          }
          resolve(out);
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  }

  const savePrefs = async (patch) => {
    const r = await send({ type: "prefs-set", patch }).catch((err) => ({ ok: false, error: err.message }));
    // A setting that silently does not stick is worse than one that refuses.
    if (!r?.ok) { warn(`Chrome would not save that setting: ${r?.error || "unknown error"}`); return prefs; }
    prefs = r.prefs;
    return r;
  };

  /**
   * Settings: one card, four sections. Everything here is stored in sync, so
   * it follows the reviewer between machines.
   */
  /** One row of Settings that is on or off. The same switch throughout. */
  const switchRow = (id, title, note, on, { off = false } = {}) =>
    `<div class="switchrow${off ? " off" : ""}">
      <span class="grow"><b>${esc(title)}</b>${note ? `<span class="fine left">${esc(note)}</span>` : ""}</span>
      <button type="button" class="sw2" role="switch" id="${id}" aria-checked="${!!on}" aria-label="${esc(title)}"${off ? " disabled" : ""}><span class="knob"></span></button>
    </div>`;

  /** Wires one of those to a preference. */
  function wireSwitch(m, id, apply) {
    const sw = $("#" + id, m);
    if (!sw || sw.disabled) return;
    sw.onclick = async () => {
      const on = sw.getAttribute("aria-checked") !== "true";
      sw.setAttribute("aria-checked", String(on));
      await apply(on);
    };
  }

  /**
   * When a note was last touched: written, changed or sent. Each of those
   * already leaves its own stamp, so nothing new has to be written down for a
   * history — it is a reading of what the notes already remember. `resolvedAt`
   * is read with them: resolving is gone, but a note an older build resolved
   * still carries the time it happened, and that was the last it was touched.
   */
  const touchedAt = (it) => Math.max(it.created || 0, it.edited || 0, it.resolvedAt || 0, it.sent?.at || 0);

  /**
   * Every prototype with notes in this browser, most recently worked on first.
   * `notes:<origin>` is the whole record: no index is kept beside it, because
   * an index is a second thing to keep true.
   */
  async function reviewsSeen() {
    const all = await chrome.storage.local.get(null);
    return Object.entries(all)
      .filter(([k, v]) => k.startsWith("notes:") && Array.isArray(v) && v.length)
      .map(([k, notes]) => {
        const origin = k.slice("notes:".length);
        let site = origin;
        try { site = new URL(origin).host; } catch { /* a key from a stranger build */ }
        return {
          origin, site, notes: notes.length,
          sent: notes.filter((n) => n.sent).length,
          versions: [...new Set(notes.map((n) => n.version).filter(Boolean))],
          last: Math.max(...notes.map(touchedAt)),
          // Where to pick it up again: the page the newest note was written on.
          href: notes.reduce((a, b) => (touchedAt(b) > touchedAt(a) ? b : a)).page_url || origin,
        };
      })
      .sort((a, b) => b.last - a.last);
  }

  /** The list behind the panel's history icon. */
  async function openHistory() {
    const already = $(".modal");
    // The first run has to be answered before anything else; every other card
    // gives way to this one.
    if (already?.dataset.kind === "first-run") return;
    already?.remove();
    const rows = await reviewsSeen();
    const m = el("div", "modal", `<div class="box wide">
      <button class="x" data-act="close" aria-label="Close">✕</button>
      <h2>Everything reviewed here</h2>
      <p class="lede">${rows.length ? `${rows.length} prototype${rows.length === 1 ? "" : "s"}, most recently worked on first.` : "Nothing yet. Notes you write show up here, per prototype."}</p>
      <div class="reviews">${rows.map((r) => `<div class="rev${r.origin === location.origin ? " here" : ""}">
        <div class="grow">
          <div class="rev-t">${esc(r.site)}${r.origin === location.origin ? `<span class="pill">This one</span>` : ""}</div>
          <div class="rev-m">${r.notes} note${r.notes === 1 ? "" : "s"}${r.sent ? ` · ${r.sent} sent` : ""} · ${esc(when(r.last))}</div>
          ${r.versions.length ? `<div class="rev-m">${r.versions.map((v) => `<span class="pill">${esc(v)}</span>`).join("")}</div>` : ""}
        </div>
        ${r.origin === location.origin ? "" : `<button class="btn-t" type="button" data-open="${esc(safeUrl(r.href) || "")}">Open</button>`}
      </div>`).join("")}</div>
      <p class="fine">All of it is in this browser and nowhere else. Settings → This browser removes it.</p>
    </div>`);
    root.appendChild(m);
    const shut = asDialog(m, () => m.remove());
    $('[data-act="close"]', m).onclick = shut;
    $$("[data-open]", m).forEach((b) => b.onclick = () => {
      const url = b.dataset.open;
      if (!url) return;
      // Never over unsaved work, and never without saying what happened.
      if (card?.dirty?.()) return nudge(card);
      toast(`Opening ${new URL(url).host}…`);
      location.href = url;
    });
  }

  function openSettings() {
    const already = $(".modal");
    // Only the first run has to be answered before anything else; any other
    // card left open must not be able to jam the gear shut.
    if (already?.dataset.kind === "first-run") return;
    already?.remove();
    const w = prefs.writing;
    const rp = prefs.reports;

    const m = el("div", "modal", `<div class="box wide">
      <button class="x" data-act="close" aria-label="Close">✕</button>
      <h2>Settings</h2>

      <section class="sec">
        <h3>Profile</h3>
        <div class="preview">
          <span class="av big" id="setAv">${myAvatar()}</span>
          <div class="grow">
            <button class="btn-t" type="button" data-act="pick">Upload a picture</button>
            ${me?.avatar ? `<button class="btn-t del" type="button" data-act="drop-avatar">Remove</button>` : ""}
            <p class="fine left">A square crop, kept small so it syncs. Without one you get the generated avatar.</p>
          </div>
        </div>
        <input type="file" id="setFile" accept="image/*" hidden>
        <label for="setName">Your name</label>
        <input type="text" id="setName" maxlength="80" autocomplete="name" value="${esc(me?.name || "")}">
        <p class="err" id="profileErr"></p>
      </section>

      <section class="sec">
        <h3>Writing help</h3>
        ${switchRow("setAiOn", "Use my own API key", "One key, three things: Tidy under a note, Summarize for changelog in the panel, and the mic that turns speech into text. Nothing is sent until you press one of them.", w.mode === "key")}
        <div id="keyBox" class="${w.mode === "key" ? "" : "hide"}">
          <label for="setProvider">Provider</label>
          <select id="setProvider">${providers.map((p) => `<option value="${esc(p.id)}"${w.provider === p.id ? " selected" : ""}>${esc(p.name)}</option>`).join("")}</select>
          <label for="setKey">API key</label>
          <input type="password" id="setKey" autocomplete="off" placeholder="${esc(providers.find((p) => p.id === w.provider)?.placeholder || "")}" value="${w.hasKey ? "                " : ""}">
          <div class="row2"><button class="btn-t" type="button" data-act="test">Test</button><span class="fine" id="testOut"></span></div>
          <p class="fine">Your key is kept in this browser and sent only to the provider you picked, only when you press Tidy, Summarize or the mic. ${providers.find((p) => p.id === w.provider)?.hears === false ? `${esc(providerName())} takes no audio, so the mic falls back to your system's own dictation — pick another provider to record into a note.` : "A recording goes the same way, once, and is kept by nobody here."}</p>
        </div>
      </section>

      <section class="sec">
        <h3>Voice</h3>
        <label for="setShortcut">Which keys you press</label>
        <select id="setShortcut">${PLATFORM_SHORTCUTS[platformKind()].map((id) => `<option value="${id}"${shortcutId() === id ? " selected" : ""}>${esc(SHORTCUTS[id].name)}</option>`).join("")}</select>
        <div id="setKeysBox" class="${shortcutId() === "custom" ? "" : "hide"}">
          <label for="setKeys">Which keys?</label>
          <input type="text" id="setKeys" maxlength="40" autocomplete="off" placeholder="fn + K" value="${esc(prefs.speech?.keys || "")}">
        </div>
        <p class="fine">The mic in a note does not record and does not start anything: your computer does the listening, you start it with your own keys, and BMQ never sees the audio. This is the reminder it shows you, so correct it when it is wrong — but it is only a reminder. ${platformKind() === "mac" ? "Choosing here does not change your Mac: the real switch is System Settings → Keyboard → Dictation, which is also where dictation is turned on." : "Choosing here does not change your system: the real switch is in your keyboard settings."}</p>
      </section>

      <section class="sec">
        <h3>Destinations</h3>
        <p class="fine" id="destWhere"></p>
        <div class="row2">
          <button class="btn-t" type="button" data-act="connect">${connected ? "Change" : "Connect a tool"}</button>
          ${connected ? `<button class="btn-t del" type="button" data-act="disconnect">Disconnect</button>` : ""}
        </div>
        ${linked ? switchRow("setAuto", `Send to ${dest.name} automatically`, "When you make a report, anything not sent yet goes too.", prefs.destinations.autoSend) : ""}
      </section>

      <section class="sec">
        <h3>This browser</h3>
        <p class="fine left">Notes, screenshots, your name and picture, your settings and your connection all live in this browser and nowhere else.</p>
        <button class="btn-t del" type="button" data-act="forget">Remove everything BMQ has stored</button>
      </section>

      <section class="sec">
        <h3>Reports</h3>
        <label>Labels offered on a note</label>
        <div class="chips" id="setLabels"></div>
        <div class="row2"><input type="text" id="newLabel" maxlength="24" placeholder="Add a label"><button class="btn-t" type="button" data-act="add-label">Add</button></div>
        <label for="setCrop">How much page a picture holds</label>
        <select id="setCrop">${CROPS.map((c) => `<option value="${c.id}"${rp.crop === c.id ? " selected" : ""}>${esc(c.name)}</option>`).join("")}</select>
        <p class="fine">Every picture is taken this way until you change it. Retake on a note takes a new one with whatever is chosen here.</p>
        <label for="setPage">Page size</label>
        <select id="setPage"><option value="A4"${rp.pageSize === "A4" ? " selected" : ""}>A4</option><option value="Letter"${rp.pageSize === "Letter" ? " selected" : ""}>Letter</option></select>
        ${switchRow("setShots", "Include screenshots", "", rp.screenshots)}
        ${switchRow("setWho", "Include the reporter's name", "", rp.reporter)}
        <label for="setVersion">Version of ${esc(SITE)}</label>
        <input type="text" id="setVersion" maxlength="40" placeholder="e.g. v3, sprint 12" value="${esc(version)}">
        <p class="fine">Typed once for this site and carried on every report from it, so a reader knows which build the notes are about.</p>
      </section>
    </div>`);
    root.appendChild(m);
    const shut = asDialog(m, () => m.remove());
    $('[data-act="close"]', m).onclick = shut;

    // ---- profile ----
    const name = $("#setName", m);
    const fail = $("#profileErr", m);
    name.addEventListener("input", () => { if (!me?.avatar) $("#setAv", m).innerHTML = BMQAvatar.avatarSvg(name.value.trim()); });
    name.addEventListener("change", async () => {
      const value = name.value.trim();
      if (!value || value === me?.name) return;
      const r = await send({ type: "set-reviewer", name: value }).catch((err) => ({ ok: false, error: err.message }));
      if (r?.ok) { me = r.me; render(); }
      else fail.textContent = `That name could not be saved: ${r?.error || "unknown error"}`;
    });

    $('[data-act="pick"]', m).onclick = () => $("#setFile", m).click();
    $("#setFile", m).addEventListener("change", async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      fail.textContent = "";
      try {
        const r = await send({ type: "avatar-set", dataUrl: await cropToCircle(file) });
        if (!r?.ok) throw new Error(r.error);
        me = r.me;
        m.remove();
        render();
        openSettings();
      } catch (err) {
        fail.textContent = err.message;
      }
    });
    $('[data-act="drop-avatar"]', m)?.addEventListener("click", async () => {
      const r = await send({ type: "avatar-set", dataUrl: null });
      if (r?.ok) { me = r.me; m.remove(); render(); openSettings(); }
    });

    // ---- writing help ----
    wireSwitch(m, "setAiOn", async (on) => {
      $("#keyBox", m).classList.toggle("hide", !on);
      await savePrefs({ writing: { mode: on ? "key" : "off" } });
      render(); // Tidy and the summary come and go with it
      if (on) $("#setKey", m)?.focus();
    });

    const provider = $("#setProvider", m);
    const key = $("#setKey", m);
    provider?.addEventListener("change", async () => {
      key.placeholder = providers.find((p) => p.id === provider.value)?.placeholder || "";
      await savePrefs({ writing: { provider: provider.value } });
    });
    key?.addEventListener("change", async () => {
      const value = key.value.trim();
      if (!value || /^\s+$/.test(value)) return;
      await savePrefs({ writing: { key: value } });
      $("#testOut", m).textContent = "Saved.";
    });
    const testBtn = $('[data-act="test"]', m);
    testBtn?.addEventListener("click", async () => {
      const out = $("#testOut", m);
      const typed = key.value.trim();
      testBtn.disabled = true;
      out.className = "fine";
      out.textContent = "Testing…";
      // finally, so a button can never be left disabled by a failed call.
      try {
        if (typed) await savePrefs({ writing: { key: typed } });
        const r = await send({ type: "ai-test", writing: { mode: "key", provider: provider.value } });
        out.className = r?.ok ? "fine ok" : "fine warn";
        out.textContent = r?.ok ? "That key works." : r.error;
      } catch (err) {
        out.className = "fine warn";
        out.textContent = err.message;
      } finally {
        testBtn.disabled = false;
      }
    });

    // ---- this browser ----
    const forget = $('[data-act="forget"]', m);
    forget.onclick = () => askFirst(forget.closest(".sec"), {
      question: "Remove every note, setting and connection from this browser? Anything already sent stays where it was sent.",
      yes: "Remove everything",
      onYes: async (row) => {
        const r = await send({ type: "forget-everything" });
        if (!r?.ok) { row.innerHTML = `<span class="grow">That could not be done: ${esc(r?.error || "unknown error")}</span>`; return; }
        // Nothing is left to show, so the overlay goes with it.
        $(".box", m).innerHTML = `<h2>All gone</h2>
          <p class="lede">BMQ has forgotten everything on this machine. Press the toolbar icon to start again.</p>
          <button class="btn-p" type="button" data-act="done">Close</button>`;
        $('[data-act="done"]', m).onclick = () => unmount();
      },
    });

    // ---- voice ----

    // ---- destinations ----
    $("#destWhere", m).textContent = linked ? `Notes go to ${dest.name} · ${destContainer}${me?.email ? ` · ${me.email}` : ""}` : "Reports only. Nothing is connected.";
    $('[data-act="connect"]', m).onclick = () => { m.remove(); openConnect(); };
    const drop = $('[data-act="disconnect"]', m);
    drop?.addEventListener("click", () => askFirst(drop.closest(".sec"), {
      question: `Disconnect ${dest.name}? Notes already sent stay where they are.`,
      yes: "Disconnect",
      onYes: async () => {
        await send({ type: "disconnect" });
        m.remove();
        await refreshSettings();
        openSettings();
      },
    }));
    $("#setShortcut", m)?.addEventListener("change", async (e) => {
      $("#setKeysBox", m).classList.toggle("hide", e.target.value !== "custom");
      await savePrefs({ speech: { shortcut: e.target.value } });
      if (e.target.value === "custom") $("#setKeys", m).focus();
    });
    let typedKeys = null;
    $("#setKeys", m)?.addEventListener("input", (e) => {
      clearTimeout(typedKeys);
      typedKeys = setTimeout(() => savePrefs({ speech: { keys: e.target.value.trim() } }), 400);
    });
    wireSwitch(m, "setAuto", (on) => savePrefs({ destinations: { autoSend: on } }));

    // ---- reports ----
    const paintLabels = () => {
      const box = $("#setLabels", m);
      box.innerHTML = labels().map((l) => `<span class="chip set">${esc(l)}<button type="button" data-drop="${esc(l)}" aria-label="Remove ${esc(l)}">✕</button></span>`).join("");
      $$("[data-drop]", box).forEach((b) => b.onclick = async () => {
        await savePrefs({ reports: { labels: labels().filter((l) => l !== b.dataset.drop) } });
        paintLabels();
      });
    };
    paintLabels();
    const addLabel = async () => {
      const field = $("#newLabel", m);
      const value = field.value.trim();
      if (!value || labels().includes(value)) return;
      await savePrefs({ reports: { labels: [...labels(), value] } });
      field.value = "";
      paintLabels();
    };
    $('[data-act="add-label"]', m).onclick = addLabel;
    $("#newLabel", m).addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); addLabel(); } });

    $("#setCrop", m).addEventListener("change", (e) => savePrefs({ reports: { crop: e.target.value } }));
    $("#setPage", m).addEventListener("change", (e) => savePrefs({ reports: { pageSize: e.target.value } }));
    wireSwitch(m, "setShots", (on) => savePrefs({ reports: { screenshots: on } }));
    wireSwitch(m, "setWho", (on) => savePrefs({ reports: { reporter: on } }));
    $("#setVersion", m).addEventListener("change", (e) => saveVersion(e.target.value.trim()));
  }

  /**
   * Connecting a tool: pick, connect, choose a place. One card, three states,
   * closable at any of them without losing what was already saved.
   */
  async function openConnect() {
    const already = $(".modal");
    if (already?.dataset.kind === "first-run") return;
    already?.remove();
    const m = el("div", "modal", `<div class="box"><button class="x" data-act="close" aria-label="Close">✕</button><div id="cBody"></div></div>`);
    root.appendChild(m);
    const close = () => { m.remove(); refreshSettings().then(openSettings); };
    asDialog(m, close);
    $('[data-act="close"]', m).onclick = close;

    const body = $("#cBody", m);
    let state = await send({ type: "settings" });

    const paint = async () => {
      state = await send({ type: "settings" });
      if (!state.kind) return paintPick();
      if (!state.connected) return paintConnect();
      paintPlace();
    };

    // 1. which tool
    function paintPick() {
      body.innerHTML = `<h2>Where should notes go?</h2>
        <p class="lede">Connect your own account. Notes arrive under your name, in a place you choose.</p>
        <div class="dests">${state.catalog.map((d) => `<button class="dest" type="button" data-kind="${esc(d.id)}"${d.ready ? "" : " disabled"}>
          <span class="nm">${esc(d.name)}</span>${d.ready ? "" : `<span class="soon">Coming soon</span>`}</button>`).join("")}</div>`;
      $$("[data-kind]", body).forEach((b) => b.onclick = async () => { await send({ type: "choose", kind: b.dataset.kind }); paint(); });
    }

    // 2. connect to it
    function paintConnect() {
      const oauth = state.authMethods.find((a) => a.id === "oauth");
      const pat = state.authMethods.find((a) => a.id === "pat");
      body.innerHTML = `<h2>Connect ${esc(state.name)}</h2>
        <p class="lede">Notes you send arrive under your name.</p>
        ${oauth ? `<button class="btn-p" type="button" data-act="oauth">${esc(oauth.label)}</button>` : ""}
        ${pat && oauth ? `<button class="link" type="button" data-act="showPat">${esc(pat.link || "Use a token instead")}</button>` : ""}
        <div id="patBox" class="${pat && !oauth ? "" : "hide"}">
          ${pat?.note ? `<p class="fine">${esc(pat.note)}</p>` : ""}
          ${pat ? `<label for="cToken">${esc(pat.field)}</label>
          <input type="password" id="cToken" autocomplete="off" placeholder="${esc(pat.placeholder || "")}">
          <button class="btn-t" type="button" data-act="pat" style="width:100%;margin-top:12px">${esc(pat.label)}</button>
          <p class="fine">${esc(pat.help || "")}</p>` : ""}
        </div>
        <p class="fine" id="cNote"></p>
        <button class="link" type="button" data-act="back">← Choose another tool</button>`;

      const note = $("#cNote", body);
      $('[data-act="showPat"]', body)?.addEventListener("click", (e) => { $("#patBox", body).classList.remove("hide"); e.target.remove(); });
      $('[data-act="back"]', body).onclick = async () => { await send({ type: "disconnect" }); paint(); };

      const attempt = async (button, label, message) => {
        const was = button.textContent;
        button.disabled = true; button.textContent = label; note.className = "fine"; note.textContent = "";
        const r = await send(message);
        button.disabled = false; button.textContent = was;
        if (r?.ok) return paint();
        note.className = "fine warn";
        // The step stays put; only the explanation changes.
        note.textContent = r.code === "cancelled" ? "No problem, connect whenever you're ready."
          : r.code === "app_approval" ? `Your admin needs to approve BMQ first. ${state.name} has sent them the request.`
          : r.error;
      };
      $('[data-act="oauth"]', body)?.addEventListener("click", (e) => attempt(e.target, "Waiting…", { type: "connect", method: "oauth" }));
      $('[data-act="pat"]', body)?.addEventListener("click", (e) => {
        const token = $("#cToken", body).value.trim();
        if (!token) return $("#cToken", body).focus();
        return attempt(e.target, "Checking…", { type: "connect", method: "pat", token });
      });
    }

    // 3. where in it
    async function paintPlace() {
      const word = state.words?.container || "place";
      body.innerHTML = `<h2>Which ${esc(word)}?</h2>
        <p class="lede">Connected as ${esc(state.me?.email || state.me?.name || "")}. Most recently used first.</p>
        <input type="text" id="cSearch" placeholder="Search ${esc(word)}s" autocomplete="off">
        <div class="list" id="cList"><p class="fine">Loading…</p></div>
        <p class="outcome hide" id="cOut"></p>
        <button class="btn-p" type="button" data-act="done" disabled>Done</button>`;

      const done = $('[data-act="done"]', body);
      done.onclick = close;

      const r = await send({ type: "containers" });
      const list = $("#cList", body);
      if (!r?.ok) { list.innerHTML = `<p class="fine warn">${esc(r.error)}</p>`; return; }

      let chosen = state.container || null;
      const paintOut = () => {
        const out = $("#cOut", body);
        out.classList.toggle("hide", !chosen);
        done.disabled = !chosen;
        if (chosen) out.innerHTML = `Notes will appear as ${esc(state.words?.item || "item")}s under <b>“Prototype review: ${esc(SITE)}”</b> in <b>${esc(chosen.name)}</b>.`;
      };

      const paintList = () => {
        const q = $("#cSearch", body).value.trim().toLowerCase();
        const shown = q ? r.containers.filter((c) => c.name.toLowerCase().includes(q)) : r.containers;
        if (!r.containers.length) {
          const help = state.help?.noContainers;
          list.innerHTML = `<p class="fine">${esc(help?.text || "There is nothing to send to yet.")}</p>
            ${help?.url ? `<a href="${esc(help.url)}" target="_blank" rel="noreferrer">${esc(help.linkLabel || "Open it")} ↗</a>` : ""}`;
          return;
        }
        list.innerHTML = shown.length
          ? shown.map((c) => `<button class="opt" type="button" data-id="${esc(c.id)}" aria-pressed="${chosen?.id === c.id}">${esc(c.name)}</button>`).join("")
          : `<p class="fine">Nothing matches “${esc(q)}”.</p>`;
        $$("[data-id]", list).forEach((b) => b.onclick = async () => {
          chosen = r.containers.find((c) => c.id === b.dataset.id) || null;
          await send({ type: "pick-container", container: chosen });
          paintList();
          paintOut();
        });
      };
      $("#cSearch", body).addEventListener("input", paintList);
      paintList();
      paintOut();
    }

    paint();
  }

  /**
   * What background.js knows, taken whole. The destination is reset rather
   * than kept when there is none: BMQ works with more than one tool, and after
   * disconnecting one the copy went on naming it.
   */
  function takeSettings(s, { first = false } = {}) {
    me = first ? s.me || null : s.me || me;
    linked = !!s.linked;
    connected = !!s.connected;
    destContainer = s.container?.name || "";
    if (s.prefs) prefs = s.prefs;
    if (s.providers) providers = s.providers;
    dest = s.name ? { name: s.name, words: { ...NO_DEST.words, ...(s.words || {}) } } : { ...NO_DEST };
  }

  /** Re-reads what background.js knows and repaints. */
  async function refreshSettings() {
    takeSettings(await send({ type: "settings" }));
    card?.repaintMic?.();
    render();
  }

  /**
   * "Point at it": the next click on the page becomes this note's element.
   * The note is not changed until that click, so cancelling costs nothing.
   */
  function startRepoint(it) {
    closeCard();
    repoint = it.id;
    // Browse has no hover to pick with, so review goes on first — and because
    // that brings the list with it, the panel is put away after, not before.
    if (!review) toggleMode();
    // Pointing is done on the page, so the panel would only be in the way.
    togglePanel(false);
    // Sticky: pointing takes as long as it takes to find the thing, and an
    // instruction that has faded is an instruction nobody has.
    repointSaid = toast(`Click the thing note #${numberOf(it)} is about. Escape to stop.`, { sticky: true });
    render();
  }

  function stopRepoint(quiet) {
    if (!repoint) return false;
    repoint = null;
    repointSaid?.remove();
    repointSaid = null;
    if (ui.hover) ui.hover.hidden = true;
    if (!quiet) toast("Left the note where it was.");
    return true;
  }

  function toggleMode() {
    if (card?.dirty?.()) return nudge(card);
    review = !review; ui.hover.hidden = true; closeCard();
    // Browse has no hover to pick with, so a note waiting to be pointed at
    // something would wait for a click that can never come.
    if (!review) stopRepoint(true);
    // Feedback brings the list with it, because pressing Feedback is how the
    // list is asked for now. Browse does not take it away again: the panel
    // header is where Settings and the history are, and a mode that silently
    // removed them would leave no way to either without leaving the mode. It
    // used to close here, back when a chip on the bar was the only way to
    // reopen it — that chip is gone, and Feedback reopens it now.
    if (review) togglePanel(true);
    // render, not paintBar: the covers over embedded pages belong to Feedback.
    render();
  }
  function togglePanel(force) {
    const next = force ?? !panelOpen;
    closePanelMenu();
    const old = ui.panel;
    const opening = next && !panelOpen;
    panelOpen = next;
    ui.panel = null;
    if (old) {
      if (next) old.remove(); // a repaint, not an opening: no animation
      else { old.classList.add("leaving"); setTimeout(() => old.remove(), 240); }
    }
    // A note added at the same moment repaints the panel immediately, which
    // would throw the entrance away: the flag outlives the repaint.
    if (opening) { entering = true; setTimeout(() => { entering = false; }, 300); }
    if (panelOpen) renderPanel();
    paintBar(); // the bar moves over to make room for it
  }
  // Capture, so the page cannot swallow Escape first. A mic that is listening
  // takes it before the composer does, and keeps it from travelling on.
  function onKey(e) {
    if (e.key !== "Escape") return;
    if (orphaned()) return;
    // Whatever is on top answers first. A dialog handles its own Escape while
    // the focus is inside it; when it is not — the focus can be anywhere after
    // a click — this closes it rather than reaching past it to the wall.
    if (light) { e.stopPropagation(); return closeLightbox(); }
    const modal = $(".modal");
    if (modal) {
      if (root.activeElement && modal.contains(root.activeElement)) return;
      e.stopPropagation();
      modal.dismiss?.();
      return;
    }
    // A recording in progress is the thing Escape ends, not the card holding it.
    if (card?.stopVoice?.()) { e.stopPropagation(); return; }
    // Escape belongs to the search box while the reviewer is in it: they are
    // looking at the list, and what is in the way is what they typed.
    const box = ui.panel && $("#q", ui.panel);
    if (box && root.activeElement === box && query) {
      e.stopPropagation(); e.preventDefault();
      query = ""; renderPanel();
      $("#q", ui.panel)?.focus({ preventScroll: true });
      return;
    }
    if (stopRepoint()) {
      e.stopPropagation();
      return;
    }
    if (picks) { e.stopPropagation(); return closePicks(); }
    if (wall) { e.stopPropagation(); setViewport("desktop"); return; }
    if (card && closeNoteMenu(card)) { e.stopPropagation(); return; }
    // A composer decides for itself what Escape means; a detail card just closes.
    if (card?.leave) { e.stopPropagation(); card.leave(); return; }
    closeCard();
  }

  // ---------- hover + click ----------
  const describe = (n) => {
    if (n.tagName === "IFRAME") return "Embedded page";
    const tag = n.tagName.toLowerCase();
    const txt = (n.innerText || n.alt || "").trim().replace(/\s+/g, " ");
    const name = { h1: "Heading", h2: "Heading", h3: "Heading", h4: "Heading", p: "Paragraph", button: "Button", a: "Link", img: "Image", svg: "Icon", nav: "Nav", header: "Header", footer: "Footer", article: "Card", section: "Section", ul: "List", li: "List item", input: "Input", select: "Select", textarea: "Text area", label: "Label", span: "Text", div: "Section", form: "Form", table: "Table" }[tag] || tag;
    return txt && txt.length < 32 && !/^(div|section|article|nav|ul|footer|header|form|table)$/.test(tag) ? `${name} “${txt}”` : name;
  };
  // What the element said when the note was written. It is what finds the
  // element again when the selector no longer does: a page is renamed and
  // re-nested between builds, but the words on a button are the reason the
  // note exists, so they are the last thing to change. Capped, because this
  // is a name for the element and not a copy of the page.
  const textOf = (n) => {
    const said = n.innerText || n.alt || n.getAttribute?.("aria-label") || n.value || "";
    return String(said).trim().replace(/\s+/g, " ").slice(0, 120);
  };
  function pick(x, y) {
    ui.hover.hidden = true;
    let n = document.elementFromPoint(x, y);
    if (!n || inHost(n) || n === document.documentElement || n === document.body) return null;
    while (n.parentElement && n.parentElement !== document.body && /^(span|small|i|b|strong|em|svg|path|li)$/i.test(n.tagName) && !/^(div|section|article)$/i.test(n.parentElement.tagName)) n = n.parentElement;
    return n;
  }
  function onMove(e) {
    if (orphaned()) return;
    if (!root || !review || card || inHost(e.target)) { if (ui.hover) ui.hover.hidden = true; return; }
    // A page can set its zoom at any moment; the pointer is the one thing that
    // is always moving, so it is where the overlay notices.
    holdScale();
    const n = pick(e.clientX, e.clientY);
    if (!n) return;
    const r = n.getBoundingClientRect();
    if (ui.hover.hidden) {
      ui.hover.hidden = false;
      ui.hover.classList.add("jump");
      requestAnimationFrame(() => ui.hover.classList.remove("jump"));
    }
    ui.hover.style.left = r.left + scrollX - 2 + "px"; ui.hover.style.top = r.top + scrollY - 2 + "px";
    ui.hover.style.width = r.width + 4 + "px"; ui.hover.style.height = r.height + 4 + "px";
    ui.hover.classList.toggle("low", r.top < 30);
    $(".tag", ui.hover).textContent = describe(n) + " · click to add a note";
  }
  /**
   * Some pages stop every event at the document, in the capture phase, to
   * drive their own menus or drags. Capture reaches the document long before
   * it reaches anything inside the overlay, so BMQ's own buttons never hear
   * the click: the highlight still follows the pointer and the composer still
   * opens — BMQ's document listener runs either way, because stopPropagation
   * is not stopImmediatePropagation — but pressing Add, or Send, or anything
   * in the panel, did nothing at all. An overlay that looks alive and is not
   * is worse than one that never appeared.
   *
   * So every click headed into the overlay is given a number, and the overlay's
   * own root says when that number arrives. A turn of the event loop later —
   * not a microtask, which runs *between* the listeners of one dispatch and so
   * always arrives before the click has finished travelling — if the number
   * never came, the page swallowed it, and it is dispatched again on whatever
   * is under the pointer. Nothing can be done twice: the second click is only
   * ever made when the first demonstrably did not land.
   */
  let clickSeq = 0, clickLanded = 0;
  function relayClick(e, consumed) {
    // A click BMQ has already acted on in the capture phase — the one that
    // closes the device dropdown, say — is not a click that went missing. It
    // did its job on the way past, and sending it on again would press
    // whatever the thing it closed was covering.
    if (e.bmqRelayed || consumed) return;
    const seq = ++clickSeq;
    // What was under the pointer when the press happened, read now. A handler
    // in the capture phase can take its own element away — closing a dropdown
    // is exactly that — and a click relayed onto whatever moved into those
    // pixels afterwards would press something nobody aimed at.
    const aimed = root.elementFromPoint?.(e.clientX, e.clientY);
    setTimeout(() => {
      if (clickLanded === seq || !root || !aimed?.isConnected) return;
      const at = root.elementFromPoint?.(e.clientX, e.clientY);
      if (!at || at === root.host || at !== aimed) return;
      // Not composed, deliberately. A composed event dispatched inside the
      // shadow tree still runs its capture phase from the window down, so the
      // page would swallow the second click exactly as it swallowed the first.
      // Uncomposed, its path is the overlay's own tree and nothing else, which
      // is the only place it has any business being.
      const again = new MouseEvent("click", {
        bubbles: true, composed: false, cancelable: true,
        clientX: e.clientX, clientY: e.clientY, button: e.button,
      });
      again.bmqRelayed = true;
      // A synthetic click carries out no default action, so a field it landed
      // in has to be focused by hand or there would be nowhere to type.
      if (at.matches("input, textarea, select, [contenteditable]")) at.focus({ preventScroll: true });
      at.dispatchEvent(again);
    }, 0);
  }

  function onClick(e) {
    if (orphaned()) return;
    if (dragged) return; // the release at the end of a drag is not a click
    // Whether the click was inside the dropdown is a question of geometry, not
    // of the event's target: in production the shadow root is closed, so both
    // e.target and composedPath() stop at the host, and every click — including
    // the ones on the dropdown's own rows — looked like a click outside.
    const consumed = !!picks && !within(picks, e);
    if (consumed) closePicks();
    if (root && inHost(e.target)) return relayClick(e, consumed);
    if (!root || !review) return;
    // Past that guard the click was on the page, which is outside the panel's
    // menu wherever the menu happens to be floating.
    closePanelMenu();
    e.preventDefault(); e.stopPropagation();
    // A written composer keeps the click: closing it here is how a note that
    // took a minute to write used to vanish.
    if (card?.dirty?.()) return nudge(card);
    if (card) closeCard();
    if (!me) return askWhoIsReviewing();
    const n = pick(e.clientX, e.clientY); if (!n) return;
    const r = n.getBoundingClientRect();
    if (repoint) return void pointHere(n, e, r);
    // Describing what was clicked must never cost the reviewer the click: a
    // page can put an element anywhere, including outside the body.
    let element = "Section", selector = "", tag = "", anchorText = "";
    try { element = describe(n); selector = selectorFor(n); tag = n.tagName.toLowerCase(); anchorText = textOf(n); } catch { /* keep the fallbacks */ }
    openComposer({
      element, selector, tag, anchorText,
      // A content script only runs in the top frame, so nothing inside an
      // embedded page can be hovered, clicked or photographed from here.
      embedded: n.tagName === "IFRAME" ? n.src || "" : null,
      node: n,
      rectNow: () => {
        const b = n.getBoundingClientRect();
        return { rect: { x: b.left, y: b.top, w: b.width, h: b.height } };
      },
      ensureVisible: () => {
        const keep = { x: scrollX, y: scrollY };
        const b = n.getBoundingClientRect();
        if (b.top < 0 || b.bottom > innerHeight || b.left < 0 || b.right > innerWidth) n.scrollIntoView({ block: "center", inline: "nearest", behavior: "instant" });
        return () => scrollTo(keep.x, keep.y);
      },
      rel_x: (e.clientX - r.left) / (r.width || 1), rel_y: (e.clientY - r.top) / (r.height || 1),
      abs_x: e.clientX + scrollX, abs_y: e.clientY + scrollY, client: { x: e.clientX, y: e.clientY },
      // The box it had, so a reload can tell this copy from the other four.
      abs_w: r.width, abs_h: r.height,
      // Where this was written. A prototype can route away mid-sentence.
      page_url: location.href, page_title: document.title,
      rect: { x: r.left, y: r.top, w: r.width, h: r.height },
      meta: { browser: navigator.userAgent.match(/(Chrome|Edg|Firefox|Safari)\/[\d.]+/)?.[0] || "browser", viewport: viewportLabel() },
    });
  }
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
    const one = (sel) => { try { return doc.querySelectorAll(sel).length === 1; } catch { return false; } };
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
        if (anchor) { parts.unshift(anchor); best = parts.join(" > "); if (one(best)) return best; break; }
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
      left: it.abs_x - it.abs_w * (it.rel_x ?? 0.5), top: it.abs_y - it.abs_h * (it.rel_y ?? 0.5),
      w: it.abs_w || 0, h: it.abs_h || 0,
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
    try { all = it.selector ? [...doc.querySelectorAll(it.selector)] : []; } catch { all = []; }
    const box = (n) => n.getBoundingClientRect();
    all = all.filter((n) => { const r = box(n); return r.width || r.height; });
    if (!all.length) return { node: null, sure: false };
    if (all.length === 1) return { node: all[0], sure: true };

    const want = writtenRect(it);
    if (!want) return { node: all[0], sure: false };
    const win = doc.defaultView || window;
    const sx = win.scrollX || 0, sy = win.scrollY || 0;
    const far = (n) => {
      const r = box(n);
      return Math.abs(r.left + sx - want.left) + Math.abs(r.top + sy - want.top)
        + Math.abs(r.width - want.w) + Math.abs(r.height - want.h);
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
  const ANCHOR_WHY = {
    text: "Found by its wording. The selector this was written with does not match any more, so this may be a different element that says the same thing.",
    where: "Approximate. The element this was written on is not on this screen any more, so the marker sits where it was written.",
  };

  /**
   * Where a note's marker goes. `exact` is false when the element it was
   * written on is not on this screen any more and the marker is falling back
   * to the coordinates it was written at — which is a guess, and says so.
   */
  function locate(it) {
    // A note written on a device is placed against that device's frame while
    // the wall is up: judging it against the page behind said "approximate"
    // for an element that is right there in the frame.
    //
    // With the wall down it has no place on this page at all. Its coordinates
    // are a 384-wide phone's, and dropping them on a desktop layout put its
    // number in the sidebar — the reviewer's own words: the desktop is showing
    // the mobile's things.
    if (!wall && it.device) return { x: it.abs_x, y: it.abs_y, exact: false, elsewhere: true };
    if (wall && it.device) {
      const figure = $$(".dev", wall).find((f) => {
        const d = MOBILE_SIZES.find((x) => x.id === f.dataset.id);
        return d && labelOf(d) === it.device;
      });
      let doc = null;
      try { doc = $("iframe", figure)?.contentDocument; } catch { doc = null; }
      if (doc) {
        if (nodeFor(it, doc).node) return { x: it.abs_x, y: it.abs_y, exact: true, how: "selector" };
        return { x: it.abs_x, y: it.abs_y, exact: false, how: findByText(it, doc) ? "text" : "where" };
      }
    }
    const { node, sure } = nodeFor(it);
    // Several copies and no box on the note to tell them apart: the marker
    // goes back to the coordinates it was written at, and says it is a guess.
    const at = (el2, how) => {
      const r = el2.getBoundingClientRect();
      return { x: r.left + scrollX + r.width * it.rel_x, y: r.top + scrollY + r.height * it.rel_y, exact: how === "selector", how };
    };
    if (node && sure) return at(node, "selector");
    // The selector found nothing, so the words are what is left to go on. A
    // marker on the thing the note is about beats one on the pixels it used
    // to be at. A copy that is merely unsure is not second-guessed here.
    if (!node) {
      const said = findByText(it);
      if (said) return at(said, "text");
    }
    return { x: it.abs_x, y: it.abs_y, exact: false, how: "where" };
  }

  // ---------- cards ----------
  function place(c, x, y, { fixed = false } = {}) {
    clearBubble(); // a hint has nothing to say once a card is open over it
    root.appendChild(c); card = c;
    if (fixed) {
      // Over a device frame: the point is on screen, not in the page.
      c.classList.add("fixed");
      const w = 340, h = c.offsetHeight || 320;
      c.style.left = Math.max(12, Math.min(innerWidth - w - 12, x + 18)) + "px";
      c.style.top = Math.max(12, Math.min(innerHeight - h - 12, y + 18)) + "px";
      return;
    }
    const w = 340, h = c.offsetHeight || 320, right = panelWidth();
    let left = x + 18, top = y + 18;
    if (left - scrollX + w > innerWidth - right - 12) left = x - w - 18;
    if (top - scrollY + h > innerHeight - 12) top = Math.max(y - h - 18, scrollY + 8);
    c.style.left = Math.max(scrollX + 8, left) + "px"; c.style.top = top + "px";
  }
  // `which` closes one specific card. Without it, whatever is open closes.
  // A composer that is still capturing its screenshot must only ever close
  // itself: by the time the capture returns, the reviewer may have opened a
  // second composer, and that one is not ours to remove.
  /**
   * The picture, full window. A note's evidence is a screenshot, and a
   * screenshot that can only be seen at 324 by 202 is evidence nobody reads:
   * pressing it opens it over the page, fitted, and pressing it again shows it
   * at its own pixels with room to scroll around.
   *
   * It is its own layer rather than part of the card: the card is 372 wide and
   * anchored to a marker, and this belongs to the window.
   */
  function openLightbox(pictures, start = 0, title = "") {
    if (!pictures.length) return;
    closeLightbox();
    let at = Math.max(0, start);
    const box = el("div", "lightbox", `
      <div class="lb-top">
        <span class="lb-cap"></span>
        <div class="lb-tools">
          <button class="lb-b" type="button" data-act="prev" aria-label="The picture before this one">‹</button>
          <button class="lb-b" type="button" data-act="next" aria-label="The next picture">›</button>
          <button class="lb-b" type="button" data-act="zoom" aria-pressed="false">Actual size</button>
          <button class="lb-b lb-x" type="button" data-act="close" aria-label="Close">${`<i class="glyph" style="--glyph:url(${iconUrl("close")})"></i>`}</button>
        </div>
      </div>
      <div class="lb-stage"><img alt=""></div>`);
    box.setAttribute("role", "dialog");
    box.setAttribute("aria-modal", "true");
    box.setAttribute("aria-label", title || "Screenshot");

    const img = $("img", box), stage = $(".lb-stage", box), cap = $(".lb-cap", box);
    const many = pictures.length > 1;
    $$('[data-act="prev"],[data-act="next"]', box).forEach((b) => { b.hidden = !many; });

    const show = () => {
      const p = pictures[at];
      img.src = p.src;
      cap.textContent = [title, many ? p.cap : "", p.at ? when(p.at) : ""].filter(Boolean).join(" · ");
    };
    const step = (n) => { at = (at + n + pictures.length) % pictures.length; show(); };
    show();

    const zoom = $('[data-act="zoom"]', box);
    const setZoom = (on) => {
      stage.classList.toggle("actual", on);
      zoom.setAttribute("aria-pressed", String(on));
      zoom.textContent = on ? "Fit" : "Actual size";
    };
    zoom.onclick = () => setZoom(!stage.classList.contains("actual"));
    img.onclick = (e) => { e.stopPropagation(); setZoom(!stage.classList.contains("actual")); };
    $('[data-act="close"]', box).onclick = closeLightbox;
    $('[data-act="prev"]', box).onclick = () => step(-1);
    $('[data-act="next"]', box).onclick = () => step(1);
    // Anywhere off the picture closes it, the way a lightbox always has.
    box.onclick = (e) => { if (!e.target.closest(".lb-tools")) closeLightbox(); };
    box.addEventListener("keydown", (e) => {
      e.stopPropagation();
      if (e.key === "Escape") closeLightbox();
      if (many && e.key === "ArrowLeft") step(-1);
      if (many && e.key === "ArrowRight") step(1);
    });

    root.appendChild(box);
    light = box;
    setTimeout(() => $('[data-act="close"]', box)?.focus({ preventScroll: true }), 0);
  }

  function closeLightbox() {
    light?.remove();
    light = null;
  }

  function closeCard(which) {
    // Guarded because these are wired to click handlers: a stray event object
    // must close whatever is open, not be treated as the card to remove.
    if (which instanceof Element && which !== card) { which.stopVoice?.(); which.remove(); which.marker?.remove(); return; }
    card?.stopVoice?.();
    closeLightbox();
    card?.remove(); card = null;
    ghost?.remove(); ghost = null;
    resumeTour();
  }

  /** Draws attention back to the card the reviewer forgot they were writing. */
  function nudge(c) {
    c.classList.remove("nudge");
    void c.offsetWidth; // restart the animation
    c.classList.add("nudge");
    toast("Add this note or cancel it first.");
    $("#t", c).focus();
  }

  /**
   * The bargain every destructive step in the overlay makes: say what will be
   * lost, and offer both answers. Used by the composer, the editor, Disconnect
   * and "Remove everything".
   */
  function askFirst(where, { question, yes, no = "Cancel", before = null, onYes }) {
    if ($(".discard", where)) return null;
    const row = el("div", "discard", `<span class="grow">${esc(question)}</span>
      <div class="row2"><button class="btn-t del" type="button" data-act="drop">${esc(yes)}</button>
        <button class="btn-t" type="button" data-act="stay">${esc(no)}</button></div>`);
    if (before) before.before(row); else where.append(row);
    $('[data-act="stay"]', row).onclick = () => row.remove();
    $('[data-act="drop"]', row).onclick = () => onYes(row);
    return row;
  }

  /**
   * Labels and priority are icons in the toolbar now, each opening a small
   * list over the card. What is chosen shows as a line at the top of the note,
   * the way the design has it.
   */
  /**
   * Puts text into a field where the cursor is, rather than over what is
   * already written: a line offered is a line to build on.
   */
  function putIn(field, text) {
    const at = field.selectionStart ?? field.value.length;
    const to = field.selectionEnd ?? at;
    field.value = field.value.slice(0, at) + text + field.value.slice(to);
    const end = at + text.length;
    field.focus({ preventScroll: true });
    try { field.setSelectionRange(end, end); } catch { /* a field can refuse a range */ }
    field.dispatchEvent(new Event("input", { bubbles: true }));
  }

  /** Shuts whichever little list is open. True if there was one. */
  function closeNoteMenu(c) {
    const menu = $(".note-menu", c);
    if (!menu) return false;
    menu.remove();
    $$("[aria-expanded]", c).forEach((b) => b.setAttribute("aria-expanded", "false"));
    return true;
  }

  function wireNoteMenus(c) {
    const tags = $("#noteTags", c);

    const paint = () => {
      const bits = [
        ...(c.picked.priority ? [`⚑ ${priorityName(c.picked.priority)}`] : []),
        ...c.picked.labels.map((l) => `# ${l}`),
      ];
      tags.hidden = !bits.length;
      tags.textContent = bits.join("   ");
      $('[data-act="labels"]', c).setAttribute("aria-pressed", String(!!c.picked.labels.length));
      $('[data-act="priority"]', c).setAttribute("aria-pressed", String(!!c.picked.priority));
    };
    paint();

    const open = (anchor, kind) => {
      const already = $(".note-menu", c);
      already?.remove();
      if (already?.dataset.kind === kind) return anchor.setAttribute("aria-expanded", "false");

      // A line written before is not a thing that is on or off: it is put in
      // and then it is the reviewer's to edit, so its rows are plain buttons.
      if (kind === "again") {
        const menu = el("div", "note-menu wide", snippets().map((line) => `<button type="button" class="opt line" data-line="${esc(line)}"><span>${esc(line)}</span></button>`).join(""));
        menu.dataset.kind = kind;
        c.appendChild(menu);
        anchor.setAttribute("aria-expanded", "true");
        $$("[data-line]", menu).forEach((b) => b.onclick = () => {
          putIn($("#t", c), b.dataset.line);
          closeNoteMenu(c);
        });
        return;
      }
      const rows = kind === "labels"
        ? labels().map((l) => ({ value: l, name: l, on: c.picked.labels.includes(l) }))
        : PRIORITIES.map((p) => ({ value: p.id, name: p.name, on: c.picked.priority === p.id }));
      const menu = el("div", "note-menu", rows.map((r) => `<button type="button" class="opt" ${kind === "labels" ? "data-l" : "data-p"}="${esc(r.value)}" role="checkbox" aria-checked="${r.on}">
        <span class="box" aria-hidden="true">✓</span><span>${esc(r.name)}</span></button>`).join(""));
      menu.dataset.kind = kind;
      c.appendChild(menu); // over the card, not clipped inside its white body
      anchor.setAttribute("aria-expanded", "true");

      $$("[data-l],[data-p]", menu).forEach((b) => b.onclick = () => {
        if (kind === "labels") {
          const l = b.dataset.l;
          c.picked.labels = c.picked.labels.includes(l) ? c.picked.labels.filter((x) => x !== l) : [...c.picked.labels, l];
        } else {
          const p = b.dataset.p;
          c.picked.priority = c.picked.priority === p ? null : p;
          $$("[data-p]", menu).forEach((other) => other.setAttribute("aria-checked", "false"));
        }
        b.setAttribute("aria-checked", String(kind === "labels" ? c.picked.labels.includes(b.dataset.l) : c.picked.priority === b.dataset.p));
        paint();
      });
    };

    $('[data-act="labels"]', c).onclick = (e) => open(e.currentTarget, "labels");
    $('[data-act="priority"]', c).onclick = (e) => open(e.currentTarget, "priority");
    $('[data-act="again"]', c)?.addEventListener("click", (e) => open(e.currentTarget, "again"));
    // Anywhere else in the card closes whichever is open.
    c.addEventListener("click", (e) => {
      if (e.target.closest(".note-menu, [data-act='labels'], [data-act='priority'], [data-act='again']")) return;
      closeNoteMenu(c);
    });
  }

  /**
   * The grip moves the card. A composer lands next to what was clicked, which
   * is sometimes exactly what it needs to be looked at — so it can be pushed
   * out of the way without losing what is written in it.
   */
  let dragged = false;

  function wireGrip(c) {
    const grip = $(".note-grip", c);
    if (!grip) return;
    grip.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      e.stopPropagation();
      const box = c.getBoundingClientRect();
      const fixed = c.classList.contains("fixed");
      const from = { x: e.clientX, y: e.clientY, left: parseFloat(c.style.left) || 0, top: parseFloat(c.style.top) || 0 };
      c.classList.add("moving");

      const move = (ev) => {
        const left = from.left + (ev.clientX - from.x);
        const top = from.top + (ev.clientY - from.y);
        // Kept on screen: a card dragged past the edge is a card lost.
        const minX = fixed ? 8 : scrollX + 8;
        const maxX = (fixed ? 0 : scrollX) + innerWidth - box.width - 8;
        const minY = fixed ? 8 : scrollY + 8;
        const maxY = (fixed ? 0 : scrollY) + innerHeight - 40;
        c.style.left = Math.max(minX, Math.min(maxX, left)) + "px";
        c.style.top = Math.max(minY, Math.min(maxY, top)) + "px";
      };
      // On the window, not on the grip: a 3px handle is easy to slide off, and
      // pointer capture is not always granted.
      const drop = () => {
        removeEventListener("pointermove", move, true);
        removeEventListener("pointerup", drop, true);
        removeEventListener("pointercancel", drop, true);
        c.classList.remove("moving");
        // The click that follows a drag is not a click on the page: without
        // this, letting go over the page closed the card or opened another.
        dragged = true;
        setTimeout(() => { dragged = false; }, 0);
      };
      addEventListener("pointermove", move, true);
      addEventListener("pointerup", drop, true);
      addEventListener("pointercancel", drop, true);
    });
  }

  /**
   * The card a note is written in, and edited in: the Figma composer. One
   * field — the first line is the title, the rest is the description — a
   * toolbar of labels, priority and the mic, and one black button.
   */
  function noteCard({ element, embedded, action, tidy = false, again = false }) {
    const icon = (name) => `<i class="glyph" style="--glyph:url(${iconUrl(name)})"></i>`;
    return `
      <div class="note-head">
        <button class="note-grip" type="button" data-act="move" aria-label="Move this note card" title="Drag to move${element ? ` · on ${esc(element)}` : ""}"></button>
        <button class="note-x" data-act="cancel" aria-label="Close">${icon("close")}</button>
      </div>
      <div class="note-tags" id="noteTags" hidden></div>
      <div class="note-field" id="tField">
        <textarea id="t" placeholder="What should change" maxlength="600"></textarea>
      </div>
      <div class="ref-shelf" id="refShelf" hidden></div>
      <div class="microw"><span class="fine" id="micNote" role="status" aria-live="polite"></span></div>
      ${tidy ? `<div class="tidy" id="tidyRow"></div>` : ""}
      <p class="err" id="cardErr"></p>
      ${embedded === null || embedded === undefined ? "" : `<p class="note-embed">BMQ cannot see inside an embedded page: this note is about the frame itself.${safeUrl(embedded) ? ` <a href="${esc(safeUrl(embedded))}" target="_blank" rel="noopener noreferrer">Open it in its own tab</a>.` : ""}</p>`}
      <div class="note-tools">
        <div class="note-icons">
          <button class="tool" type="button" data-act="labels" aria-label="Labels" title="Labels" aria-expanded="false">${icon("label-important")}</button>
          <button class="tool" type="button" data-act="priority" aria-label="Priority" title="Priority" aria-expanded="false">${icon("flag-02")}</button>
          ${again && snippets().length ? `<button class="tool" type="button" data-act="again" aria-label="Something written before" title="Something written before" aria-expanded="false">↩</button>` : ""}
        </div>
        <button class="add" type="button" data-act="${action.act}">${esc(action.label)}</button>
      </div>`;
  }

  /** The one field, read the way the design means it: line one is the title. */
  function splitNote(text) {
    const [headline, ...rest] = String(text || "").split("\n");
    return { title: (headline || "").trim().slice(0, 120), desc: rest.join("\n").trim() };
  }

  /**
   * Lines the reviewer has already written on this prototype, newest first.
   * A review repeats itself — "Spacing is off", "Copy is unclear", the same
   * sentence on the eleventh screen as on the first — and the shortest way to
   * offer that is to offer what they actually wrote, rather than a list of
   * generic ones somebody would have to author and keep.
   */
  function snippets() {
    const seen = [];
    for (let i = items.length - 1; i >= 0 && seen.length < 8; i -= 1) {
      const line = (items[i].title || "").trim();
      if (line && !seen.includes(line)) seen.push(line);
    }
    return seen;
  }

  function startingPick() {
    const last = items[items.length - 1];
    return { labels: last ? [...last.labels] : [], priority: null };
  }

  /**
   * A picture the reviewer pasted into a note: a design it should have looked
   * like, a screenshot from somewhere else. Scaled down and re-encoded, so
   * what goes into storage is a reference and not a 12-megapixel phone photo.
   */
  function shrinkPasted(file, max = 1400) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error("That picture could not be read."));
      reader.onload = () => {
        const img = new Image();
        img.onerror = () => reject(new Error("That is not a picture."));
        img.onload = () => {
          const scale = Math.min(1, max / Math.max(img.width, img.height));
          const canvas = document.createElement("canvas");
          canvas.width = Math.max(1, Math.round(img.width * scale));
          canvas.height = Math.max(1, Math.round(img.height * scale));
          canvas.getContext("2d").drawImage(img, 0, 0, canvas.width, canvas.height);
          resolve(canvas.toDataURL("image/jpeg", 0.8));
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  }

  /**
   * Pasting a picture into the note it belongs to. A reviewer comparing a
   * build against a design has the design on the clipboard already; asking
   * them to save it to a file first is asking them not to bother.
   */
  function wirePaste(c, fieldId = "t") {
    const field = $("#" + fieldId, c), shelf = $("#refShelf", c), note = $("#micNote", c);
    const paint = () => {
      shelf.hidden = !c.picked.ref;
      shelf.innerHTML = c.picked.ref
        ? `<img src="${esc(safeShot(c.picked.ref))}" alt="Pasted reference"><button type="button" class="x" data-act="drop-ref" aria-label="Remove this picture" title="Remove this picture">✕</button>`
        : "";
      $('[data-act="drop-ref"]', shelf)?.addEventListener("click", () => { c.picked.ref = null; paint(); });
    };
    paint();
    field.addEventListener("paste", async (e) => {
      const file = [...(e.clipboardData?.items || [])].find((i) => i.type.startsWith("image/"))?.getAsFile();
      if (!file) return; // pasted text is text
      e.preventDefault();
      try {
        c.picked.ref = await shrinkPasted(file);
        note.className = "fine";
        note.textContent = "Picture added to this note.";
        paint();
      } catch (err) {
        note.className = "fine warn";
        note.textContent = err.message;
      }
    });
  }

  /**
   * The click that finishes "Point at it". Everything that says where the note
   * belongs is rewritten; everything that is a record of when it was written —
   * the words, the picture, who wrote it — is left alone.
   */
  async function pointHere(n, e, r) {
    const it = items.find((x) => x.id === repoint);
    stopRepoint(true);
    if (!it) return;
    let element = it.element, selector = it.selector, tag = it.tag, anchorText = it.anchorText;
    try { element = describe(n); selector = selectorFor(n); tag = n.tagName.toLowerCase(); anchorText = textOf(n); } catch { /* keep what the note had */ }
    const at = {
      element, selector, tag, anchorText,
      rel_x: (e.clientX - r.left) / (r.width || 1), rel_y: (e.clientY - r.top) / (r.height || 1),
      abs_x: e.clientX + scrollX, abs_y: e.clientY + scrollY,
      page_url: location.href, page_title: document.title, edited: Date.now(),
    };
    await commit(editing(it.id, (note) => ({ ...note, ...at })));
    render();
    const now = current(it);
    if (now) openDetail(now);
    toast(`Note #${numberOf(now || it)} now points at ${element}.`);
  }

  function openComposer(d) {
    closeCard(); ui.hover.hidden = true;
    ghost = el("div", "marker active", String(items.length + 1));
    ghost.style.left = d.abs_x + "px";
    ghost.style.top = d.abs_y + "px";
    if (d.fixed) ghost.hidden = true; // its page position is behind the wall
    ui.layer.appendChild(ghost);
    const mine = ghost;
    const c = el("div", "card compose", noteCard({ element: d.element, embedded: d.embedded, action: { act: "add", label: "Add to list" }, again: true }));
    c.marker = mine;
    // What was carried over from the last note is not work the reviewer would
    // miss, so an empty composer still closes without asking; changing it, or
    // pasting a picture, is work like anything else. A recording in flight is
    // too: without that, a route change closes the card and a click on Add
    // saves the note without the words being spoken into it.
    const started = startingPick();
    c.picked = { ...started, ref: null };
    c.dirty = () => !!($("#t", c).value.trim() || c.picked.ref || c.voiceBusy?.()
      || c.picked.labels.join("|") !== started.labels.join("|")
      || c.picked.priority !== started.priority);
    wireMic(c, "t", { first: true });
    wireNoteMenus(c);
    wirePaste(c, "t");
    wireGrip(c);
    place(c, d.fixed ? d.client.x : d.abs_x, d.fixed ? d.client.y : d.abs_y, { fixed: !!d.fixed });
    // preventScroll: the page must not jump because a card took the focus.
    setTimeout(() => $("#t", c).focus({ preventScroll: true }), 0);
    // Esc belongs to the mic while it is listening; it closes the card only
    // once nothing is being dictated.
    c.addEventListener("keydown", (e) => {
      e.stopPropagation();
      if (e.key === "Escape" && !closeNoteMenu(c)) leave();
      if ((e.metaKey || e.ctrlKey) && e.key === "Enter") submit();
    });
    $$('[data-act="cancel"]', c).forEach((b) => b.onclick = () => leave());
    // Escape and ✕ on an empty composer close it. On a written one they ask,
    // because a note takes a minute to write and a keystroke to lose.
    c.leave = leave;
    function leave() {
      if (!c.dirty()) return closeCard();
      askFirst(c, {
        question: "Discard this note?", yes: "Discard", no: "Keep writing",
        before: $(".note-tools", c), onYes: () => closeCard(),
      });
    }
    $('[data-act="add"]', c).onclick = submit;
    async function submit() {
      // Pressing Add while still speaking means "this is the note" — so what
      // was said is written down first, rather than thrown away with the card.
      await c.finishVoice?.();
      // One field, the way the design has it: the first line is the line the
      // team reads, and anything under it is the detail.
      const { title, desc } = splitNote($("#t", c).value);
      if (!title) {
        // Silence here read as a broken button. Say what is missing.
        $("#cardErr", c).textContent = "Say what should change, and this is a note.";
        $("#t", c).focus();
        return;
      }
      $("#cardErr", c).textContent = "";
      // From here it is on its way to being a note, so it no longer counts as
      // unsaved work: the capture hides the card, and a click during it must
      // not be met with "add this note or cancel it first".
      c.dirty = () => false;
      const btn = $('[data-act="add"]', c); btn.disabled = true; btn.textContent = "Capturing…";
      c.style.visibility = "hidden"; mine.style.visibility = "hidden"; ui.bar.style.visibility = "hidden"; if (ui.panel) ui.panel.style.visibility = "hidden";
      const shot = await screenshot(d).catch(() => null);
      ui.bar.style.visibility = ""; if (ui.panel) ui.panel.style.visibility = "";
      const note = { id: "n-" + Date.now().toString(36), title, desc, labels: c.picked.labels.slice(),
        priority: c.picked.priority, ref: c.picked.ref || null,
        element: d.element, selector: d.selector, tag: d.tag || null, anchorText: d.anchorText || "", version: version || null, rel_x: d.rel_x, rel_y: d.rel_y, abs_x: d.abs_x, abs_y: d.abs_y,
        abs_w: d.abs_w ?? null, abs_h: d.abs_h ?? null, screenshot: shot, meta: d.meta,
        page_url: d.page_url || location.href, page_title: d.page_title || document.title, device: d.device || null, author_name: me.name, author_avatar: me.avatar || null, created: Date.now(), sent: null };
      // The marker goes on the element that was clicked, not on whatever the
      // selector finds first — on a page that repeats a screen those differ.
      if (d.node) clicked.set(note.id, new WeakRef(d.node));
      hint = null;
      tourDid("write");
      const first = !items.length;
      await commit((list) => [...list, note]); closeCard(c); togglePanel(true); render();
      if (!shot) warn("Added, but Chrome would not give a picture of this tab. Open the note and press Retake screenshot.");
      else if (first) hintOnce("firstNote", HINTS.firstNote());
      else toast(linked ? "Added. Send when the list is done." : "Added. Make the report when the list is done.");
    }
  }

  /**
   * "Tidy" under the description. Only there when writing help is on, only
   * runs on a click, and never replaces what was written without being asked:
   * the rewrite is offered next to the original, take it or leave it.
   */
  function wireTidy(c, fieldId = "d") {
    const row = $("#tidyRow", c);
    // No button for something that cannot run: a Tidy that only ever explains
    // itself is worse than no Tidy.
    if (!row || !writingWorks()) return;
    row.innerHTML = `<button class="btn-t" type="button" data-act="tidy">Tidy</button><span class="fine" id="tidyNote"></span>`;
    const note = $("#tidyNote", c);
    const field = $("#" + fieldId, c);

    const button = $('[data-act="tidy"]', c);
    button.onclick = async () => {
      const text = field.value.trim();
      if (!text) { field.focus(); return; }
      button.disabled = true;
      note.className = "fine";
      note.textContent = "Tidying…";

      let r;
      // finally, so a button can never be left disabled by a failed call.
      try {
        r = await send({ type: "ai-rewrite", kind: "tidy", text });
      } catch (err) {
        r = { ok: false, error: err.message };
      } finally {
        button.disabled = false;
      }
      if (!r?.ok) { note.className = "fine warn"; note.textContent = r.error; return; }
      note.textContent = "";

      // Shown, not applied. The reviewer keeps whichever they prefer.
      const offer = el("div", "offer", `<p class="was">${esc(r.text)}</p>
        <div class="row2"><button class="btn-p" type="button" data-act="take">Use this</button><button class="btn-t" type="button" data-act="keep">Keep mine</button></div>`);
      row.after(offer);
      $('[data-act="take"]', offer).onclick = () => { field.value = r.text; offer.remove(); };
      $('[data-act="keep"]', offer).onclick = () => offer.remove();
    };
  }

  /**
   * The mic under a note, which is two different things depending on what the
   * reviewer has given BMQ.
   *
   * With an API key that can hear, it is a recorder: press to start, press to
   * stop, and the provider they already chose for Tidy turns the recording
   * into words. This is the path that works everywhere, because it never asks
   * the browser to recognise anything — Brave ships Chrome's speech API with
   * Google's backend switched off, and nothing here goes near it.
   *
   * Without one it is a signpost: it puts the caret in the field and says
   * which keys start the machine's own dictation, since that costs nothing
   * and needs no key at all.
   *
   * `first` marks the composer, which is the one place the line shows itself
   * unprompted, once ever, so a reviewer finds out dictation is an option
   * without having to press a button to be told.
   */
  function wireMic(c, fieldId = "d", { first = false } = {}) {
    const field = $("#" + fieldId, c);
    const note = $("#micNote", c);
    const tools = $(".note-tools", c);
    const wrap = $("#" + fieldId + "Field", c);
    if (!field || !note) return;

    let timer = null;

    const hide = () => { clearTimeout(timer); timer = null; note.textContent = ""; };
    const shown = () => !!timer;
    /** One line, until something is typed or six seconds pass. */
    const say = () => {
      clearTimeout(timer);
      note.className = "fine keys";
      paintDictation(note);
      note.append(" ");
      // Keys change, and machines change hands: whatever said this is one
      // press away, rather than four clicks away in Settings.
      const change = el("button", "link inline", "Not these keys?");
      change.type = "button";
      change.onclick = () => { hide(); openDictation(field, { onDone: say }); };
      note.append(change);
      timer = setTimeout(hide, HINT_MS);
    };
    // Typing is the answer to the hint, so it takes the hint away — dictated
    // text included, which is exactly the same kind of event.
    field.addEventListener("input", () => { if (shown()) hide(); });

    const mic = el("button", "mic tool", `<i class="glyph" style="--glyph:url(${iconUrl("mic-01")})"></i>`);
    mic.type = "button";
    mic.setAttribute("data-act", "mic");
    const paintMic = (state) => {
      mic.classList.toggle("on", state === "on");
      mic.classList.toggle("busy", state === "busy");
      mic.disabled = state === "busy";
      const label = state === "on" ? "Stop and write it down" : state === "busy" ? "Writing down what you said" : micRecords() ? "Dictate" : "How to dictate";
      mic.setAttribute("aria-label", label);
      mic.title = label;
      mic.setAttribute("aria-pressed", state === "on" ? "true" : "false");
    };
    paintMic("off");
    const icons = $(".note-icons", c);
    if (icons) icons.appendChild(mic);
    else if (tools) tools.insertBefore(mic, $(".add", tools));
    else wrap?.appendChild(mic);

    // ---- recording -----------------------------------------------------
    // Starting and stopping are both round trips, and a second press can
    // arrive while the first is still in the air. `turn` is what a press
    // holds on to: anything that comes back holding an old one has been
    // superseded and says nothing.
    // `writing` is the only state that must outlive a press: words already
    // spoken and on their way back from the provider. A start still in the
    // air is not that — cancelling it loses nothing.
    let listening = false, writing = false, turn = 0, inFlight = null;

    const trouble = (text) => {
      note.className = "fine warn";
      note.textContent = text;
      clearTimeout(timer);
      timer = setTimeout(hide, 9000);
    };
    /** What the reviewer said, added after whatever they had already written. */
    const write = (said) => {
      // The card can have gone while the words were still travelling. Nothing
      // to write into, and nowhere to put them.
      if (!field.isConnected) return false;
      const gap = field.value && !/\s$/.test(field.value) ? " " : "";
      const room = field.maxLength > 0 ? field.maxLength - field.value.length - gap.length : Infinity;
      // Typing stops at the limit, so speaking has to as well — a note that
      // is quietly longer than the field allows is a note the field lied about.
      const kept = room >= said.length ? said : said.slice(0, Math.max(0, room));
      field.value += gap + kept;
      field.dispatchEvent(new Event("input", { bubbles: true }));
      field.focus({ preventScroll: true });
      return kept.length === said.length;
    };

    async function record() {
      const mine = ++turn;
      hide();
      note.className = "fine";
      note.textContent = "";
      listening = true;
      paintMic("on");
      const r = await send({ type: "voice-start" });
      // Stopped or thrown away while the start was still travelling.
      if (mine !== turn) { if (r?.ok) send({ type: "voice-cancel" }); return; }
      if (r?.ok) { note.className = "fine live"; note.textContent = "Listening… press the mic again to stop."; return; }
      listening = false;
      paintMic("off");
      if (r?.code === "busy") return trouble("Another note is already recording. Finish that one first.");
      if (r?.code === "need-permission") return trouble("BMQ opened a tab to ask for the microphone. Allow it there, then press the mic again — it is asked once, and never again on any site.");
      if (r?.code === "denied") return trouble("BMQ does not have the microphone. Open brave://extensions or chrome://extensions → BMQ → Details → Site settings → Microphone, set it to Allow, then press the mic again.");
      trouble(r?.error || `Could not open the microphone${r?.name ? ` (${r.name})` : ""}.`);
    }

    async function transcribeIt() {
      const mine = ++turn;
      listening = false;
      writing = true;
      paintMic("busy");
      note.className = "fine live";
      note.textContent = "Writing down what you said…";
      // `writing` is held until the words are actually in the field, not until
      // the reply arrives: the gap between the two was wide enough for an
      // Escape to close the card a moment before they landed.
      try {
        const r = await send({ type: "voice-stop" });
        if (mine !== turn) return; // thrown away while it was being written down
        paintMic("off");
        if (r?.ok) {
          note.textContent = "";
          note.className = "fine";
          if (!write(r.text)) trouble("Written down as far as the note has room for.");
          return;
        }
        if (r?.code === "silence") return trouble("Nothing was recorded. Press the mic and speak again.");
        if (r?.code === "idle") return trouble("That recording is no longer there. Press the mic and speak again.");
        trouble(r?.error || `${providerName()} could not write that down.`);
      } finally {
        writing = false;
      }
    }

    // The recorder has its own ceiling; when it hits it, this stops looking
    // like it is still listening and writes down what it got.
    // The ceiling closed the recording off; collect it rather than going on
    // looking like the microphone is still open.
    c.voiceCapped = () => { if (listening) press(); };
    /** Spoken but not yet written into the note. */
    c.voiceBusy = () => listening || writing;
    // A key arriving from another tab changes what this button is. Saying so
    // is the difference between a mic that has quietly become a recorder and
    // one the reviewer still believes is a signpost.
    c.repaintMic = () => { if (!listening && !writing) paintMic("off"); };
    /** Stops a recording. A transcription already in flight is left to land. */
    c.stopVoice = () => {
      // Escape must not close the card out from under words that are on their
      // way back: consumed, and the card stands until they arrive.
      if (!listening) return writing;
      turn++;
      listening = false;
      paintMic("off");
      hide();
      note.textContent = "";
      send({ type: "voice-cancel" });
      return true;
    };
    /** Whatever is in flight, finished — so a note can be saved with it in. */
    c.finishVoice = async () => {
      if (listening) await press();
      if (inFlight) await inFlight.catch(() => {});
    };

    /** One press, after whatever the last one is still doing. */
    function press() {
      const next = () => (listening ? transcribeIt() : record());
      // Only the newest press may declare the queue empty. Clearing it
      // unconditionally let an older one finish and report "nothing in
      // flight" while a transcription was still on its way back — which is
      // how Escape closed the card out from under the words.
      const mine = (inFlight ? inFlight.then(next, next) : next())
        .finally(() => { if (inFlight === mine) inFlight = null; });
      inFlight = mine;
      return mine;
    }

    mic.onclick = () => {
      if (micRecords()) return press();
      // No key that can hear, so the mic is a signpost instead. The first
      // press explains itself and asks which keys are the right ones — a guess
      // that cannot be corrected where it is made is worse than no guess.
      if (!shortcutKnown()) return openDictation(field, { onDone: say });
      field.focus({ preventScroll: true });
      say();
    };

    if (!first) return;
    // Once ever, on the same flag the other one-time hints use. A mic that
    // records needs no instructions, so it says nothing.
    if (micRecords()) return;
    chrome.storage.local.get("hints").then(({ hints = {} }) => {
      if (hints.dictation || !c.isConnected) return;
      chrome.storage.local.set({ hints: { ...hints, dictation: Date.now() } });
      say();
    });
  }


  // Chrome grabs the visible tab; we crop to the clicked section plus breathing room.
  // How much white is left around the element in a picture. The spotlight cuts
  // it out of the dim; this is the ring that makes the cut-out read as a
  // deliberate mark rather than a hole.
  const HALO = 10;

  /**
   * How much of the page goes in a picture. "With context" is what every note
   * has always been taken with and stays the default; the other two are for
   * the two things it is wrong for — a detail that is lost in the padding, and
   * a layout problem that only reads whole.
   *
   * It is one setting rather than a choice on every note. A reviewer's notes
   * on one prototype are mostly the same kind of note, and the note card has
   * no room for a fourth control.
   */
  const CROPS = [
    { id: "tight", name: "Just the element" },
    { id: "context", name: "With some page around it" },
    { id: "screen", name: "The whole screen" },
  ];
  const cropNow = () => (CROPS.some((c) => c.id === prefs.reports.crop) ? prefs.reports.crop : "context");

  async function screenshot(d) {
    // Chrome photographs what is on screen, so what is being photographed has
    // to be on it. The page is put back the moment the picture is taken.
    const restore = d.ensureVisible?.();
    await new Promise((r) => requestAnimationFrame(() => setTimeout(r, 80)));
    const r = await send({ type: "capture" }); if (!r?.ok) { restore?.(); return null; }
    const shot = d.rectNow?.()?.rect;
    restore?.();
    const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = r.dataUrl; });
    // Where the element was when the picture was taken, not where it was when the note was started:
    // a page that scrolled or reflowed in between — and something always does,
    // a lazy image, a sticky header, a click that scrolled a button into view —
    // left the crop framing whatever had moved into those coordinates.
    const rect = shot || d.rect;
    const s = img.width / innerWidth;
    const crop = cropNow();
    // Tight is the element and a hair of breathing room, and takes no minimum
    // size: the point of it is that a 40px icon comes out as a 40px icon.
    const pad = crop === "tight" ? 8 : 48;
    const x0 = Math.max(0, rect.x - pad), y0 = Math.max(0, rect.y - pad), x1 = Math.min(innerWidth, rect.x + rect.w + pad), y1 = Math.min(innerHeight, rect.y + rect.h + pad);
    const minW = crop === "tight" ? 0 : Math.min(innerWidth, 520);
    const minH = crop === "tight" ? 0 : Math.min(innerHeight, 280);
    const w = crop === "screen" ? innerWidth : Math.max(x1 - x0, minW);
    const h = crop === "screen" ? innerHeight : Math.max(y1 - y0, minH);
    const cx = crop === "screen" ? 0 : Math.max(0, Math.min(x0 - (w - (x1 - x0)) / 2, innerWidth - w));
    const cy = crop === "screen" ? 0 : Math.max(0, Math.min(y0 - (h - (y1 - y0)) / 2, innerHeight - h));
    const canvas = document.createElement("canvas"); canvas.width = Math.round(w * s); canvas.height = Math.round(h * s);
    const ctx = canvas.getContext("2d");
    const paint = () => ctx.drawImage(img, cx * s, cy * s, w * s, h * s, 0, 0, canvas.width, canvas.height);
    paint();

    // A spotlight, not a marking: everything but the element is dimmed and the
    // element is left as it was. A dashed box and a dot had to be looked for;
    // this one is read at a glance, and survives being made small in a report.
    const box = { x: (rect.x - cx) * s, y: (rect.y - cy) * s, w: rect.w * s, h: rect.h * s };
    const round = Math.min(6 * s, box.w / 2, box.h / 2);
    const cut = () => {
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(box.x, box.y, box.w, box.h, round);
      else ctx.rect(box.x, box.y, box.w, box.h);
    };
    ctx.fillStyle = "rgba(14,15,12,.45)";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.save();
    cut();
    ctx.clip();
    paint(); // the element again, out from under the dim
    ctx.restore();
    // A ring of white around the cut-out, so the element reads as lifted off
    // the page rather than merely uncovered. A hairline alone left a small
    // control looking like part of the dimmed page in a report; ten pixels of
    // white is what separates it at a glance and still at thumbnail size.
    const halo = HALO * s;
    ctx.save();
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(box.x - halo, box.y - halo, box.w + halo * 2, box.h + halo * 2, round + halo);
    else ctx.rect(box.x - halo, box.y - halo, box.w + halo * 2, box.h + halo * 2);
    ctx.fillStyle = "#fff";
    ctx.fill();
    ctx.restore();
    // The element again, over the white it now sits on.
    ctx.save();
    cut();
    ctx.clip();
    paint();
    ctx.restore();
    // Kept at the screen's own pixel density, up to 2400 across. Notes live in
    // local storage, which is unlimited, and this picture is the evidence —
    // being able to read the type in it is the whole point of it.
    if (canvas.width > 2400) {
      const small = document.createElement("canvas");
      small.width = 2400; small.height = Math.round(canvas.height * (2400 / canvas.width));
      small.getContext("2d").drawImage(canvas, 0, 0, small.width, small.height);
      return small.toDataURL("image/jpeg", 0.9);
    }
    return canvas.toDataURL("image/jpeg", 0.9);
  }

  /**
   * How a reviewer refers to a note out loud: its number, what it is on, and
   * where. `#3 · Card "Chase" · northwind.app/pricing`
   */
  function referenceTo(it, n) {
    let where = it.page_url;
    // An address a note was written at that will not parse is shown whole:
    // it is still the most useful thing anyone can be told about where it was.
    try { const u = new URL(it.page_url); where = u.host + (u.pathname === "/" ? "" : u.pathname); } catch { /* not a URL */ }
    return `#${n} · ${it.element} · ${where}`;
  }

  /**
   * Removing notes without a dialog in the way. What was there is kept for as
   * long as the offer stands, and "Undo" in the panel's status line puts it
   * back — cheaper than a confirmation on every single note.
   */
  let undone = null;
  async function removeWithUndo(drop, text) {
    clearTimeout(removeWithUndo.timer);
    const before = items.slice();
    undone = before;
    await commit((list) => list.filter((n) => !drop(n)));
    togglePanel(true); // the offer lives in the panel, so the panel has to be up
    render();
    sayHtml(`${esc(text)} <button type="button" class="link" data-act="undo">Undo</button>`);
    removeWithUndo.timer = setTimeout(() => { if (undone === before) { undone = null; if (hint?.html.includes("data-act=\"undo\"")) { hint = null; render(); } } }, 15000);
  }

  async function undoRemove() {
    if (!undone) return;
    const back = undone;
    undone = null;
    // Put back what was removed without taking away anything another tab has
    // written in the meantime.
    await commit((list) => {
      const have = new Set(list.map((n) => n.id));
      const restored = back.filter((n) => !have.has(n.id));
      return [...list, ...restored].sort((a, b) => a.created - b.created);
    });
    render();
    say("Put back.");
  }

  /** A note's number in the list, found by id: the object may be a stale copy. */
  const numberOf = (it) => items.findIndex((n) => n.id === it.id) + 1;
  /** The stored version of a note this tab is holding a copy of. */
  const current = (it) => items.find((n) => n.id === it.id) || it;

  function openDetail(it, { at = null } = {}) {
    if (card?.dirty?.()) return nudge(card);
    closeCard();
    it = current(it);
    const where = locate(it), { x, y } = where, i = numberOf(it);
    const ico = (act, name, label, on = null) =>
      `<button class="d-ico${act === "del" ? " del" : ""}" type="button" data-act="${act}" aria-label="${esc(label)}" title="${esc(label)}"${on === null ? "" : ` aria-pressed="${on}"`}><i class="glyph" style="--glyph:url(${iconUrl(name)})"></i></button>`;
    const shot = (src, cap) => `<figure><button class="d-open" type="button" data-shot="${esc(cap || "Screenshot")}" aria-label="Open this picture full size" title="Open full size"><img src="${esc(src)}" alt=""></button>${cap ? `<figcaption>${esc(cap)}</figcaption>` : ""}</figure>`;
    const before = safeShot(it.screenshot), after = safeShot(it.after);
    const c = el("div", "card detail", `<button class="d-x" type="button" data-act="close" aria-label="Close"><i class="glyph" style="--glyph:url(${iconUrl("close")})"></i></button>
      <div class="d-head">
        <div class="d-who"><span class="av">${avatarFor(it.author_name, it.author_avatar)}</span>${esc(it.author_name)} · ${when(it.created)}${it.edited ? ` · edited ${when(it.edited)}` : ""}</div>
        <div class="d-meta">
          <span class="n">#${i}</span>
          ${it.priority ? `<span class="tag ${it.priority}"># ${esc(priorityName(it.priority))}</span>` : ""}
          ${it.labels.map((l) => `<span class="tag"># ${esc(l)}</span>`).join("")}
          ${it.sent?.url ? `<a class="out" href="${esc(safeUrl(it.sent.url))}" target="_blank" rel="noopener noreferrer">In ${esc(dest.name)} ↗</a>` : ""}
        </div>
        <h4>${esc(it.title)}</h4>
        ${it.desc ? `<p class="d-desc">${esc(it.desc)}</p>` : ""}
        ${where.elsewhere ? `<span class="fine">Written on <b>${esc(it.device)}</b>, and marked there. Press the phone on the bar to see it on that device.</span>`
          : where.exact ? "" : `<span class="fine">${esc(ANCHOR_WHY[where.how] || ANCHOR_WHY.where)}${at ? "" : ` <button class="btn-t" type="button" data-act="repoint">Point at it</button>`}</span>`}
        ${it.screenshot ? "" : `<span class="fine">No screenshot — the capture was refused when this note was written. Retake takes one now.</span>`}
        <span class="fine">On <b>${esc(it.element)}</b>${it.device ? ` · <b>${esc(it.device)}</b>` : ""}${it.version ? ` · <b>${esc(it.version)}</b>` : ""} · ${esc(it.meta?.viewport)}</span>
      </div>
      ${before ? `<div class="d-shot"><div class="shots${after ? " two" : ""}">${shot(before, after ? "Before" : "")}${after ? shot(after, "After") : ""}</div></div>` : ""}
      ${safeShot(it.ref) ? `<figure class="ref"><img src="${esc(safeShot(it.ref))}" alt=""><figcaption>Pasted with this note</figcaption></figure>` : ""}
      <div class="d-acts">
        <div class="d-icons">
          ${ico("del", "delete-02", "Remove this note")}
          ${ico("edit", "pen-line", "Edit this note")}
          ${ico("copyref", "copy-01", "Copy reference")}
        </div>
        <button class="d-retake" type="button" data-act="retake">${it.after ? "Retake again" : "Retake"}</button>
      </div>
      <div class="d-status"><span class="fine" id="retakeNote"></span><span class="fine" id="refOut"></span></div>`);
    c.note = it; // so a change from another tab knows what is on screen
    // `at` is a point on screen: a note on a device frame opens beside the
    // marker that was pressed, not at the page coordinates underneath the wall.
    if (at) place(c, at.x, at.y, { fixed: true });
    else if (where.elsewhere) place(c, innerWidth / 2, innerHeight / 2, { fixed: true });
    else place(c, x, y);
    c.addEventListener("keydown", (e) => e.stopPropagation());
    $('[data-act="close"]', c).onclick = () => closeCard();
    $$(".d-open", c).forEach((b) => b.onclick = () => {
      const pictures = [
        ...(before ? [{ src: before, cap: after ? "Before" : "Screenshot", at: it.created }] : []),
        ...(after ? [{ src: after, cap: "After", at: it.afterAt }] : []),
      ];
      openLightbox(pictures, pictures.findIndex((p) => p.cap === b.dataset.shot), `#${i} ${it.title}`);
    });
    $('[data-act="del"]', c).onclick = async () => {
      closeCard();
      await removeWithUndo((n) => n.id === it.id, "Note removed.");
    };
    $('[data-act="edit"]', c).onclick = () => openEditor(it);
    $('[data-act="repoint"]', c)?.addEventListener("click", () => startRepoint(it));
    $('[data-act="retake"]', c).onclick = (e) => retake(it, e.currentTarget, $("#retakeNote", c));
    $('[data-act="copyref"]', c).onclick = async () => {
      const out = $("#refOut", c);
      const text = referenceTo(it, i);
      try {
        await navigator.clipboard.writeText(text);
        out.className = "fine ok";
        out.textContent = "Copied.";
      } catch {
        // No clipboard (an insecure origin, a denied permission): show the
        // line so it can still be selected by hand.
        out.className = "fine";
        out.textContent = text;
      }
    };
  }

  /**
   * A second picture of the same element, taken now. The first one is kept:
   * a report that shows what it looked like and what it looks like is worth
   * more than one that only shows the newer of the two.
   */
  /** The device frame a note was written in, if it is on the wall right now. */
  function frameFor(it) {
    if (!wall || !it.device) return null;
    const figure = $$(".dev", wall).find((f) => {
      const d = MOBILE_SIZES.find((x) => x.id === f.dataset.id);
      return d && labelOf(d) === it.device && !f.hidden;
    });
    const frame = figure ? $("iframe", figure) : null;
    try { return frame?.contentDocument?.body ? frame : null; } catch { return null; }
  }

  async function retake(it, button, note) {
    const frame = frameFor(it);
    if (frame) return retakeInFrame(it, button, note, frame);

    const n = nodeFor(it).node;
    if (!n) {
      note.className = "fine warn";
      note.textContent = "That element is not on this page any more. Open the page the note was written on and retake it there.";
      return;
    }

    button.disabled = true;
    note.className = "fine";
    note.textContent = "Taking it…";
    const keep = { x: scrollX, y: scrollY };
    n.scrollIntoView({ block: "center", inline: "nearest", behavior: "instant" });

    const r = n.getBoundingClientRect();
    const shot = await withOverlayHidden(() => screenshot({
      rect: { x: r.left, y: r.top, w: r.width, h: r.height },
      // The dot goes back where the reviewer clicked, relative to the element.
      client: { x: r.left + r.width * it.rel_x, y: r.top + r.height * it.rel_y },
    })).catch(() => null);

    // Put the page back where the reviewer had it.
    scrollTo(keep.x, keep.y);
    button.disabled = false;
    if (!shot) {
      note.className = "fine warn";
      note.textContent = "Chrome would not give a picture of this tab. Try again.";
      return;
    }
    it.after = shot;
    it.afterAt = Date.now();
    await commit(editing(it.id, (n) => ({ ...n, after: it.after, afterAt: it.afterAt })));
    closeCard();
    render();
    openDetail(current(it));
  }

  /**
   * A note taken on a device is retaken there: the frame is on screen, so the
   * picture is the element as that device draws it today.
   */
  async function retakeInFrame(it, button, note, frame) {
    const doc = frame.contentDocument;
    const n = nodeFor(it, doc).node;
    if (!n) {
      note.className = "fine warn";
      note.textContent = `That element is not on ${it.device} any more.`;
      return;
    }

    button.disabled = true;
    note.className = "fine";
    note.textContent = "Taking it…";
    const view = doc.defaultView;
    const keep = { x: view.scrollX, y: view.scrollY };
    n.scrollIntoView({ block: "center", inline: "nearest", behavior: "instant" });

    const zoom = Number(getComputedStyle(wall).getPropertyValue("--z")) || 1;
    const box = frame.getBoundingClientRect();
    const r = n.getBoundingClientRect();
    const rect = { x: box.left + r.left * zoom, y: box.top + r.top * zoom, w: r.width * zoom, h: r.height * zoom };
    const shot = await withOverlayHidden(() => screenshot({
      rect,
      client: { x: rect.x + rect.w * it.rel_x, y: rect.y + rect.h * it.rel_y },
    })).catch(() => null);

    view.scrollTo(keep.x, keep.y);
    button.disabled = false;
    if (!shot) {
      note.className = "fine warn";
      note.textContent = "Chrome would not give a picture of this tab. Try again.";
      return;
    }
    it.after = shot;
    it.afterAt = Date.now();
    await commit(editing(it.id, (n2) => ({ ...n2, after: it.after, afterAt: it.afterAt })));
    closeCard();
    render();
    openDetail(current(it), { at: { x: rect.x + rect.w, y: rect.y } });
  }

  /** Runs `fn` with BMQ's own furniture out of the picture. */
  async function withOverlayHidden(fn) {
    const hide = [card, ui.layer, ui.bar, ui.panel].filter(Boolean);
    hide.forEach((n) => { n.style.visibility = "hidden"; });
    try {
      return await fn();
    } finally {
      hide.forEach((n) => { n.style.visibility = ""; });
    }
  }

  /**
   * Editing a note after the fact. The same fields the composer offers, minus
   * the ones that describe where it was written: the element, the picture and
   * the position stay as they were, because they are a record of the moment.
   */
  /**
   * Editing is writing again: the same card the note was written in, with what
   * was written already in it. It used to be a form — a title field, a
   * description field, rows of chips — which is a second design for one thing.
   */
  function openEditor(it) {
    closeCard();
    const where = locate(it);
    const c = el("div", "card compose", noteCard({
      element: it.element, embedded: undefined,
      action: { act: "save", label: "Save" }, tidy: true,
    }));

    // Filled rather than templated, so nothing has to be escaped twice.
    $("#t", c).value = [it.title || "", it.desc || ""].filter(Boolean).join("\n");
    c.note = it;
    c.picked = { labels: [...(it.labels || [])], priority: it.priority || null, ref: it.ref || null };
    const was = { title: it.title || "", desc: it.desc || "", labels: (it.labels || []).join("|"), priority: it.priority || null, ref: it.ref || null };
    c.dirty = () => {
      if (c.voiceBusy?.()) return true; // spoken, not written down yet
      const { title, desc } = splitNote($("#t", c).value);
      return title !== was.title || desc !== was.desc
        || c.picked.labels.join("|") !== was.labels || (c.picked.priority || null) !== was.priority
        || (c.picked.ref || null) !== was.ref;
    };
    if (it.sent) {
      const note = $("#micNote", c);
      note.textContent = `Edited here only. The ${dest.words.item || "note"} already in ${dest.name} keeps what was sent.`;
    }

    wireMic(c, "t");
    wireTidy(c, "t");
    wireNoteMenus(c);
    wirePaste(c, "t");
    wireGrip(c);
    if (where.elsewhere) place(c, innerWidth / 2, innerHeight / 2, { fixed: true });
    else place(c, where.x, where.y);
    // preventScroll: the page must not jump because a card took the focus.
    setTimeout(() => {
      const f = $("#t", c);
      f.focus({ preventScroll: true });
      f.setSelectionRange(f.value.length, f.value.length);
    }, 0);

    c.addEventListener("keydown", (e) => {
      e.stopPropagation();
      if (e.key === "Escape" && !closeNoteMenu(c)) leave();
      if ((e.metaKey || e.ctrlKey) && e.key === "Enter") save();
    });
    $$('[data-act="cancel"]', c).forEach((b) => b.onclick = () => leave());
    $('[data-act="save"]', c).onclick = save;

    // Same bargain as the composer: unsaved changes are asked about, not lost.
    c.leave = leave;
    function leave() {
      if (!c.dirty()) return openDetail(it);
      askFirst(c, {
        question: "Throw away these changes?", yes: "Throw away", no: "Keep editing",
        before: $(".note-tools", c),
        onYes: () => { c.dirty = () => false; openDetail(it); },
      });
    }

    async function save() {
      await c.finishVoice?.();
      const { title, desc } = splitNote($("#t", c).value);
      if (!title) {
        $("#cardErr", c).textContent = "Say what should change, and this is a note.";
        $("#t", c).focus();
        return;
      }
      it.title = title;
      it.desc = desc;
      it.labels = c.picked.labels.slice();
      it.priority = c.picked.priority;
      it.ref = c.picked.ref || null;
      it.edited = Date.now();
      c.dirty = () => false;
      const { title: t, desc: dsc, labels: ls, priority, ref, edited } = it;
      await commit(editing(it.id, (n) => ({ ...n, title: t, desc: dsc, labels: ls, priority, ref, edited })));
      render();
      openDetail(current(it));
      toast("Note updated.");
    }
  }

  // ---------- one-time hints ----------
  // One bubble at a time, ever. Shown once each on the real page and
  // remembered in local.hints.

  const HINTS = {
    reviewOn: { title: "Review is on", text: "Hover anything, click to add a note." },
    firstNote: () => ({ title: "That is one", text: linked ? "Keep adding. Send when the list is done." : "Keep adding. Make the report when the list is done." }),
  };

  let bubble = null;

  function clearBubble() { bubble?.remove(); bubble = null; }

  /** anchor: an element in the shadow root, or null to sit bottom-centre. */
  function showBubble({ step, title, text, html, anchor, place = "above" }) {
    clearBubble();
    const b = el("div", "coach", `${step ? `<div class="step">${esc(step)}</div>` : ""}<b>${esc(title)}</b>${html || esc(text)}`);
    root.appendChild(b);
    bubble = b;
    // Stay clear of the panel when it is open, so the bubble never covers the
    // list it is talking about.
    const right = panelWidth() + 12;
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

  // ---------- the first run's four steps ----------
  // A tour that is watched is a tour that is skipped, so each step asks for
  // the thing it is teaching and gets out of the way the moment it is done.
  // Next is there for anyone who would rather read than try.
  //
  // It runs once, for someone who has never reviewed here: `hints.tour` marks
  // it done, and `hints.reviewOn` — set by the old one-line hint this replaces
  // — means they have been here before and need no tour at all.

  const TOUR = [
    {
      id: "write",
      title: "Write one",
      text: "Hover the page. Whatever is under the cursor lights up — click it and say what should change.",
      anchor: () => null,
    },
    {
      id: "list",
      title: "There it is",
      text: "Every note lands in the list, which opens itself on the first one. Feedback opens it again after you close it, and Browse hands the page back when you want to click through it.",
      anchor: () => $('[data-act="feedback"]', ui.bar),
    },
    {
      id: "sizes",
      title: "And every screen",
      text: "The phone puts the page in ten devices at once, live. A note written in one remembers which device it was.",
      anchor: () => $('[data-act="mobile"]', ui.bar),
    },
    {
      id: "done",
      title: "When the list is done",
      text: "Make a report with screenshots, or send the batch to your tool. Nothing leaves this browser until you press one.",
      // Over the bar like the rest: the panel it is talking about is open on
      // the right, and a bubble anchored to its footer is pushed off the panel
      // and into the window's bottom edge, where it loses its own buttons.
      anchor: () => ui.bar,
    },
  ];

  let tourAt = -1;
  const touring = () => tourAt >= 0;

  async function startTour() {
    const { hints = {} } = await chrome.storage.local.get("hints");
    if (hints.tour || hints.reviewOn) return;
    // A prototype is walked through, so a step can be answered on one page and
    // the next asked on another. Where it had got to is remembered, or the
    // reviewer is put back to the beginning every time they follow a link.
    tourAt = Math.min(hints.tourAt || 0, TOUR.length - 1);
    paintTour();
  }

  /**
   * A step is cleared away behind anything that covers it — a dialog, a card,
   * the device dropdown — the same as a one-line hint. Unlike a hint, it has
   * to come back afterwards: a reviewer who opens Settings in the middle of
   * the tour was otherwise left with no tour at all, and no way to get it back
   * short of reloading the page.
   */
  function resumeTour() { if (touring() && !bubble && !$(".modal") && !card && !picks) paintTour(); }

  function paintTour() {
    if (!touring() || !root) return;
    const step = TOUR[tourAt];
    const last = tourAt === TOUR.length - 1;
    const b = showBubble({
      step: `Step ${tourAt + 1} of ${TOUR.length}`,
      title: step.title,
      html: `${esc(step.text)}<div class="row2 tour-acts">
        <button type="button" class="btn-t" data-act="tour-next">${last ? "Got it" : "Next"}</button>
        ${last ? "" : `<button type="button" class="link" data-act="tour-skip">Skip</button>`}</div>`,
      anchor: step.anchor(),
      place: step.place || "above",
    });
    $('[data-act="tour-next"]', b).onclick = () => nextTour();
    $('[data-act="tour-skip"]', b)?.addEventListener("click", () => endTour());
  }

  function nextTour() {
    if (!touring()) return;
    tourAt += 1;
    if (tourAt >= TOUR.length) return void endTour();
    paintTour();
    chrome.storage.local.get("hints").then(({ hints = {} }) =>
      chrome.storage.local.set({ hints: { ...hints, tourAt } }));
  }

  /** The reviewer just did what a step was asking for, so that step is over. */
  function tourDid(id) { if (touring() && TOUR[tourAt].id === id) nextTour(); }

  async function endTour() {
    tourAt = -1;
    clearBubble();
    const { hints = {} } = await chrome.storage.local.get("hints");
    await chrome.storage.local.set({ hints: { ...hints, tour: Date.now(), reviewOn: Date.now() } });
  }

  async function hintOnce(id, body) {
    // One bubble at a time: a hint over a step is two voices at once.
    if (touring()) return;
    const { hints = {} } = await chrome.storage.local.get("hints");
    if (hints[id]) return;
    await chrome.storage.local.set({ hints: { ...hints, [id]: Date.now() } });
    const b = showBubble({ ...body, anchor: ui.bar });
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

  /**
   * A page that sets CSS `zoom` on <html> scales everything under it, and the
   * overlay's host is under it. Every coordinate BMQ works in comes from
   * getBoundingClientRect(), which already reads in the zoomed space — so a
   * marker placed at what it reported was then drawn at that again times the
   * zoom, which put the highlight and every marker off by the zoom factor.
   *
   * Cancelling the zoom on the host puts the overlay back in the space its
   * measurements are in, and leaves it at the size it was designed at: a
   * `zoom` in the page's stylesheet is the page styling itself, not the
   * reviewer asking for everything to be bigger.
   */
  function holdScale() {
    if (!root) return;
    const z = Number(getComputedStyle(document.documentElement).zoom) || 1;
    // "initial" is what `all: initial` left on the host, and it means 1 — so
    // compare the numbers rather than the strings, or this would rewrite the
    // style on every mouse move for the whole life of the page.
    const undo = z === 1 ? 1 : 1 / z;
    if ((Number(root.host.style.zoom) || 1) !== undo) root.host.style.zoom = undo === 1 ? "1" : String(undo);
  }

  function render() { if (orphaned()) return; holdScale(); renderMarkers(); renderFrameMarks(); renderFrames(); if (panelOpen) renderPanel(); paintBar(); }
  /**
   * Embedded prototypes. A content script runs in the top frame only, so the
   * pointer never reaches BMQ while it is over an iframe: no highlight, no
   * click, no note, and — until now — no explanation either.
   *
   * So each frame gets a cover of our own while review is on. It carries the
   * one thing worth saying (open it in its own tab, where BMQ works) and lets
   * a note be written about the frame itself.
   */
  // An iframe that loads late, or one the page resizes, would otherwise keep
  // the cover it had, in the wrong place. Observing an element calls back at
  // once, so the covers are only redrawn when a frame has actually moved —
  // otherwise the observer would keep repainting what it just painted.
  const frameShapes = () => [...document.querySelectorAll("iframe")]
    .map((f) => { const r = f.getBoundingClientRect(); return `${Math.round(r.x)},${Math.round(r.y + scrollY)},${Math.round(r.width)},${Math.round(r.height)}`; })
    .join("|");
  let framesAt = "";
  const frameWatch = typeof ResizeObserver === "function"
    ? new ResizeObserver(() => { if (frameShapes() !== framesAt) renderFrames(); })
    : null;

  /**
   * Notes taken on a device belong to that device's frame. Their positions are
   * in the frame document's own coordinates, so the markers live inside the
   * scaled screen and move with what it is scrolled to — drawing them on the
   * page behind the wall, which is what used to happen, put a note's number
   * over whichever frame happened to be at those coordinates.
   */
  function renderFrameMarks() {
    if (!wall) return;
    for (const figure of $$(".dev", wall)) {
      const device = MOBILE_SIZES.find((d) => d.id === figure.dataset.id);
      const screen = $(".screen", figure);
      const frame = $("iframe", figure);
      let marks = $(".marks", figure);
      if (!marks) {
        marks = el("div", "marks");
        screen.appendChild(marks);
      }
      marks.textContent = "";
      if (figure.hidden || !device) continue;

      let doc = null;
      try { doc = frame.contentDocument; } catch { doc = null; }
      if (!doc) continue;
      const label = labelOf(device);
      const sx = doc.defaultView?.scrollX || 0;
      const sy = doc.defaultView?.scrollY || 0;

      items.forEach((it, i) => {
        if (it.device !== label) return;
        // On the element it was written on, the same as on the page: this
        // frame holds the whole page, repeated components and all, and the
        // coordinates alone cannot tell one copy of a card from another once
        // anything above them has moved.
        const { node, sure } = nodeFor(it, doc);
        const r = node && sure ? node.getBoundingClientRect() : null;
        const m = el("button", "marker" + (it.sent ? " sent" : "") + (r ? "" : " approx"), String(i + 1));
        m.title = r ? it.title : `${it.title} — approximate: this element is not on ${label} any more`;
        m.style.left = (r ? r.left + r.width * it.rel_x : it.abs_x - sx) + "px";
        m.style.top = (r ? r.top + r.height * it.rel_y : it.abs_y - sy) + "px";
        m.onclick = (e) => {
          e.stopPropagation();
          const box = m.getBoundingClientRect();
          openDetail(it, { at: { x: box.right, y: box.top } });
        };
        marks.appendChild(m);
      });
    }
  }

  function renderFrames() {
    $$(".frame", ui.layer).forEach((n) => n.remove());
    framesAt = frameShapes();
    if (!review) return; // Browse is for using the page, embeds included
    if (wall) return; // the page, embeds and all, is behind the wall
    for (const f of document.querySelectorAll("iframe")) {
      frameWatch?.observe(f); // observing the same element twice is a no-op
      if (!f.dataset.bmqWatched) { f.dataset.bmqWatched = "1"; f.addEventListener("load", () => renderFrames()); }
      const r = f.getBoundingClientRect();
      if (r.width < 24 || r.height < 24) continue;
      const src = safeUrl(f.src);
      const cover = el("div", "frame", `<span class="lab">Embedded page${src ? ` · <a href="${esc(src)}" target="_blank" rel="noopener noreferrer">open in its own tab ↗</a>` : ""}</span>`);
      cover.style.left = r.left + scrollX + "px";
      cover.style.top = r.top + scrollY + "px";
      cover.style.width = r.width + "px";
      cover.style.height = r.height + "px";
      cover.title = "BMQ cannot see inside an embedded page. Click to note the frame itself.";
      cover.onclick = (e) => {
        if (e.target.closest("a")) return; // the link is the link
        e.stopPropagation();
        const box = f.getBoundingClientRect();
        openComposer({
          element: describe(f), selector: selectorFor(f), tag: "iframe", anchorText: textOf(f),
          embedded: f.src || "",
          node: f,
          rectNow: () => {
            const b = f.getBoundingClientRect();
            return { rect: { x: b.left, y: b.top, w: b.width, h: b.height } };
          },
          rel_x: (e.clientX - box.left) / (box.width || 1), rel_y: (e.clientY - box.top) / (box.height || 1),
          abs_x: e.clientX + scrollX, abs_y: e.clientY + scrollY, client: { x: e.clientX, y: e.clientY },
          abs_w: box.width, abs_h: box.height,
          rect: { x: box.left, y: box.top, w: box.width, h: box.height },
          page_url: location.href, page_title: document.title,
          meta: { browser: navigator.userAgent.match(/(Chrome|Edg|Firefox|Safari)\/[\d.]+/)?.[0] || "browser", viewport: viewportLabel() },
        });
      };
      ui.layer.appendChild(cover);
    }
  }

  // Which notes already had a marker on screen, so a repaint does not make
  // every marker land again.
  const drawn = new Set();

  // How close two markers have to be before one of them is unreadable. A
  // marker is 30px across, so anything inside that is on top of it.
  const CLOSE = 30;

  /** Why a marker is where it is, for its tooltip. */
  const markTitle = (it, exact, how) => (exact ? it.title
    : how === "text" ? `${it.title} — found by its wording, not by the selector it was written with`
      : `${it.title} — approximate: this element is not on the screen any more`);

  function renderMarkers() {
    if (!root) return;
    // While the wall is up, a note's marker belongs on the device it was
    // written on, not on the page underneath it.
    if (wall || marksOff) { $$(".marker:not(.active)", ui.layer).forEach((m) => m.remove()); return; }
    $$(".marker:not(.active)", ui.layer).forEach((m) => m.remove());

    // Notes written on the same button land on the same pixels, and the
    // numbers stack until only the last one can be read or pressed. They are
    // gathered into one marker instead, which says how many are under it.
    const spots = [];
    items.forEach((it, i) => {
      if (!onThisRoute(it)) return;
      // A note written on a device belongs to that device, and is drawn on it
      // when the wall is up. Nothing of the wall's is drawn out here.
      if (it.device) return;
      const { x, y, exact, how } = locate(it);
      const near = spots.find((sp) => Math.abs(sp.x - x) < CLOSE && Math.abs(sp.y - y) < CLOSE);
      if (near) near.notes.push({ it, i, exact, how });
      else spots.push({ x, y, notes: [{ it, i, exact, how }] });
    });

    for (const sp of spots) {
      const [first] = sp.notes;
      const many = sp.notes.length > 1;
      const key = many ? `many:${sp.notes.map((n) => n.it.id).join(",")}` : first.it.id;
      const m = el("button", "marker"
        + (many ? " many" : first.it.sent ? " sent" : "")
        + (many || first.exact ? "" : " approx")
        + (drawn.has(key) ? "" : " new"), many ? String(sp.notes.length) : String(first.i + 1));
      drawn.add(key);
      m.title = many
        ? `${sp.notes.length} notes here: ${sp.notes.map((n) => `#${n.i + 1} ${n.it.title}`).join(" · ")}`
        : markTitle(first.it, first.exact, first.how);
      m.style.left = sp.x + "px"; m.style.top = sp.y + "px";
      m.onclick = (e) => {
        e.stopPropagation();
        if (!many) return openDetail(first.it);
        openPileHere(sp);
      };
      ui.layer.appendChild(m);
    }
  }

  /** The notes under one gathered marker, to pick from. */
  function openPileHere(sp) {
    closeCard();
    const c = el("div", "card pile", `<button class="x" data-act="close" aria-label="Close">✕</button>
      <h4>${sp.notes.length} notes here</h4>
      <div class="pile-list">${sp.notes.map(({ it, i }) => `<button type="button" class="pile-row" data-id="${esc(it.id)}">
        <span class="num">${i + 1}</span><span class="t">${esc(it.title)}</span></button>`).join("")}</div>`);
    place(c, sp.x, sp.y);
    $('[data-act="close"]', c).onclick = () => closeCard();
    $$(".pile-row", c).forEach((b) => b.onclick = () => {
      const it = items.find((n) => n.id === b.dataset.id);
      if (it) openDetail(it);
    });
  }

  /**
   * What the panel can be narrowed to. Sent and Not sent only exist once
   * there is somewhere to send to.
   */
  function filters() {
    const out = [{ id: "all", name: "All", count: null }];
    if (linked) out.push(
      { id: "unsent", name: "Not sent", count: items.filter((it) => !it.sent).length },
      { id: "sent", name: "Sent", count: items.filter((it) => it.sent).length },
    );
    for (const p of PRIORITIES) out.push({ id: p.id, name: p.name, count: items.filter((it) => it.priority === p.id).length });
    return out;
  }

  const matches = (it) => filter === "all"
    || (filter === "sent" ? !!it.sent : filter === "unsent" ? !it.sent : it.priority === filter);

  // Searched by everything the panel shows about a note, so what is on screen
  // is what can be typed. The screen it was written on is in there too: it is
  // on the row, and it is how a reviewer thinks about where a thing was.
  const searchable = (it) => [it.title, it.desc, it.element, it.author_name, routeOf(it.page_url),
    priorityName(it.priority), it.version, ...(it.labels || [])].join(" ").toLowerCase();

  // Every word has to be somewhere in it, in any order: two words narrow the
  // list rather than being looked for as a phrase.
  const asked = () => query.trim().toLowerCase().split(/\s+/).filter(Boolean);

  /** What the list can be put in. "As written" is the order notes are numbered in. */
  const ORDERS = [
    { id: "written", name: "As written" },
    { id: "priority", name: "By priority" },
    { id: "screen", name: "By screen" },
    { id: "version", name: "By version" },
  ];
  // Only worth offering once the notes have seen more than one build.
  const orders = () => ORDERS.filter((o) => o.id !== "version" || versionsHere().length > 1);
  const PRIORITY_RANK = { must: 0, should: 1, nice: 2 };

  /**
   * The builds this prototype's notes were written against. The version is
   * typed once per site and overwritten when it changes, so the history is not
   * stored anywhere — it is what the notes remember, which is the only record
   * that cannot drift from them.
   */
  const versionsHere = () => [...new Set(items.map((it) => it.version || ""))];

  /**
   * What the chosen order sorted by, for this row. A list in an order nobody
   * can see the shape of is only a list in a surprising order, so every order
   * but "as written" says its groups out loud above them.
   */
  const groupOf = ({ it }) => order === "priority" ? (priorityName(it.priority) || "No priority")
    : order === "screen" ? routeOf(it.page_url)
      : order === "version" ? (it.version || "No version")
        : "";

  /**
   * The rows in the chosen order. Sorting is stable, so notes that rank the
   * same stay in the order they were written — which is the order their
   * numbers are in, and the only order that reads as an accident of nothing.
   */
  function ordered(rows) {
    if (order === "written") return rows;
    if (order === "screen" || order === "version") {
      // Screens in the order they were first written on, not alphabetically:
      // a prototype is walked through, and that walk is the useful order.
      // Builds likewise — a build is a point in time, and "v10" does not sort
      // after "v9".
      const key = order === "screen" ? ({ it }) => routeOf(it.page_url) : ({ it }) => it.version || "";
      const seen = new Map();
      for (const row of rows) if (!seen.has(key(row))) seen.set(key(row), seen.size);
      return [...rows].sort((a, b) => seen.get(key(a)) - seen.get(key(b)));
    }
    // A note with no priority is not a "nice to have"; it is unsorted, and it
    // goes last rather than being read as the lowest of the three.
    const rank = ({ it }) => (it.priority in PRIORITY_RANK ? PRIORITY_RANK[it.priority] : 3);
    return [...rows].sort((a, b) => rank(a) - rank(b));
  }

  function togglePick(id) {
    if (picked.has(id)) picked.delete(id); else picked.add(id);
    renderPanel();
  }

  async function bulkRemove() {
    const ids = new Set(picked);
    if (!ids.size) return;
    picked.clear();
    await removeWithUndo((n) => ids.has(n.id), `${ids.size} note${ids.size === 1 ? "" : "s"} removed.`);
  }

  /** Adds one label to every ticked note. A note that already has it is left alone. */
  async function bulkLabel(label) {
    const ids = new Set(picked);
    if (!label || !ids.size) return;
    await commit((list) => list.map((n) => (ids.has(n.id) && !n.labels.includes(label) ? { ...n, labels: [...n.labels, label] } : n)));
    render();
    toast(`${ids.size} note${ids.size === 1 ? "" : "s"} labelled “${label}”.`);
  }

  /** A note's label tile: its first label's picture, or a + to pick one. */
  function labelTile(it, n) {
    const first = (it.labels || [])[0];
    const icon = labelIcon(first);
    const inside = !first ? `<i class="glyph" style="--glyph:url(${iconUrl("add-01")})"></i>`
      : icon ? `<img src="${esc(iconUrl(icon))}" alt="">`
        : `<span class="ltr" aria-hidden="true">${esc(first.trim().slice(0, 1).toUpperCase())}</span>`;
    const said = !first ? `Label note ${n}`
      : it.labels.length === 1 ? `Note ${n} is labelled ${it.labels[0]} — change it`
        : `Note ${n} is labelled ${it.labels.join(", ")} — change them`;
    return `<button type="button" class="tile" data-label="${esc(it.id)}" aria-expanded="false" aria-label="${esc(said)}" title="${esc(said)}">${inside}</button>`;
  }

  /**
   * The dates on a row are the design's, which is what a reviewer reads a list
   * by: the note's number, the device it was written on, and the day. What has
   * no room there goes under the title, and only when there is any of it.
   */
  const DATE_FMT = new Intl.DateTimeFormat("en-GB", { day: "2-digit", month: "short", year: "numeric" });
  const rowDate = (at) => (at ? DATE_FMT.format(new Date(at)).replace(/^(\d+) (\w+) /, "$1 $2, ") : "");

  /** Whatever the panel has open over itself. Only ever one. */
  function closePanelMenu() {
    if (!root) return false;
    const m = $(".pmenu");
    if (!m) return false;
    const by = m.dataset.by && $(`[data-menu-by="${m.dataset.by}"]`, ui.panel);
    m.remove();
    by?.setAttribute("aria-expanded", "false");
    by?.focus({ preventScroll: true });
    return true;
  }

  /**
   * A menu against the thing that opened it. Fixed rather than inside the
   * list, because the list scrolls and would clip it; kept on screen at both
   * edges, because a row near the bottom is where this is pressed most.
   */
  function panelMenu(anchor, key, html) {
    const already = $(".pmenu");
    const same = already?.dataset.by === key;
    closePanelMenu();
    if (same) return null;
    const m = el("div", "pmenu", html);
    m.dataset.by = key;
    anchor.dataset.menuBy = key;
    anchor.setAttribute("aria-expanded", "true");
    root.appendChild(m);
    // offsetWidth/offsetHeight, not the bounding rect: the menu arrives under
    // an animation that scales it, and a rect measured mid-arrival is smaller
    // than the menu about to stand there — which is how one that should have
    // flipped above its row was put off the bottom of the window instead.
    const r = anchor.getBoundingClientRect(), w = m.offsetWidth, h = m.offsetHeight;
    const below = r.bottom + 6;
    let top = below + h > innerHeight - 8 ? r.top - h - 6 : below;
    // Taller than the window it has to fit in: sit it against the top.
    top = Math.min(Math.max(8, top), Math.max(8, innerHeight - h - 8));
    m.style.left = `${Math.round(Math.min(Math.max(8, r.left), innerWidth - w - 8))}px`;
    m.style.top = `${Math.round(top)}px`;
    m.addEventListener("keydown", (e) => { e.stopPropagation(); if (e.key === "Escape") closePanelMenu(); });
    return m;
  }

  /** The label on a note, chosen from its own tile. */
  function openLabelMenu(anchor, id) {
    const it = items.find((n) => n.id === id);
    if (!it) return;
    const m = panelMenu(anchor, `l:${id}`, labels().map((l) => {
      const icon = labelIcon(l);
      return `<button type="button" class="opt" data-l="${esc(l)}" role="checkbox" aria-checked="${(it.labels || []).includes(l)}">
        <span class="box" aria-hidden="true">✓</span>${icon ? `<img src="${esc(iconUrl(icon))}" alt="">` : ""}<span>${esc(l)}</span></button>`;
    }).join(""));
    if (!m) return;
    $$("[data-l]", m).forEach((b) => b.onclick = async () => {
      const l = b.dataset.l, now = items.find((n) => n.id === id);
      if (!now) return closePanelMenu();
      const next = now.labels.includes(l) ? now.labels.filter((x) => x !== l) : [...now.labels, l];
      await commit(editing(id, (n) => ({ ...n, labels: next })));
      closePanelMenu();
      render();
    });
  }

  /** What the sift button opens: what the list is narrowed to, and its order. */
  function openSiftMenu(anchor) {
    const m = panelMenu(anchor, "sift", `<div class="pmenu-t">Show</div>${filters().map((f) => `<button type="button" class="opt" data-f="${f.id}" role="checkbox" aria-checked="${filter === f.id}">
        <span class="box" aria-hidden="true">✓</span><span>${esc(f.name)}</span>${f.count === null ? "" : `<span class="n">${f.count}</span>`}</button>`).join("")}
      <div class="pmenu-t">Order</div>${orders().map((o) => `<button type="button" class="opt" data-o="${o.id}" role="checkbox" aria-checked="${order === o.id}">
        <span class="box" aria-hidden="true">✓</span><span>${esc(o.name)}</span></button>`).join("")}`);
    if (!m) return;
    $$("[data-f]", m).forEach((b) => b.onclick = () => { filter = b.dataset.f; closePanelMenu(); renderPanel(); });
    $$("[data-o]", m).forEach((b) => b.onclick = () => { order = b.dataset.o; closePanelMenu(); renderPanel(); });
  }

  /** One row of the list. `n` is the note's number on the page, not its place here. */
  function panelRow(it, n) {
    const on = picked.has(it.id);
    const dot = `<span class="dot" aria-hidden="true"></span>`;
    const state = [
      statusPill(it),
      it.priority ? `<span class="pill ${it.priority}">${esc(priorityName(it.priority))}</span>` : "",
      onThisRoute(it) ? "" : `<span class="pill where">${esc(routeOf(it.page_url))}</span>`,
      it.version && it.version !== version ? `<span class="pill where">${esc(it.version)}</span>` : "",
    ].filter(Boolean).join("");
    return `<div class="item ${it.sent ? "sent" : ""}${on ? " picked" : ""}" data-id="${esc(it.id)}">
      ${labelTile(it, n)}
      <div class="body">
        <button type="button" class="open">
          <div class="m"><span class="num">${String(n).padStart(2, "0")}</span>${dot}<span>${esc(it.device || "Desktop")}</span>${dot}<span class="when">${esc(rowDate(it.created))}</span></div>
          <div class="t">${esc(it.title)}</div>
          ${state ? `<div class="st">${state}</div>` : ""}
          ${it.lastError ? `<div class="why${it.sent ? " soft" : ""}">${esc(it.lastError.message)}</div>` : ""}
        </button>
        <button type="button" class="pick" role="checkbox" aria-checked="${on}" data-pick="${esc(it.id)}" aria-label="Select note ${n}" title="Select">✓</button>
      </div></div>`;
  }

  /** The rows, with a heading above each run of them the order has grouped. */
  function panelList(shown) {
    const sizes = new Map();
    for (const row of shown) {
      const g = groupOf(row);
      if (g) sizes.set(g, (sizes.get(g) || 0) + 1);
    }
    let head = null;
    return shown.map((row) => {
      const g = groupOf(row);
      let out = "";
      if (g && g !== head) { out = `<div class="grp">${esc(g)}<span>${sizes.get(g)}</span></div>`; head = g; }
      return out + panelRow(row.it, row.n);
    }).join("");
  }

  // A report of everything says so plainly; a report of what a filter and a
  // search have left says how many, so nobody presses it expecting the rest.
  const reportLabel = (n) => (n === items.length
    ? "Report with screenshots (PDF)"
    : `Report these ${n} (PDF)`);

  let entering = false;

  function renderPanel() {
    // The panel is rebuilt rather than patched, and a search, a tick and an
    // arrow key all repaint it — so whatever the reviewer was on has to be put
    // back, or the box loses the focus on the first letter and the keyboard
    // loses its place on the first tick.
    const was = root.activeElement;
    const inPanel = was && ui.panel?.contains(was);
    const caret = inPanel && was.id === "q" ? [was.selectionStart, was.selectionEnd] : null;
    const hadFocus = !inPanel ? null
      : was.id ? `#${was.id}`
        : was.dataset.pick ? `[data-pick="${was.dataset.pick}"]`
          : was.classList.contains("open") ? `.item[data-id="${was.closest(".item").dataset.id}"] .open`
            : null;
    // A repaint replaces every button in here, so a menu still standing would
    // be pointing at a node that is no longer on the page.
    $(".pmenu")?.remove();
    ui.panel?.remove();
    const pending = items.filter((i) => !i.sent);
    // An order that has stopped being offered — "by version", once every note
    // is from one build again — must not leave the list in an order the menu
    // cannot show.
    if (!orders().some((o) => o.id === order)) order = "written";
    // A note removed here or in another tab takes its tick with it.
    for (const id of picked) if (!items.some((n) => n.id === id)) picked.delete(id);
    // Numbered by the whole list, so a note keeps its number under a filter,
    // a search and any order.
    const words = asked();
    const shown = ordered(items.map((it, i) => ({ it, n: i + 1 }))
      .filter(({ it }) => matches(it))
      .filter(({ it }) => !words.length || words.every((w) => searchable(it).includes(w))));
    const sifted = filter !== "all" || order !== "written";
    const p = el("div", "panel", `<div class="ph"><h3>Notes</h3>
        <button class="x" data-act="history" aria-label="Everything reviewed here" title="Everything reviewed here"><i class="glyph" style="--glyph:url(${iconUrl("history")})"></i></button>
        <button class="x" data-act="marks" aria-pressed="${marksOff}" aria-label="${marksOff ? "Show the markers on the page" : "Hide the markers on the page"}" title="${marksOff ? "Show the markers" : "Hide the markers"}"><i class="glyph" style="--glyph:url(${iconUrl("eye-closed")})"></i></button>
        <button class="x" data-act="settings" aria-label="Settings" title="Settings"><i class="glyph" style="--glyph:url(${iconUrl("setting")})"></i></button>
        <button class="x" data-act="close" aria-label="Close"><i class="glyph" style="--glyph:url(${iconUrl("x")})"></i></button></div>
      ${items.length ? `<div class="find">
        <input type="search" id="q" value="${esc(query)}" placeholder="Search" aria-label="Search notes" autocomplete="off" spellcheck="false">
        <button type="button" class="sift${sifted ? " on" : ""}" data-act="sift" aria-expanded="false" aria-label="Narrow and order the list" title="Narrow and order the list"><i class="glyph" style="--glyph:url(${iconUrl("filter-vertical")})"></i></button>
      </div>` : ""}
      <div class="pcard">
        ${picked.size ? `<div class="bulk">
          <span class="n">${picked.size} selected</span>
          <select id="bulkLabel" aria-label="Add a label to the selected notes"><option value="">Add Label</option>${labels().map((l) => `<option value="${esc(l)}">${esc(l)}</option>`).join("")}</select>
          <button class="lnk" type="button" data-act="bulk-none">Clear</button>
          <button class="lnk del" type="button" data-act="bulk-del">Remove</button>
        </div>` : ""}
        <div class="list">${items.length ? (shown.length ? panelList(shown)
          : `<div class="empty"><b>Nothing here</b>${words.length
            ? `No note says “${esc(query.trim())}”${filter === "all" ? "" : " under that filter"}.`
            : "Nothing matches that filter. Pick another one, or All."}</div>`)
          : `<div class="empty"><b>No notes yet</b>Hover the page, click anything, write what should change.</div>`}</div>
        <div class="foot">
          ${linked ? `<button class="btn-p" data-act="send" ${pending.length && !sending ? "" : "disabled"}>${sendLabel(pending.length)}</button>
              <button class="btn-s" data-act="report" ${shown.length ? "" : "disabled"}>${esc(reportLabel(shown.length))}</button>`
            : `<button class="btn-p" data-act="report" ${shown.length ? "" : "disabled"}>${esc(reportLabel(shown.length))}</button>`}
          <p class="${hint?.error ? "err" : "hint"}" id="hint" role="status" aria-live="polite">${hint ? hint.html : linked
            ? `${esc(sentence((dest.words.item || "note") + "s"))} with screenshots, under “Prototype review: ${esc(SITE)}” in your chosen ${esc(dest.words.container || "project")}.`
            : `Notes stay in this browser until you make a report.`}</p>
          ${!writingWorks() ? "" : `<button class="lnk" data-act="summary" ${items.length ? "" : "disabled"}>Summarize for changelog</button>`}
          <div class="row2">
            ${items.some((it) => it.sent) ? `<button class="lnk" data-act="clear-sent">Clear sent</button>` : ""}
            <button class="lnk" data-act="clear" ${items.length ? "" : "disabled"}>Clear list</button>
          </div>
        </div>
      </div>`);
    if (entering) p.classList.add("enter");
    ui.panel = p; root.appendChild(p);
    // The list is walked with the arrows and ticked with space — but only from
    // the list itself: in the search box those are letters.
    p.addEventListener("keydown", (e) => {
      e.stopPropagation();
      if (e.target === $("#q", p) || e.target.tagName === "SELECT") return;
      const opens = $$(".item .open", p);
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        if (!opens.length) return;
        e.preventDefault();
        const row = e.target.closest?.(".item");
        const here = row ? opens.findIndex((o) => o.closest(".item") === row) : -1;
        // From anywhere else in the panel, down means the top of the list.
        const to = here < 0 ? 0 : e.key === "ArrowDown" ? Math.min(opens.length - 1, here + 1) : Math.max(0, here - 1);
        opens[to].focus({ preventScroll: true });
        return;
      }
      if (e.key === "Escape" && closePanelMenu()) { e.preventDefault(); return; }
      if (e.key === "/") { e.preventDefault(); $("#q", p)?.focus({ preventScroll: true }); return; }
      const row = e.target.closest?.(".item");
      if (!row) return;
      const it = items.find((n) => n.id === row.dataset.id);
      if (!it) return;
      // preventDefault, or space would press whichever button has the focus
      // as well as ticking the row.
      if (e.key === " ") { e.preventDefault(); togglePick(it.id); }
    });
    p.addEventListener("click", (e) => {
      if (!e.target.closest(".pmenu, [data-act='sift'], [data-label]")) closePanelMenu();
    }, true);
    $('[data-act="close"]', p).onclick = () => togglePanel(false);
    $('[data-act="history"]', p).onclick = () => openHistory();
    $('[data-act="marks"]', p).onclick = () => {
      marksOff = !marksOff;
      // Every marker has to be drawn again when they come back, so none of
      // them is treated as one that was already on screen and lands quietly.
      if (!marksOff) drawn.clear();
      render();
      toast(marksOff ? "Markers hidden. The notes are still here." : "Markers back.");
    };
    const box = $("#q", p);
    if (hadFocus) {
      const back = $(hadFocus, p);
      back?.focus({ preventScroll: true });
      if (back && caret) { try { back.setSelectionRange(caret[0], caret[1]); } catch { /* an input can refuse a range */ } }
    }
    box?.addEventListener("input", (e) => { query = e.target.value; renderPanel(); });
    $('[data-act="sift"]', p)?.addEventListener("click", (e) => openSiftMenu(e.currentTarget));
    $$("[data-label]", p).forEach((b) => b.onclick = (e) => { e.stopPropagation(); openLabelMenu(e.currentTarget, b.dataset.label); });
    $$("[data-pick]", p).forEach((b) => b.onclick = (e) => { e.stopPropagation(); togglePick(b.dataset.pick); });
    $('[data-act="bulk-none"]', p)?.addEventListener("click", () => { picked.clear(); renderPanel(); });
    $('[data-act="bulk-del"]', p)?.addEventListener("click", () => bulkRemove());
    $("#bulkLabel", p)?.addEventListener("change", (e) => bulkLabel(e.target.value));
    $$(".item .open", p).forEach((open) => open.onclick = () => {
      const it = items.find((n) => n.id === open.closest(".item").dataset.id);
      // A note on another page means leaving this one. Never with unsaved
      // work in a composer, and never without saying that is what happened.
      if (!onThisRoute(it)) {
        if (card?.dirty?.()) return nudge(card);
        toast(`Opening ${routeOf(it.page_url)}…`);
        location.href = it.page_url;
        return;
      }
      const { y } = locate(it);
      scrollTo({ top: y - innerHeight / 2, behavior: "smooth" });
      setTimeout(() => openDetail(it), 250);
    });
    // No native confirm: the same undo the single Remove offers, in BMQ's own
    // voice rather than the browser's.
    $('[data-act="clear"]', p).onclick = async () => {
      const n = items.length;
      await removeWithUndo(() => true, `${n} note${n === 1 ? "" : "s"} removed.`);
    };
    $('[data-act="clear-sent"]', p)?.addEventListener("click", async () => {
      const n = items.filter((it) => it.sent).length;
      await removeWithUndo((it) => !!it.sent, `${n} sent note${n === 1 ? "" : "s"} removed.`);
    });
    $('[data-act="settings"]', p).onclick = () => openSettings();
    $('[data-act="summary"]', p)?.addEventListener("click", summarize);
    const report = $('[data-act="report"]', p);
    if (report) report.onclick = () => makeReport(shown);
    const sendBtn = $('[data-act="send"]', p);
    if (sendBtn) sendBtn.onclick = () => confirmSend(p);
    // The status line is rendered with the panel, so anything inside it —
    // "Undo" — has to be wired again here.
    paintHint();
  }

  /**
   * The report. When the reviewer has asked for it, the same press also sends
   * whatever is still pending, and the panel says both things happened.
   */
  async function makeReport(rows) {
    const auto = prefs.destinations.autoSend && linked;
    const pending = items.filter((i) => !i.sent).length;
    await send({ type: "report", html: reportHtml(rows) });
    if (!auto || !pending) return;
    await sendBatch();
    if (!hint?.error) say(`Report opened, and ${pending} note${pending === 1 ? "" : "s"} sent to ${dest.name}.`);
  }

  /** One paragraph from every note, on the clipboard. */
  async function summarize(e) {
    if (!items.length) return;
    const button = e.target;
    button.disabled = true;
    say("Writing the summary…");
    const text = items.map((it, i) => `${i + 1}. ${it.title}${it.desc ? ` — ${it.desc}` : ""}`).join("\n");
    const r = await send({ type: "ai-rewrite", kind: "changelog", text });
    button.disabled = false;
    if (!r?.ok) return say(r.error, true);
    try {
      await navigator.clipboard.writeText(r.text);
      say("Summary copied to your clipboard.");
    } catch {
      sayHtml(`<span>Summary ready:</span> ${esc(r.text)}`);
    }
  }

  function say(text, isError) { hint = { html: esc(text), error: !!isError }; paintHint(); }
  function sayHtml(html, error = false) { hint = { html, error }; paintHint(); }
  function paintHint() {
    const h = ui.panel && $("#hint", ui.panel);
    if (!h || !hint) return;
    h.className = hint.error ? "err" : "hint";
    h.innerHTML = hint.html;
    const back = $('[data-act="undo"]', h);
    if (back) back.onclick = undoRemove;
    // Retrying is the same send, and it asks the same question first.
    const again = $('[data-act="retry"]', h);
    if (again) again.onclick = () => confirmSend(ui.panel);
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
      await commit(editing(it.id, (n) => ({ ...n, sent: it.sent, lastError: it.lastError })));
    } else if (u.status === "failed") {
      it.lastError = { message: u.error, at: Date.now(), code: u.code || null };
      await commit(editing(it.id, (n) => ({ ...n, lastError: it.lastError })));
    }
    if (u.text) hint = { html: esc(u.text), error: false };
    render();
  }

  /**
   * Send is the one thing here that leaves the browser, and it cannot be taken
   * back. So it says what it is about to do first — how many, into what, and
   * where that is — rather than only naming the count on the button.
   */
  function confirmSend(p) {
    const pending = items.filter((i) => !i.sent);
    if (!pending.length || sending) return;
    const retry = pending.filter((i) => i.lastError).length;
    askFirst($(".foot", p), {
      question: `${retry === pending.length ? `Try ${pending.length} again` : `Send ${pending.length} note${pending.length === 1 ? "" : "s"}`}`
        + ` to “Prototype review: ${SITE}”${destContainer ? ` in ${destContainer}` : ""} on ${dest.name}?`,
      yes: retry === pending.length ? "Try again" : "Send",
      no: "Not yet",
      before: $("#hint", p),
      onYes: (row) => { row.remove(); sendBatch(); },
    });
  }

  async function sendBatch() {
    if (sending) return;
    const pending = items.filter((i) => !i.sent);
    if (!pending.length) return;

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
    const stuck = items.filter((i) => !i.sent && i.lastError);
    const failed = stuck.length;
    // A dead sign-in fails the same way however many times it is tried, so
    // offering "try again" for one is offering to waste the reviewer's
    // afternoon. When that is the whole reason nothing landed, the summary
    // says what actually has to happen instead.
    if (failed && stuck.every((i) => i.lastError.code === "auth")) {
      say(`${r.sent} sent, ${failed} still waiting. ${stuck[0].lastError.message}`, true);
    } else if (failed) {
      sayHtml(`${r.sent} sent, ${failed} still waiting. <button type="button" class="link" data-act="retry">Try ${failed === 1 ? "it" : `all ${failed}`} again</button>`, true);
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
    // The recording hit its ceiling: write down what it got rather than
    // leaving a mic pulsing at a microphone nobody is speaking into.
    else if (msg.type === "voice-capped") { card?.voiceCapped?.(); reply({ ok: true }); }
    return true;
  });

  /** One note, as the report renders it. `n` is the reviewer's own number. */
  function reportNote(it, n) {
    return `<section class="note"><h2><span>${n}</span>${esc(it.title)}</h2>
      <div>${it.priority ? `<span class="pill ${it.priority}">${esc(priorityName(it.priority))}</span>` : ""}${it.labels.map((l) => `<span class="pill">${esc(l)}</span>`).join("")}</div>
      <div class="meta">On ${esc(it.element)}${it.device ? ` · ${esc(it.device)}` : ""}${it.version ? ` · written against ${esc(it.version)}` : ""} · ${esc(it.page_url)}${prefs.reports.reporter ? ` · ${esc(it.author_name)}` : ""} · ${esc(it.meta?.browser)} · ${esc(it.meta?.viewport)}</div>
      ${it.desc ? `<p>${esc(it.desc)}</p>` : ""}
      ${prefs.reports.screenshots && safeShot(it.ref) ? `<figure class="ref"><img src="${esc(safeShot(it.ref))}" alt=""><figcaption>Pasted with this note</figcaption></figure>` : ""}
      ${prefs.reports.screenshots && safeShot(it.screenshot) ? (safeShot(it.after)
        ? `<div class="shots"><figure><img src="${esc(safeShot(it.screenshot))}" alt=""><figcaption>Before</figcaption></figure><figure><img src="${esc(safeShot(it.after))}" alt=""><figcaption>After</figcaption></figure></div>`
        : `<img src="${esc(safeShot(it.screenshot))}" alt="">`) : ""}</section>`;
  }

  /**
   * Notes grouped by priority, what is wanted most first. A note without one
   * comes last under its own heading rather than being dropped.
   */
  function reportGroups(list, tag = "h2") {
    const groups = [...PRIORITIES.map((p) => ({ id: p.id, name: p.name })), { id: null, name: "No priority" }];
    return groups
      .map((g) => ({ g, rows: list.filter(({ it }) => (it.priority || null) === g.id) }))
      .filter(({ rows }) => rows.length)
      .map(({ g, rows }) => `<${tag} class="grp">${esc(g.name)}<span>${rows.length}</span></${tag}>${rows.map(({ it, n }) => reportNote(it, n)).join("")}`)
      .join("");
  }

  /**
   * A review that wandered across pages reads as one section per page, in the
   * order the pages were first written about. A review of a single page has
   * no headings for it, because there is nothing to tell apart.
   */
  function reportBody(rows) {
    const paths = [...new Set(rows.map(({ it }) => routeOf(it.page_url)))];
    if (paths.length < 2) return reportGroups(rows);
    return paths
      .map((path) => {
        const here = rows.filter(({ it }) => routeOf(it.page_url) === path);
        return `<h2 class="path">${esc(path)}<span>${here.length} note${here.length === 1 ? "" : "s"}</span></h2>${reportGroups(here, "h3")}`;
      })
      .join("");
  }

  /** What the list has been narrowed to, said in the report's own words. */
  function narrowing() {
    const bits = [];
    if (filter !== "all") bits.push(filters().find((f) => f.id === filter)?.name || filter);
    if (asked().length) bits.push(`“${query.trim()}”`);
    return bits.join(" · ");
  }

  /**
   * `rows` is what the panel is showing — a filter and a search are how a
   * reviewer says which notes they mean, and a report that quietly includes
   * the other four is a report they have to explain.
   */
  function reportHtml(rows) {
    return `<!doctype html><html><head><meta charset="utf-8"><title>Prototype review: ${esc(SITE)}</title>
<style>@page{size:${prefs.reports.pageSize === "Letter" ? "Letter" : "A4"};margin:14mm}@font-face{font-family:"BMQ Plus Jakarta Sans";src:url("fonts/plus-jakarta-sans-latin.woff2") format("woff2");font-weight:400 700;font-display:swap;unicode-range:U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD}@font-face{font-family:"BMQ Plus Jakarta Sans";src:url("fonts/plus-jakarta-sans-latin-ext.woff2") format("woff2");font-weight:400 700;font-display:swap;unicode-range:U+0100-02BA,U+02BD-02C5,U+02C7-02CC,U+02CE-02D7,U+02DD-02FF,U+0304,U+0308,U+0329,U+1D00-1DBF,U+1E00-1E9F,U+1EF2-1EFF,U+2020,U+20A0-20AB,U+20AD-20C0,U+2113,U+2C60-2C7F,U+A720-A7FF}:root{--bmq-font:"BMQ Plus Jakarta Sans","Plus Jakarta Sans",Inter,system-ui,sans-serif}body{margin:0;background:#e8ebe6;color:#0e0f0c;font:16px/24px var(--bmq-font)}main{max-width:820px;margin:0 auto;padding:40px 24px}h1{font-size:34px;line-height:40px;font-weight:900;letter-spacing:-.03em;margin:0 0 4px}.sub{color:#454745;margin:0 0 24px}.sub a{color:#0e0f0c}.bar{display:flex;gap:8px;margin:0 0 24px}.bar button{background:#9fe870;color:#0e0f0c;border:0;border-radius:24px;padding:10px 20px;font:600 15px/22px var(--bmq-font);cursor:pointer}.note{background:#fff;border-radius:24px;padding:24px;margin-bottom:16px;page-break-inside:avoid;break-inside:avoid}.note h2{font-size:18px;line-height:24px;margin:0 0 6px;display:flex;gap:10px;align-items:baseline}.note h2 span{display:inline-grid;place-items:center;width:28px;height:28px;border-radius:50%;background:#0e0f0c;color:#9fe870;font-size:13px;flex:none}.pill{display:inline-block;font:600 12px/16px var(--bmq-font);padding:3px 10px;border-radius:999px;background:#e8ebe6;color:#454745;margin-right:4px}.meta{font-size:13px;line-height:18px;color:#868685;margin:6px 0 10px;word-break:break-all}p{margin:0 0 10px;white-space:pre-wrap}img{max-width:100%;border-radius:12px;border:1px solid #e8ebe6;display:block}.shots{display:grid;grid-template-columns:1fr 1fr;gap:12px}.shots figure{margin:0}.shots figcaption{font-size:12px;line-height:16px;color:#868685;margin-top:6px}.ref{margin:0 0 12px}.ref figcaption{font-size:12px;line-height:16px;color:#868685;margin-top:6px}.path{font-size:20px;line-height:26px;font-weight:800;letter-spacing:-.01em;margin:36px 0 4px;display:flex;align-items:baseline;gap:10px;border-top:1px solid #d9ddd7;padding-top:20px}.path:first-of-type{border-top:0;padding-top:0;margin-top:24px}.path span{font-size:12px;font-weight:600;color:#454745}.grp{font-size:13px;line-height:18px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:#454745;margin:28px 0 10px;display:flex;align-items:center;gap:8px}.grp span{font-size:12px;letter-spacing:0;font-weight:600;background:#fff;border-radius:999px;padding:2px 8px}.pill.must{background:#fbe3e4;color:#a72027}.pill.nice{background:#e2f6d5;color:#054d28}@media print{body{background:#fff}.bar{display:none}.note{border:1px solid #e8ebe6}.grp span{border:1px solid #e8ebe6}}</style></head><body><main>
<h1>Prototype review: ${esc(SITE)}</h1><p class="sub"><a href="${esc(location.origin)}">${esc(location.origin)}</a>${version ? ` · Version ${esc(version)}` : ""} · ${rows.length === items.length ? `${items.length} notes` : `${rows.length} of ${items.length} notes${narrowing() ? ` — ${esc(narrowing())}` : ""}`} · ${stamp()}${prefs.reports.reporter ? ` · exported by ${esc(me?.name || "")}` : ""}</p>
<div class="bar"><button id="printBtn">Save as PDF</button><button id="saveBtn">Save as HTML</button></div>
${reportBody(rows)}
</main></body></html>`;
  }

  // `sticky` is for a mode rather than an event: something the reviewer is in
  // the middle of, which has to keep saying so until it is over. The caller
  // owns what it gets back and is the one that takes it away.
  function toast(m, { sticky = false } = {}) {
    const t = el("div", "toast" + (panelOpen ? " shifted" : ""), `<i></i>${esc(m)}`);
    root.appendChild(t);
    if (sticky) return t;
    setTimeout(() => {
      t.classList.add("out");
      setTimeout(() => t.remove(), 200);
    }, 2600);
  }

  chrome.storage.local.get("activeOrigins").then(({ activeOrigins = [] }) => { if (activeOrigins.includes(location.origin)) mount(); });
})();
