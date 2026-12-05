// Annot content script. Sleeps until this origin is switched on from the popup.
(() => {
  if (window.__annot) return;
  window.__annot = true;

  // Reloading the extension gives the next injection a fresh isolated world,
  // so the guard above does not see the previous run — but that run's overlay
  // is still in the page, and its capturing click handler is still eating the
  // page's clicks. The DOM is shared across worlds, so a claim event on it is
  // how a new instance tells any older one to stand down.
  /** Whether the Connection tab is offered. See `settingsTabs`. */
  let destinationsOn = false;

  const CLAIM = "annot:claim";
  const HOSTS = "#annot-host";
  let claiming = false;
  // The page shares this document, so it can dispatch this event too — and
  // standing Annot down used to be one line of page script. The token is in
  // extension storage, which the page cannot read, so it cannot invent one.
  // It can still listen for the event and keep the token off it, which this
  // does not pretend to stop: a page that wants Annot gone can simply remove
  // `#annot-host`, which is in its own DOM. What the token is for is the
  // casual line of script, not a prototype that is actively hostile.
  let claimToken = null;
  const stand = (e) => {
    if (claiming || !claimToken || e.detail !== claimToken) return;
    unmount();
  };
  document.addEventListener(CLAIM, stand);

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
      const { annotClaim } = await chrome.storage.local.get("annotClaim");
      claimToken = annotClaim || `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
      if (!annotClaim) await chrome.storage.local.set({ annotClaim: claimToken });
    } catch {
      // Storage is gone (the extension was reloaded): sweeping still works.
      claimToken = null;
    }
    claiming = true;
    if (claimToken) document.dispatchEvent(new CustomEvent(CLAIM, { detail: claimToken }));
    claiming = false;
    // And sweep up after any instance that died without unmounting.
    document.querySelectorAll(HOSTS).forEach((n) => n.remove());
  }

  /**
   * Every word a reviewer reads comes through here, out of
   * `_locales/<lang>/messages.json`. The key is the only thing in the source;
   * the English is in `en/messages.json` beside every other language, so a
   * translation is a file rather than a second copy of this one.
   *
   * `$1`, `$2` … in a message are filled from the arguments, so a sentence
   * that has a number and a destination's name in it stays one sentence and
   * a translator can put them where that language wants them — which is the
   * whole reason the number is not concatenated on at the call site.
   *
   * A key with no message returns the key. A missing string that shows as
   * `sendToAsana` is a bug anyone can see and report; one that shows as
   * nothing is a bug that ships.
   */
  const t = (key, ...subs) => {
    try {
      return chrome.i18n.getMessage(key, subs.length ? subs.map(String) : undefined) || key;
    } catch {
      // The extension was reloaded out from under this overlay: no runtime to
      // ask, and a key on screen beats a blank.
      return key;
    }
  };

  const DEFAULT_LABELS = ["Bug", "Design", "Copy", "Question", "Idea"];
  // Everything an annotation can carry beyond its title and description, in
  // the order it is read in. The title and the description are not on the list
  // because a note without them is not a note.
  const FIELDS = [
    { id: "screenshot", name: t("fieldScreenshot"), what: t("fieldScreenshotWhat") },
    { id: "element", name: t("fieldElement"), what: t("fieldElementWhat") },
    { id: "page", name: t("fieldPage"), what: t("fieldPageWhat") },
    { id: "device", name: t("fieldDevice"), what: t("fieldDeviceWhat") },
    { id: "priority", name: t("fieldPriority"), what: t("fieldPriorityWhat") },
    { id: "labels", name: t("fieldLabels"), what: t("fieldLabelsWhat") },
    { id: "author", name: t("fieldAuthor"), what: t("fieldAuthorWhat") },
    { id: "browser", name: t("fieldBrowser"), what: t("fieldBrowserWhat") },
  ];
  const DEFAULT_FIELDS = Object.fromEntries(FIELDS.map((f) => [f.id, true]));
  // How badly it is wanted. A note without one is not nagged about: older
  // notes have none, and neither does one written in a hurry.
  // The ids are what a note stores, and they never change. The words are the
  // reviewer's: a team that says "Blocker" and "Someday" is not going to start
  // saying Must and Nice because a settings screen does.
  const PRIORITY_IDS = ["must", "should", "nice"];
  const PRIORITY_WORDS = { must: t("priorityMust"), should: t("priorityShould"), nice: t("priorityNice") };
  // The one place a priority has a colour: the flag on its choice. The report
  // already tints "must" red and "nice" green, and the three read as a scale
  // only when they are shown together.
  // Renaming these was offered for one build and taken out again: three words
  // nobody outside this browser sees, on a scale that means the same thing
  // whatever it is called. `prefs.priorities` is left in storage and ignored,
  // like `prefs.speech`.
  const priorityName = (id) => PRIORITY_WORDS[id] || "";
  /**
   * The class a priority wears, out of the fixed three and nothing else.
   *
   * A label's pill has taken its class from a fixed list since the beginning,
   * for the reason written in the conventions: a class name is markup, and
   * markup never comes from data. A priority was going straight into the
   * attribute on the strength of it being Annot's own word — which it is,
   * until a note written by a build that is not this one, or a storage row
   * somebody edited, says otherwise. The report is an extension page, so the
   * one that got through would be running with the extension's privileges.
   */
  const priorityClass = (id) => (PRIORITY_IDS.includes(id) ? id : "");
  const priorities = () => PRIORITY_IDS.map((id) => ({ id, name: priorityName(id) }));
  const labels = () => (prefs.reports.labels?.length ? prefs.reports.labels : DEFAULT_LABELS);
  /** Which lines an annotation carries. A build that stored none carries all. */
  const fields = () => ({ ...DEFAULT_FIELDS, ...(prefs.fields || {}) });
  const SITE = location.hostname;
  // Which build of Annot this is, for the one line that says so. Read once and
  // guarded: an overlay left behind by a reload has no runtime to ask.
  /**
   * Where a reviewer says what is broken or missing. It was empty until there
   * was a form to send them to — the line was there either way, because the
   * offer is what is being made, and a link to nowhere is worse than a
   * sentence. There is a form now.
   */
  const FEEDBACK_URL = "https://share.deftform.com/Qh67F5";
  const VERSION = (() => {
    try {
      return chrome.runtime.getManifest().version;
    } catch {
      return "";
    }
  })();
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
      return { ok: false, error: gone ? t("errReloaded") : err.message };
    }
  };
  const esc = (s) =>
    String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  /**
   * A link Annot is willing to offer. Escaping keeps a URL inside its attribute;
   * it does nothing about what the URL then does, and some of these addresses
   * are written by the page under review (an iframe's src).
   */
  const safeUrl = (url) => {
    try {
      return /^https?:$/.test(new URL(url, location.href).protocol) ? url : "";
    } catch {
      return "";
    }
  };
  /** A picture Annot made: a JPEG or PNG data URL, and nothing else. */
  const safeShot = (url) => (/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(String(url || "")) ? url : "");
  const when = (ts) => {
    const m = (Date.now() - ts) / 6e4;
    return m < 1
      ? t("timeJustNow")
      : m < 60
        ? t("timeMinutes", Math.round(m))
        : m < 1440
          ? t("timeHours", Math.round(m / 60))
          : new Date(ts).toLocaleDateString();
  };

  // A prototype's screen is its whole address, not just its path: hash routers
  // (#/pricing) and query routers (?tab=pricing) are how most of them work,
  // and both used to look like the same page as everything else.
  const routeOf = (url) => {
    try {
      const u = new URL(url, location.href);
      // A trailing slash is not a different screen. Every router settles its
      // own address a tick after it loads — a slash added, a slash dropped —
      // and a note written a moment either side of that remembered the other
      // spelling. Then its row went to the right page and nothing opened,
      // because the screen it had asked for was not, by the letter, the screen
      // it had arrived at. "/" is the root and stays itself.
      const path = (u.pathname || "/").replace(/(.)\/+$/, "$1");
      return path + u.search + u.hash;
    } catch {
      return String(url || "/");
    }
  };
  const here = () => routeOf(location.href);
  const onThisRoute = (it) => routeOf(it.page_url) === here();
  /**
   * Which screen a note is on, in words. The route is the identity — two notes
   * are on the same screen when their routes match — but a home page's route is
   * "/", and a pill carrying one character is a control-sized object saying
   * nothing. So the pill takes the page's own title when the route has no word
   * in it, and the route itself the rest of the time, because "/pricing" is
   * shorter and more exact than whatever the page calls itself.
   */
  const screenName = (it) => {
    const route = routeOf(it.page_url);
    if (/[a-z0-9]/i.test(route)) return route;
    return (it.page_title || "").trim() || route;
  };
  // A label is the reviewer's own words: it is text, never markup, and never a
  // class name of its own — "Copy edit" would be two classes, and a label
  // called "sent" or "failed" would take a state's styling.
  // The five Annot ships with have a picture of their own, exported from the
  // panel's Figma. They are the one coloured thing in the overlay: a label is
  // picked out at a glance or it is only a word, and five words down the side
  // of a list read as five of the same thing. A label the reviewer added in
  // Settings has no picture, so its tile carries its first letter instead.
  const LABEL_ICONS = {
    bug: "bug-01",
    design: "ai-paintbrush",
    copy: "edit-01",
    question: "cursor-info-02",
    idea: "flame",
  };
  /**
   * The size of a screen, written the way the device labels write it. What is
   * stored is "1280x720" and stays that way — a note's `meta` is data, and the
   * multiplication sign is a reading of it.
   */
  const screenSize = (v) => String(v || "").replace(/(\d)\s*x\s*(\d)/, "$1×$2");

  const labelIcon = (l) =>
    LABEL_ICONS[
      String(l || "")
        .trim()
        .toLowerCase()
    ] || "";

  /** Whether writing help can actually do anything here. */
  const writingWorks = () => prefs.writing.mode === "key";
  /**
   * Whether the mic can record. One key buys everything: the provider that
   * tidies a note is the one that listens to it. Not every provider takes
   * audio — Claude does not — so the answer comes from the provider list
   * rather than from the switch alone.
   */
  /**
   * Whether one of the three things a key buys is on.
   *
   * The switch being on is not the same as having a key, and having a key is
   * not the same as wanting all three of them: a reviewer who types their
   * notes wants Tidy and no mic. Anything left over from a build that had no
   * `use` counts as on, because that is what it was.
   */
  const keyRefused = () => prefs.writing.checked?.ok === false;
  const uses = (what) =>
    writingWorks() && !!prefs.writing.hasKey && !keyRefused() && prefs.writing.use?.[what] !== false;
  const micRecords = () => uses("mic") && !!providers.find((p) => p.id === prefs.writing.provider)?.hears;
  const providerName = () => providers.find((p) => p.id === prefs.writing.provider)?.name || t("aiYourProvider");

  let root = null,
    ui = {},
    me = null,
    notes = [],
    review = true,
    card = null,
    ghost = null,
    panelOpen = false,
    light = null;
  // The id of a note waiting to be pointed at something again, and the toast
  // that says so. A note whose element has moved is the reviewer's to fix:
  // they can see where the thing went, and Annot cannot.
  let repoint = null,
    repointSaid = null;
  // Markers off, while the page underneath them is being looked at. Browse
  // does this too, but Browse also gives the page its clicks back — this is
  // for reading the page with review still on. Per mount, so a reload always
  // brings them back: markers nobody can find are worse than markers in the
  // way.
  let marksOff = false;
  // What the panel is showing: "all", or one priority.
  let filter = "all",
    query = "",
    order = "written";
  // Notes the reviewer has ticked in the panel, by id. A selection is what
  // they are doing this minute, so it is not stored and does not survive the
  // overlay — but it does survive a repaint, which is why it is ids and not
  // note objects.
  const picked = new Set();
  // Where notes go. Filled from background.js so the copy names the reviewer's
  // actual destination instead of hard-coding one.
  const NO_DEST = { name: t("destYourTool"), words: { container: t("destWordProject"), item: t("destWordNote") } };
  let dest = { ...NO_DEST };
  // Per-note send state that only matters while a batch is in flight.
  // Anything worth keeping (sent, lastError) lives on the note itself.
  let sending = false;
  let hint = null; // { html, error } — survives panel re-renders while sending
  // A tool is connected and a place was chosen. Without it, Annot makes reports
  // and never mentions sending.
  let linked = false;
  let connected = false;
  let destContainer = "";
  // Every destination there is. Settings lists them rather than sending the
  // reviewer through a picker to find out what they are.
  let catalog = [];
  // Preferences from background.js. The API key is never among them.
  let prefs = {
    writing: { mode: "off", provider: "anthropic", hasKey: false, use: { tidy: true, summary: true, mic: true } },
    viewport: { devices: null },
    reports: { labels: [], pageSize: "A4", screenshots: true, reporter: true, crop: "context" },
    destinations: { autoSend: false },
  };
  let providers = [];
  const liveStatus = new Map();

  // The stylesheet is styles.js, loaded before this file.
  const css = AnnotStyles;

  /** The reviewer's picture if they uploaded one, otherwise the generated one. */
  const avatarFor = (name, uploaded) =>
    safeShot(uploaded)
      ? `<img src="${esc(safeShot(uploaded))}" alt="${esc(name || t("settingsReviewer"))}" width="100" height="100">`
      : AnnotAvatar.avatarSvg(name);
  const myAvatar = () => avatarFor(me?.name || "", me?.avatar);

  const el = (tag, cls, html) => {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (html != null) n.innerHTML = html;
    return n;
  };
  const inHost = (n) => root && root.host.contains(n);
  /** Was this pointer event inside that element's box? */
  const within = (n, e) => {
    const r = n.getBoundingClientRect();
    return e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom;
  };
  const $ = (s, r = root) => r.querySelector(s);
  const $$ = (s, r = root) => [...r.querySelectorAll(s)];

  // ---------- storage ----------
  //
  // The pictures live beside the list, not in it.
  //
  // `notes:<origin>` is one storage value, and `commit()` re-reads and
  // rewrites the whole of it for every change there is — a label ticked, a
  // priority picked, a note marked sent. With the screenshots inside it that
  // is forty megabytes read and forty written to change one word, a hundred
  // times over during a send; measured at a hundred annotations on a machine
  // four times slower than this one, ticking a label took two thirds of a
  // second. Without them the list is a hundred kilobytes and the same tick is
  // instant, because what actually changed is what actually gets written.
  //
  // So each note's pictures go in `shot:<id>`, written only when one of them
  // changes and removed with the note. The note objects the rest of the
  // overlay holds are unchanged — they carry their pictures the way they
  // always did — because this is a split at the storage boundary and nowhere
  // else. `pics` is what this tab has read, and what lets a write re-attach
  // them without going back to disk.
  const PICS = ["screenshot", "after", "ref"];
  const shotKey = (id) => `shot:${id}`;
  const pics = new Map();

  /** A note's pictures, or nothing when it has none. */
  const picsOf = (n) => {
    const out = {};
    let any = false;
    for (const k of PICS)
      if (n[k] != null) {
        out[k] = n[k];
        any = true;
      }
    return any ? out : null;
  };
  /** The list as it is stored: everything but the pictures. */
  const stripped = (list) =>
    list.map((n) => {
      const out = { ...n };
      for (const k of PICS) delete out[k];
      return out;
    });
  /** The list as the overlay holds it: the pictures put back on. */
  const dressed = (list) => list.map((n) => ({ ...(pics.get(n.id) || {}), ...n }));

  async function load() {
    try {
      const o = await chrome.storage.local.get(KEY);
      const list = Array.isArray(o[KEY]) ? o[KEY] : [];
      // A note written before this split carries its own pictures. Take them
      // out once, into their own key, and store the list without them.
      const inline = list.filter((n) => picsOf(n));
      const got = list.length ? await chrome.storage.local.get(list.map((n) => shotKey(n.id))) : {};
      pics.clear();
      for (const n of list) {
        const pic = picsOf(n) || got[shotKey(n.id)];
        if (pic) pics.set(n.id, pic);
      }
      notes = dressed(stripped(list));
      if (inline.length) {
        const writes = {};
        for (const n of inline) writes[shotKey(n.id)] = picsOf(n);
        await chrome.storage.local.set({ ...writes, [KEY]: stripped(list) });
        ours = canon(stripped(list));
      }
    } catch (err) {
      // An overlay with an empty list is still an overlay: the alternative was
      // a toolbar press that did nothing and said nothing, because the failure
      // rejected the whole mount.
      notes = [];
      warn(t("sayNotesUnread", err.message));
    }
  }
  /** Says something went wrong, wherever the reviewer is looking. */
  function warn(text) {
    if (panelOpen && ui.panel) say(text, true);
    else toast(text);
  }

  // What this tab last wrote, so its own change coming back through
  // storage.onChanged is not mistaken for another tab's. Chrome hands the
  // stored copy back with its keys in sorted order, so the comparison has to
  // be one that does not care about key order.
  const canon = (value) =>
    JSON.stringify(value, (k, v) =>
      v && typeof v === "object" && !Array.isArray(v)
        ? Object.fromEntries(
            Object.keys(v)
              .sort()
              .map((key) => [key, v[key]]),
          )
        : v,
    );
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
    const done = writing
      .then(async () => {
        // The stored list has no pictures in it, so this read is kilobytes
        // rather than tens of megabytes. `mutate` is handed the list dressed
        // in what this tab already holds, so a change that carries a new
        // picture can say so and one that does not leaves the old one alone.
        const { [KEY]: stored } = await chrome.storage.local.get(KEY);
        const was = Array.isArray(stored) ? stored : [];
        // A note this tab has never seen — written by another tab since the
        // last read — has its pictures fetched rather than dropped.
        const unseen = was.filter((n) => !pics.has(n.id)).map((n) => shotKey(n.id));
        if (unseen.length) {
          const got = await chrome.storage.local.get(unseen);
          for (const [key, pic] of Object.entries(got)) pics.set(key.slice("shot:".length), pic);
        }
        const next = dressed(mutate(dressed(was)));
        // Only a picture that actually changed is written, and a note that is
        // gone takes its own away with it.
        const writes = {};
        for (const n of next) {
          const pic = picsOf(n);
          if (!pic) continue;
          // Compared value by value, not by stringifying: a picture is a data
          // URL of half a megabyte, and `canon` over a hundred of them is
          // fifty megabytes of JSON to answer a question that is almost
          // always "nothing changed". An unchanged one is the same string
          // this tab already holds, so `!==` settles it without reading it.
          const was = pics.get(n.id);
          if (!was || PICS.some((k) => pic[k] !== was[k])) {
            writes[shotKey(n.id)] = pic;
            pics.set(n.id, pic);
          }
        }
        const here = new Set(next.map((n) => n.id));
        const gone = [...pics.keys()].filter((id) => !here.has(id));
        const bare = stripped(next);
        notes = next;
        ours = canon(bare);
        await chrome.storage.local.set({ ...writes, [KEY]: bare });
        if (gone.length) {
          gone.forEach((id) => pics.delete(id));
          await chrome.storage.local.remove(gone.map(shotKey));
        }
        return true;
      })
      .catch((err) => {
        warn(t("sayNoteUnsaved", err.message));
        return false;
      });
    writing = done.then(
      () => {},
      () => {},
    );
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
    const bare = Array.isArray(changes[KEY].newValue) ? changes[KEY].newValue : [];
    const json = canon(bare);
    if (json === ours) return; // our own write, coming back
    ours = json;
    takeTheirs(bare);
  });

  /**
   * What another tab wrote, taken as it stands.
   *
   * It wrote the pictures before it wrote the list, so anything new is
   * already on disk: what this tab has not read is read now and the rest
   * comes out of what it holds, and the list is only swapped once — a repaint
   * with the pictures missing and a second one with them there is a list that
   * blinks for no reason anyone can see.
   */
  async function takeTheirs(bare) {
    const unseen = bare.filter((n) => !pics.has(n.id)).map((n) => shotKey(n.id));
    if (unseen.length) {
      const got = await chrome.storage.local.get(unseen).catch(() => ({}));
      for (const [key, pic] of Object.entries(got)) pics.set(key.slice("shot:".length), pic);
    }
    const here = new Set(bare.map((n) => n.id));
    for (const id of [...pics.keys()]) if (!here.has(id)) pics.delete(id);
    notes = dressed(bare);
    const open = card?.note;
    if (open) {
      const fresh = notes.find((n) => n.id === open.id);
      // A card open on a note another tab removed has nothing left to show;
      // one whose note changed is reopened on the new version. An edit in
      // progress is left alone — it is unsaved work like any other.
      if (!card.leave) {
        if (!fresh) closeCard();
        else if (canon(fresh) !== canon(open)) {
          closeCard();
          openDetail(fresh);
        }
      }
    }
    render();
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
    mounting = build().finally(() => {
      mounting = null;
    });
    return mounting;
  }

  async function build() {
    // Three round trips that do not depend on each other: the settings message,
    // the two debug flags, and the claim token. One after another they cost the
    // sum of three, and the settings one is the one that has to wake a sleeping
    // service worker — which on a cold press is most of the wait before
    // anything is on screen. Started together they cost the longest instead.
    // The claim is still finished before the host is put in the page, because
    // it sweeps `#annot-host` nodes and would carry off the one about to be
    // made.
    //
    // `load()` is not one of them. It is the one that reports what it could not
    // do, and it reports it into the overlay — started before the overlay
    // exists, a storage that refuses to be read said so into nothing.
    const settings = send({ type: "settings" });
    const flags = chrome.storage.local.get(["annotDebug", "annotDestinations"]);
    await claim();
    takeSettings(await settings, { first: true });
    // `all: initial` is what keeps the page's styling out of the overlay — but
    // the two properties it is specified *not* to reset are direction and
    // unicode-bidi, so on a page with dir="rtl" the whole overlay flipped: the
    // bar's icons swapped ends, the panel's rows read right to left, and the
    // ✕ landed where the history icon should be. They are set by hand.
    // Annot's own text is English wherever the page's is not; if the overlay is
    // ever translated, it follows the reviewer's locale, never the page's.
    const host = el("div");
    host.id = "annot-host";
    host.style.cssText =
      "all:initial;direction:ltr;unicode-bidi:isolate;position:absolute;top:0;left:0;width:0;height:0;";
    document.documentElement.appendChild(host);
    // Closed in production so the page cannot reach into the overlay. The
    // annotDebug flag opens it, which is how the Playwright suite drives the UI.
    loadFont();
    const { annotDebug, annotDestinations } = await flags;
    destinationsOn = !!annotDestinations;
    root = host.attachShadow({ mode: annotDebug ? "open" : "closed" });
    root.appendChild(Object.assign(el("style"), { textContent: css }));
    ui.layer = el("div", "layer");
    ui.hover = el("div", "hover", `<span class="tag"></span>`);
    ui.hover.hidden = true;
    ui.bar = buildBar();
    root.append(ui.layer, ui.hover, ui.bar);
    root.addEventListener(
      "click",
      (e) => {
        if (!e.annotRelayed) clickLanded = clickSeq;
      },
      true,
    );
    zoomWatch?.observe(document.documentElement, { attributes: true, attributeFilter: ["style", "class"] });
    document.addEventListener("mousemove", onMove, true);
    document.addEventListener("click", onClick, true);
    document.addEventListener("keydown", onKey, true);
    window.addEventListener("resize", onResize);
    // Capture, because a scroll event does not bubble: this is how a pane
    // scrolling inside the page is heard at all.
    document.addEventListener("scroll", onScroll, { capture: true, passive: true });
    watchRoutes();
    await load();
    // The first review on any site starts by asking who is reviewing. Once a
    // name exists this never appears again.
    if (!me) return askWhoIsReviewing();
    applyLook();
    render();
    // The mode carries the list, and review is on when the overlay arrives:
    // the list is part of what was switched on, not something to ask for
    // again. Without this the first press left Annotate lit and no panel,
    // and turning it off and on again was what brought it.
    if (review) togglePanel(true);
    // Text metrics settle once the face is in, and the plates resize with them.
    document.fonts?.ready?.then(placeBar).catch(() => {});
    startTour();
    openWhatWasWaitedOn();
    // Anything else calling itself #annot-host is from an instance that did not
    // get to clean up. Ours is the one we just made.
    document.querySelectorAll(HOSTS).forEach((n) => {
      if (n !== root?.host) n.remove();
    });
  }

  const iconUrl = (name) => chrome.runtime.getURL(`icons/ui/${name}.svg`);
  // A destination's own mark, so the list is read by its logos rather than by
  // four words in the same weight. The id comes from CATALOG and never from
  // anything a page wrote, so it never names a file of its own choosing.
  const DEST_MARKS = ["asana", "gdocs", "notion", "clickup"];
  // A destination with no mark of its own gets the plain one, never somebody
  // else's logo.
  const destMark = (kind) =>
    chrome.runtime.getURL(DEST_MARKS.includes(kind) ? `icons/dest/${kind}.svg` : "icons/ui/network.svg");

  // The panel narrows on a small window, so its width is asked for rather than
  // written down twice. 380 is what the CSS starts from, and what to assume
  // before there is a panel to measure.
  // Three steps, because a slider over a number nobody can picture is a way
  // of asking the reviewer to guess. The middle of each is what the overlay
  // was before any of this was a choice.
  const LOOKS = {
    markers: { small: 24, medium: 30, large: 38 },
    panel: { medium: 380, narrow: 320, wide: 460 },
    text: { small: 0.92, medium: 1, large: 1.14 },
  };

  /**
   * What the pointer looks like while a page is being annotated.
   *
   * The page's own cursors were what showed: a hand over every link and a bar
   * over every paragraph, which is the page saying "follow me" and "type
   * here" at a moment when neither is what a press does. Annot's cursor says
   * what the press does instead — it marks.
   *
   * A cursor cannot be set from inside a closed shadow root, so this is the
   * one rule Annot writes into the page's own document. It is one element,
   * carrying one rule, and `unpushPage` takes it away again.
   */
  /**
   * What the pointer is while a page is being annotated. Each is one of the
   * overlay's own icons, used twice over: as the picture on its choice, and
   * as the cursor itself. The file is the single source of both, because
   * these get swapped out and a shape copied into two places is a shape that
   * will disagree with itself.
   *
   * `at` is the hotspot — which pixel of the drawing is the point. A
   * crosshair points from its middle; a hand and an arrow point from a tip,
   * and a comment points from where it would be dropped.
   */
  const CURSORS = {
    crosshair: { name: t("cursorCrosshair"), icon: "plus", at: "14 14" },
    point: { name: t("cursorPoint"), icon: "hand-pointing-left-04", at: "20 7" },
    comment: { name: t("cursorComment"), icon: "comment-add-01", at: "3 4" },
    select: { name: t("cursorSelect"), icon: "cursor-magic-selection-02", at: "4 5" },
  };

  /**
   * An outline icon is invisible over half the pages there are, so the cursor
   * is the icon drawn twice: a fat white stroke underneath it, and the ink
   * one on top. Read out of the file rather than written down again here —
   * `--glyph` masks it for the choice, and this makes a cursor of it.
   */
  const cursorMade = new Map();
  async function cursorCss(id) {
    if (cursorMade.has(id)) return cursorMade.get(id);
    const want = CURSORS[id] || CURSORS.crosshair;
    let out = "crosshair";
    try {
      const text = await fetch(iconUrl(want.icon)).then((r) => r.text());
      const doc = new DOMParser().parseFromString(text, "image/svg+xml");
      const svg = doc.documentElement;
      if (svg.tagName !== "svg") throw new Error("not an svg");
      svg.setAttribute("width", "26");
      svg.setAttribute("height", "26");
      const drawn = [...svg.querySelectorAll("path, circle, rect, line, polyline, polygon")];
      for (const n of drawn) {
        const halo = n.cloneNode(true);
        halo.setAttribute("stroke", "#ffffff");
        halo.setAttribute("stroke-width", "4");
        halo.setAttribute("stroke-linecap", "round");
        halo.setAttribute("stroke-linejoin", "round");
        halo.setAttribute("fill", "none");
        svg.insertBefore(halo, svg.firstChild);
        n.setAttribute("stroke", "#292524");
      }
      out = `url("data:image/svg+xml,${encodeURIComponent(new XMLSerializer().serializeToString(svg))}") ${want.at}, crosshair`;
    } catch {
      // A file that will not load is a cursor Annot does not have; the
      // browser's crosshair is nearer to right than the page's own hand.
    }
    cursorMade.set(id, out);
    return out;
  }

  const CURSOR_ID = "annot-cursor";
  /** The one rule Annot writes into the page, and takes away again. */
  async function applyCursor() {
    const on = () => root && review && !wall;
    if (!on()) {
      document.getElementById(CURSOR_ID)?.remove();
      return;
    }
    const want = await cursorCss(prefs.look?.cursor || "crosshair");
    // Reading the file took a turn of the loop, and review may have gone off
    // in it — the page gets itself back rather than a rule nobody asked for.
    if (!on()) {
      document.getElementById(CURSOR_ID)?.remove();
      return;
    }
    let tag = document.getElementById(CURSOR_ID);
    if (!tag) {
      tag = document.createElement("style");
      tag.id = CURSOR_ID;
      (document.head || document.documentElement).appendChild(tag);
    }
    // `*` and !important, because a page that sets its own cursor on every
    // button would otherwise win on every button.
    tag.textContent = `html, html *:not(#annot-host):not(#annot-host *) { cursor: ${want} !important; }`;
  }
  const lookStep = (of, fallback) => LOOKS[of][prefs.look?.[of]] ?? LOOKS[of][fallback];
  /** The overlay's own size, as three custom properties on the host. */
  function applyLook() {
    applyCursor();
    if (!root) return;
    root.host.style.setProperty("--annot-mark", `${lookStep("markers", "medium")}px`);
    root.host.style.setProperty("--annot-wide", `${lookStep("panel", "medium")}px`);
    root.host.style.setProperty("--annot-text", String(lookStep("text", "medium")));
  }
  const PANEL_W = 380;
  /**
   * The page makes room for the panel instead of being covered by it: a margin
   * on the document, which is what the reviewer means by "it overlaps".
   *
   * It is an approximation and says so: normal flow reflows into the narrower
   * width, but anything the page positions against the viewport — a fixed
   * header, a cookie bar — still runs under the panel, because a content
   * script cannot narrow the viewport itself. The page's own scrollbar is at
   * the viewport's edge for the same reason.
   *
   * Reflowing moves every element the markers are drawn against, so the
   * markers are drawn again when it settles.
   */
  const PUSH_MIN = 400;
  function pushPage() {
    const html = document.documentElement;
    const w = panelWidth();
    // On a narrow window there is nothing left to push the page into: the
    // panel is 62vw there, and 120px of prototype is not a prototype. It goes
    // back to standing over the page, which is what it did before and is the
    // lesser of the two on a window that size.
    if (w && innerWidth - w < PUSH_MIN) {
      html.style.removeProperty("margin-right");
      return;
    }
    if (!w) {
      html.style.removeProperty("margin-right");
      return;
    }
    // The page moves in one step, not over 200ms. The panel slides in — that
    // is Annot's own furniture arriving — but the prototype under review is
    // not Annot's to animate, and a screenshot taken while it is still sliding
    // is a crop of where the element was a frame ago.
    html.style.marginRight = w + "px";
  }
  /** The page as it was found, whatever state the overlay was in. */
  function unpushPage() {
    document.documentElement.style.removeProperty("margin-right");
    document.getElementById(CURSOR_ID)?.remove();
  }
  const panelWidth = () =>
    panelOpen ? Math.round(ui.panel?.getBoundingClientRect().width || lookStep("panel", "medium") || PANEL_W) : 0;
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
    root.host.style.setProperty("--annot-panel", `${wide}px`);
    const free = innerWidth - wide;
    // A floor, because being on screen beats being complete — but a floor
    // under what the pill actually needs is not a floor, it is a clip: at 120
    // the switch itself was cut off at the pill's edge on a phone-width window
    // with the list open. 150 holds the way out of review, the switch and the
    // ✕, which is the least the bar can be and still be the bar.
    const ceiling = Math.max(150, free - EDGE * 2);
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
    { id: "s24", w: 360, h: 780, name: "Galaxy S24", note: t("devAlsoS24") },
    { id: "se", w: 375, h: 667, name: "iPhone SE", note: t("devAlsoSe") },
    { id: "s24u", w: 384, h: 832, name: "Galaxy S24 Ultra", note: t("devAlsoS24u") },
    { id: "ip15", w: 393, h: 852, name: "iPhone 15", note: t("devAlsoIp15") },
    { id: "ip16p", w: 402, h: 874, name: "iPhone 16 Pro", note: "" },
    { id: "a55", w: 412, h: 915, name: "Galaxy A55", note: t("devA55") },
    { id: "pixel9", w: 412, h: 923, name: "Pixel 9", note: t("devAlsoPixel9") },
    { id: "ip16pm", w: 440, h: 956, name: "iPhone 16 Pro Max", note: t("devIp16pm") },
    { id: "pixel9xl", w: 448, h: 992, name: "Pixel 9 Pro XL", note: "" },
    { id: "fold-shut", w: 344, h: 882, name: "Galaxy Z Fold, closed", note: t("devFoldShut") },
    { id: "fold-open", w: 673, h: 841, name: "Galaxy Z Fold, open", note: t("devFoldOpen") },
    { id: "ipadmini", w: 744, h: 1133, name: "iPad mini", note: "" },
    { id: "ipadair", w: 820, h: 1180, name: "iPad Air", note: t("devIpadAir") },
    { id: "ipadpro", w: 1024, h: 1366, name: 'iPad Pro 13"', note: t("devIpadPro") },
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
  const labelOf = (d) => {
    const { w, h } = dimOf(d);
    return `${d.name} ${w}×${h}`;
  };
  // One device on its own, at the size it really is. null is the whole wall.
  let alone = null;
  /**
   * One device in front of the rest, or `null` for all of them again. Set by
   * `openWall`, because it is the open wall's own — pressing a device note's
   * row in the panel is the same act as pressing that device's caption.
   */
  let showOnly = () => {};
  // Scrolling one frame scrolls the rest with it, which is the whole point of
  // putting them side by side.
  let together = false,
    syncedAt = 0,
    driver = null;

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
  // Every annotation on one screen. Like the wall: a layer of its own, under
  // the bar and the panel that opened it.
  let preview = null;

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
    $("#pickCount", wall).textContent =
      on.length === MOBILE_SIZES.length
        ? t("wallAllDevices", MOBILE_SIZES.length)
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
        figure.timer = setTimeout(() => {
          figure.classList.remove("going");
          figure.hidden = true;
        }, 180);
      }
    });
  }

  function togglePicks(anchor) {
    if (picks) return closePicks();
    clearBubble();
    const on = shownDevices();
    picks = el(
      "div",
      "picks",
      `<div class="picks-t"><span>${t("btnShow")}</span><button class="x" type="button" data-act="picks-close" aria-label="${t("close")}">✕</button></div>
      <div class="picks-list">${MOBILE_SIZES.map(
        (d) => `
      <button type="button" class="size" data-id="${d.id}" role="checkbox" aria-checked="${on.includes(d)}">
        <span class="box" aria-hidden="true">✓</span>
        <span class="nm">${esc(d.name)}</span><span class="px">${d.w} × ${d.h}</span>
        ${d.note ? `<span class="note">${esc(d.note)}</span>` : ""}
      </button>`,
      ).join("")}</div>
      <div class="picks-f"><button type="button" class="btn-t" data-act="pick-all">${t("btnAll")}</button><span class="fine">${t("wallRealViewport")}</span></div>`,
    );
    wall.appendChild(picks);
    anchor.setAttribute("aria-expanded", "true");
    const r = anchor.getBoundingClientRect();
    picks.style.top = r.bottom + 8 + "px";
    picks.style.left = Math.max(12, Math.min(innerWidth - picks.offsetWidth - 12, r.right - picks.offsetWidth)) + "px";

    // The dropdown stays put while devices are switched on and off: picking
    // more than one is the whole point of it.
    const box = picks; // the row's own handler must work even if the menu has gone
    // What this dropdown is working from, held here rather than read back out
    // of `prefs` on every press. `savePrefs` is a round trip to the worker and
    // `prefs` only changes when it answers, so a second press that landed
    // before the first one came back computed its list from the old one and
    // put the first device straight back on the wall. The wall answers the
    // press; the storage write catches up.
    let chosen = shownDevices().map((d) => d.id);
    const save = async (ids) => {
      chosen = ids;
      $$("[data-id]", box).forEach((b) => b.setAttribute("aria-checked", String(ids.includes(b.dataset.id))));
      // Picking devices is picking devices: with one singled out it would
      // otherwise look like the press did nothing.
      if (alone) {
        alone = null;
        $('[data-act="all"]', wall).hidden = true;
      }
      paintPicks(ids); // the wall answers the press, not the storage write
      await savePrefs({ viewport: { devices: ids } });
    };
    $$(".size[data-id]", picks).forEach(
      (b) =>
        (b.onclick = () => {
          const id = b.dataset.id;
          const next = chosen.includes(id) ? chosen.filter((x) => x !== id) : [...chosen, id];
          // Never all of them off: an empty wall says nothing.
          save(next.length ? next : chosen);
        }),
    );
    $('[data-act="pick-all"]', picks).onclick = () => save(MOBILE_SIZES.map((d) => d.id));
    $('[data-act="picks-close"]', picks).onclick = closePicks;
    picks.addEventListener("keydown", (e) => {
      e.stopPropagation();
      if (e.key === "Escape") closePicks();
    });
  }

  /**
   * Puts every other frame where this one is. The scrolls this causes arrive
   * as scroll events of their own, so the frames would bounce off each other
   * forever without a window in which one of them is ignored.
   *
   * What is ignored is the *echo*, not the frame doing the scrolling. It used
   * to be everything, for 120ms after each sync — and a wheel sends a scroll
   * every frame it moves, so every one of them landed inside the window its
   * predecessor had just opened: the wall synced once and then went dead for
   * as long as the reviewer kept scrolling, which is what "it does not work"
   * was. The frame that last drove goes on driving; the others wait.
   */
  function scrollTogether(view) {
    if (!together || !wall) return;
    if (view !== driver && Date.now() - syncedAt < 120) return;
    driver = view;
    syncedAt = Date.now();
    const top = view.scrollY;
    for (const f of $$("iframe", wall)) {
      let other = null;
      try {
        other = f.contentWindow;
      } catch {
        other = null;
      }
      if (!other || other === view) continue;
      // Frames are different heights, so the short ones stop at their bottom.
      try {
        other.scrollTo(0, top);
      } catch {
        /* a frame that went away */
      }
    }
  }

  function closeWall() {
    closePicks();
    // Orientation, singling one out and scrolling together are all things
    // about the wall that is open, not preferences that outlive it.
    landscape = false;
    alone = null;
    showOnly = () => {};
    together = false;
    driver = null;
    const had = !!wall;
    wall?.remove();
    wall = null;
    ui.hover?.classList.remove("fixed");
    if (ui.hover) ui.hover.hidden = true;
    document.documentElement.classList.remove("annot-walled");
    applyCursor(); // the page under the wall is being annotated again
    if (had) render(); // the page's own markers come back with the page
  }

  /**
   * `only` is a device id to open on, and it is set *before* the wall is built
   * rather than after. `onWall()` prefers it, so the other thirteen figures
   * are `hidden` from the start and their lazy iframes never begin — which is
   * the whole point: pressing one annotation's row opened fourteen copies of
   * the prototype, and on a real application that is not a slow wall, it is a
   * tab that gives up.
   */
  function openWall(only = null) {
    if (wall) return;
    alone = only;
    tourDid("sizes");
    // The wall is Annot's own furniture, and what is pointed at inside a frame
    // is a page of its own: the cursor goes back to being the page's.
    setTimeout(applyCursor, 0);
    const url = location.href;
    wall = el(
      "div",
      "wall",
      `
      <div class="wall-top">
        <div class="wall-title">
          <b>${t("wallEvery")}</b>
          <span class="fine">${esc(t("wallEveryWhat", routeOf(url)))}</span>
        </div>
        <div class="wall-acts">
          <button class="btn-t" type="button" data-act="picks" aria-expanded="false"><span id="pickCount"></span> ▾</button>
          <button class="btn-t ico-t" type="button" data-act="turn" aria-pressed="false" title="${t("wallLandscape")}" aria-label="${t("wallLandscape")}">${ART.turn(true)}</button>
          <button class="btn-t" type="button" data-act="together" aria-pressed="false" title="${t("wallTogether")}">${t("wallScrollTogether")}</button>
          <button class="btn-t" type="button" data-act="all" hidden>${t("wallShowAll")}</button>
          <label class="zoom"><span class="zoom-lab">${t("wallZoom")}</span>
            <select id="wallZoom" aria-label="${t("wallZoom")}">
              <option value="fit" selected>${t("wallFit")}</option>
              <option value="1">100%</option>
              <option value="0.75">75%</option>
              <option value="0.5">50%</option>
            </select>
          </label>
          <button class="btn-t" type="button" data-act="wall-reload">${t("wallReload")}</button>
          <button class="x" type="button" data-act="wall-close" aria-label="${t("close")}">✕</button>
        </div>
      </div>
      <div class="wall-scroll">${MOBILE_SIZES.map(
        (d) => `
        <figure class="dev" data-id="${d.id}" data-w="${d.w}" style="--w:${d.w};--h:${d.h}"${onWall().includes(d) ? "" : " hidden"}>
          <figcaption><b>${esc(d.name)}</b><span class="px">${d.w} × ${d.h}</span><button type="button" class="only" data-only="${d.id}" aria-label="${t("wallAloneOne", esc(d.name))}" title="${t("wallAlone")}">⤢</button></figcaption>
          <div class="box"><div class="screen">
            <iframe title="${esc(d.name)}" src="${esc(url)}" loading="lazy"></iframe>
            <p class="blocked" hidden>${t("wallNoFrame")}</p>
          </div></div>
        </figure>`,
      ).join("")}</div>`,
    );
    root.appendChild(wall);
    document.documentElement.classList.add("annot-walled");

    const zoomTo = (value) => {
      // Fit what is on the wall: singling out an iPad should not go on
      // leaving room for one that is not there. Both axes, because a wall that
      // fitted the height and let an iPad Pro run off the side was a control
      // saying "Fit" over a device you had to scroll to find. The devices wrap,
      // so the width to fit is the widest single device rather than all of
      // them laid end to end.
      const on = onWall().map(dimOf);
      const tallest = Math.max(...on.map((d) => d.h));
      const widest = Math.max(...on.map((d) => d.w));
      const room = innerHeight - 150;
      const across = wall.clientWidth - 44; // the strip's own padding
      const z = value === "fit" ? Math.min(1, room / tallest, across / widest) : Number(value);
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
      // The button is a phone drawn the way pressing it would leave every
      // device: lying down while they are standing, standing while they are
      // not. The word it used to carry is its tooltip.
      const b = e.currentTarget;
      b.setAttribute("aria-pressed", String(landscape));
      b.innerHTML = ART.turn(!landscape);
      b.title = b.ariaLabel = landscape ? t("wallPortrait") : t("wallLandscape");
      // A frame that changes size re-runs the page's own media queries, so
      // nothing has to be reloaded for the layout to answer.
      paintSizes();
    };

    $('[data-act="together"]', wall).onclick = (e) => {
      together = !together;
      e.currentTarget.setAttribute("aria-pressed", String(together));
    };

    // Preset by `openWall(only)`, so the way back to all of them has to be
    // offered from the first paint rather than only once one was singled out.
    $('[data-act="all"]', wall).hidden = !alone;

    showOnly = (id) => {
      alone = id;
      $('[data-act="all"]', wall).hidden = !alone;
      paintPicks();
      refit();
      renderFrameMarks();
    };
    $('[data-act="all"]', wall).onclick = () => showOnly(null);
    $$("[data-only]", wall).forEach(
      (b) =>
        (b.onclick = (e) => {
          e.stopPropagation();
          showOnly(alone === b.dataset.only ? null : b.dataset.only);
        }),
    );

    // A site that refuses to be framed leaves an empty box; say so in it.
    $$("iframe", wall).forEach((f) => {
      f.addEventListener("load", () => {
        let ok = false;
        try {
          ok = !!f.contentDocument?.body;
        } catch {
          ok = false;
        }
        if (!ok) {
          f.hidden = true;
          $(".blocked", f.parentElement).hidden = false;
          return;
        }
        const device = MOBILE_SIZES.find((d) => d.id === f.closest(".dev").dataset.id);
        wireFrame(f, device);
        renderFrameMarks();
        // The frame scrolls on its own, and the marks scroll with it — and so
        // does anything inside it that scrolls. This listens on the frame's
        // *document*, in the capture phase, for the same reason the page does:
        // a scroll event does not bubble, so a pane inside the phone reached
        // the frame's window no more than the page's pane reached ours. The
        // marks sat still on the device while the screen moved under them.
        //
        // Only the frame's own scroll is worth passing on to the other
        // devices, though. A pane that moved inside this one has not moved
        // `scrollY` at all, so syncing on it would scroll every other frame
        // to a position nothing is at.
        // A frame is walked through on its own, so its route changes without
        // the page's doing. The marks are of the screen it is showing, and
        // nothing repainted them when that screen changed — so the one note
        // on the screen you had just left stayed on the one you had arrived
        // at. The same three the page watches, less the 400ms poll: a frame
        // navigating with pushState reloads nothing and is the gap this
        // leaves, the same gap the page covers by polling itself.
        try {
          const view = f.contentDocument.defaultView;
          const again = () => renderFrameMarks();
          view.addEventListener("hashchange", again);
          view.addEventListener("popstate", again);
          view.navigation?.addEventListener?.("navigatesuccess", again);
        } catch {
          /* gone */
        }

        try {
          const doc = f.contentDocument;
          const view = doc.defaultView;
          let frame = 0;
          doc.addEventListener(
            "scroll",
            (e) => {
              const itself = e.target === doc || e.target === view;
              if (frame) return;
              frame = requestAnimationFrame(() => {
                frame = 0;
                renderFrameMarks();
                if (itself) scrollTogether(view);
              });
            },
            { capture: true, passive: true },
          );
        } catch {
          /* gone */
        }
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
    $('[data-act="wall-reload"]', wall).onclick = () =>
      $$("iframe", wall).forEach((f) => {
        f.src = url;
      });
    wall.addEventListener("keydown", (e) => {
      e.stopPropagation();
      if (e.key === "Escape") closeWall();
    });
    setTimeout(() => $('[data-act="wall-close"]', wall)?.focus({ preventScroll: true }), 0);
  }

  /**
   * The wall is for reviewing, not only for looking. The frames are the same
   * origin as the page, so Annot can listen inside them: hover highlights, a
   * click writes a note, and the note remembers which device it was taken on.
   *
   * Everything is worked out in screen coordinates — the frame's box plus the
   * element's box inside it, times the wall's zoom — because that is where the
   * highlight, the card and the screenshot crop all live.
   */
  function wireFrame(f, device) {
    let doc = null;
    try {
      doc = f.contentDocument;
    } catch {
      doc = null;
    }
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

    doc.addEventListener(
      "mousemove",
      (e) => {
        if (!review || !wall || card) {
          ui.hover.hidden = true;
          return;
        }
        const n = under(e);
        if (!n) {
          ui.hover.hidden = true;
          return;
        }
        const s = onScreen(n.getBoundingClientRect());
        ui.hover.hidden = false;
        ui.hover.classList.add("fixed");
        ui.hover.style.left = s.x - 2 + "px";
        ui.hover.style.top = s.y - 2 + "px";
        ui.hover.style.width = s.w + 4 + "px";
        ui.hover.style.height = s.h + 4 + "px";
        ui.hover.classList.toggle("low", s.y < 30);
        $(".tag", ui.hover).textContent = `${describe(n)} · ${device.name}`;
      },
      true,
    );

    doc.addEventListener(
      "click",
      (e) => {
        if (!review || !wall) return;
        e.preventDefault();
        e.stopPropagation();
        // The device dropdown closes on a click outside it, and a click that
        // landed inside a device is outside it. The top document already does
        // this; the frames did not, and since the wall started wrapping there
        // is very little of it left that is not a device. A click that closed
        // something is a click that has been spent — it does not also write a
        // note, the same rule `relayClick` keeps.
        if (picks) return closePicks();
        if (card?.dirty?.()) return nudge(card);
        const n = under(e);
        if (!n) return;
        // "Point at it" put the panel away and then waited for a click on the
        // page — and a note written on a device is pointed at something inside
        // that phone, where this handler wrote a *new* note instead. The page's
        // own click has always ended a repoint here; the frames never did.
        if (repoint) return void pointHere(n, e, n.getBoundingClientRect(), doc);
        if (!me) return askWhoIsReviewing();
        ui.hover.hidden = true;

        const rect = n.getBoundingClientRect();
        const s = onScreen(rect);
        const point = onScreen({ left: e.clientX, top: e.clientY, width: 0, height: 0 });
        let element = "Section",
          selector = "",
          tag = "",
          anchorText = "";
        try {
          element = describe(n);
          selector = selectorFor(n, doc);
          tag = n.tagName.toLowerCase();
          anchorText = textOf(n);
        } catch {
          /* keep the fallbacks */
        }

        openComposer({
          element,
          selector,
          tag,
          anchorText,
          embedded: null,
          node: n,
          rectNow: () => {
            const b = onScreen(n.getBoundingClientRect());
            return { rect: { x: b.x, y: b.y, w: b.w, h: b.h } };
          },
          // A frame scrolls on its own, so what is out of view scrolls inside
          // it — and the wall goes back to 1:1 so the picture is of the phone's
          // own rendering rather than of the shrunken one on the wall.
          ensureVisible: () => {
            const where = keepScroll(n);
            n.scrollIntoView({ block: "center", inline: "nearest", behavior: "instant" });
            const back = atFullSize(f);
            return () => {
              back();
              where();
            };
          },
          rel_x: (e.clientX - rect.left) / (rect.width || 1),
          rel_y: (e.clientY - rect.top) / (rect.height || 1),
          // Where it is in the page itself, so the marker finds it outside the wall too.
          abs_x: e.clientX + (doc.defaultView?.scrollX || 0),
          abs_y: e.clientY + (doc.defaultView?.scrollY || 0),
          abs_w: rect.width,
          abs_h: rect.height,
          client: { x: point.x, y: point.y },
          rect: { x: s.x, y: s.y, w: s.w, h: s.h },
          page_url: doc.location.href,
          page_title: doc.title,
          device: labelOf(device),
          meta: {
            browser: navigator.userAgent.match(/(Chrome|Edg|Firefox|Safari)\/[\d.]+/)?.[0] || "browser",
            viewport: t("metaDeviceFrame", `${dimOf(device).w}x${dimOf(device).h} ${device.name}`),
          },
          fixed: true,
        });
      },
      true,
    );
  }

  /**
   * Mobile is the wall now. Narrowing this page could only ever change its
   * width, and the frames do the real thing — so the button that used to
   * squeeze the document opens every screen instead, and desktop closes it.
   */
  function setViewport(next, only = null) {
    viewport = next;
    if (next === "mobile") openWall(only);
    else closeWall();
    paintBar();
  }

  // Plus Jakarta Sans, bundled — nothing is fetched from Google. A @font-face
  // rule inside a shadow root is ignored by Chrome, so the faces go on the
  // document's font set instead. Same variable file, one entry per subset, so
  // a page only downloads the ranges it actually renders.
  const SUBSETS = [
    {
      name: "latin",
      range:
        "U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD",
    },
    {
      name: "latin-ext",
      range:
        "U+0100-02BA, U+02BD-02C5, U+02C7-02CC, U+02CE-02D7, U+02DD-02FF, U+0304, U+0308, U+0329, U+1D00-1DBF, U+1E00-1E9F, U+1EF2-1EFF, U+2020, U+20A0-20AB, U+20AD-20C0, U+2113, U+2C60-2C7F, U+A720-A7FF",
    },
    {
      name: "vietnamese",
      range:
        "U+0102-0103, U+0110-0111, U+0128-0129, U+0168-0169, U+01A0-01A1, U+01AF-01B0, U+0300-0301, U+0303-0304, U+0308-0309, U+0323, U+0329, U+1EA0-1EF9, U+20AB",
    },
    { name: "cyrillic-ext", range: "U+0460-052F, U+1C80-1C8A, U+20B4, U+2DE0-2DFF, U+A640-A69F, U+FE2E-FE2F" },
  ];

  let fontsLoaded = false;
  function loadFont() {
    if (fontsLoaded || !self.FontFace || !document.fonts) return;
    fontsLoaded = true;
    for (const { name, range } of SUBSETS) {
      try {
        const face = new FontFace(
          "Annot Inter",
          `url(${chrome.runtime.getURL(`fonts/inter-${name}.woff2`)}) format("woff2")`,
          {
            weight: "400 700",
            display: "swap",
            unicodeRange: range,
          },
        );
        document.fonts.add(face);
        face.load().catch(() => {});
      } catch {
        /* a page with a hostile CSP for fonts; the fallback stack holds */
      }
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
    const bar = el(
      "div",
      "bar",
      `
      <span class="tail left" aria-hidden="true" style="--tail:url(${iconUrl("bar-tail")})"></span>
      <div class="pill">
        <div class="mode">
          <button class="lab off" data-act="browse" id="browseLabel">${t("barBrowseLabel")}</button>
          <button class="sw" data-act="mode" role="switch" aria-checked="true" aria-label="${t("barAnnotate")}"><span class="track"></span><span class="well"></span><span class="knob"><span class="ind"></span></span></button>
          <button class="lab on" data-act="feedback" id="feedbackLabel">${t("barAnnotate2")}</button>
        </div>
        <div class="tools">
          <button class="ico" data-act="desktop" title="${t("barDesktop")}" aria-label="${t("barDesktop")}" aria-pressed="true">${icon("modern-tv")}</button>
          <button class="ico" data-act="mobile" title="${t("barMobile")}" aria-label="${t("barMobile")}" aria-pressed="false">${icon("smart-phone-02")}</button>
          <button class="ico" data-act="settings" title="${t("panelSettings")}" aria-label="${t("panelSettings")}">${icon("setting")}</button>
          <button class="ico" data-act="off" title="${t("barOff")}" aria-label="${t("barOff")}">${icon("x")}</button>
        </div>
      </div>
      <span class="tail right" aria-hidden="true" style="--tail:url(${iconUrl("bar-tail")})"></span>`,
    );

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
          if (!review) toggleMode();
          else togglePanel(true); // toggleMode brings the list
        }
        if (act === "off") stopReview();
        if (act === "desktop") setViewport("desktop");
        if (act === "mobile") setViewport("mobile");
        // Settings stood in the panel's header, which is reachable from
        // Annotate only: the name, the picture and every preference were
        // behind a mode change. The bar is on the page in both.
        if (act === "settings") openSettings();
      } catch (err) {
        // A button that does nothing tells nobody why. This one does.
        warn(t("sayDidNotOpen", err?.message || err));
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
    const browse = $("#browseLabel", ui.bar),
      feedback = $("#feedbackLabel", ui.bar);
    browse.className = review ? "lab off" : "lab on";
    feedback.className = review ? "lab on" : "lab off";
    // A narrow window truncates a label away; the name has to survive that.
    browse.title = t("barBrowse");
    const n = notes.length;
    feedback.textContent = review && n ? t("barAnnotateCount", n > 99 ? "99+" : n) : t("barAnnotate2");
    feedback.setAttribute(
      "aria-label",
      !review ? t("barAnnotate2") : n === 1 ? t("barAnnotateOne") : t("barAnnotateMany", n),
    );
    feedback.title = !review || !n ? t("barAnnotate2") : n === 1 ? t("barCountOne") : t("barCountMany", n);

    $('[data-act="desktop"]', ui.bar).setAttribute("aria-pressed", String(viewport === "desktop"));
    $('[data-act="mobile"]', ui.bar).setAttribute("aria-pressed", String(viewport === "mobile"));
    placeBar();
  }

  /**
   * One note, to be opened on the other side of a navigation.
   *
   * `location.href` throws the overlay away and builds a new one, so nothing
   * in memory survives it. Stamped, because this is a thing somebody just
   * pressed rather than a preference: a tab reopened tomorrow on the same
   * address should not have a card spring open at it.
   */
  const WAITED = "annotOpenNext";
  const WAIT_MS = 30_000;
  /**
   * What was pressed, kept across the navigation it causes — and *landed*
   * before that navigation is made. `location.href` throws this content
   * script's world away, and a `set` still in flight goes with it: the
   * reviewer arrived on the right screen with nothing open, and the row
   * worked only the second time, when there was no navigation left to lose
   * it. Bounded, because going to the screen is what was asked for and the
   * card opening is what comes with it: a storage that never answers must not
   * leave the reviewer unable to get there at all.
   */
  const waitOn = (id) =>
    new Promise((done) => {
      if (!id) return done();
      const go = setTimeout(done, 1000);
      const settle = () => {
        clearTimeout(go);
        done();
      };
      try {
        chrome.storage.local.set({ [WAITED]: { id, at: Date.now() } }).then(settle, settle);
      } catch {
        settle(); // storage is gone, which only costs the card opening itself
      }
    });
  async function openWhatWasWaitedOn() {
    let waited = null;
    try {
      ({ [WAITED]: waited } = await chrome.storage.local.get(WAITED));
      if (waited) await chrome.storage.local.remove(WAITED);
    } catch {
      return; // same
    }
    if (!waited || Date.now() - waited.at > WAIT_MS) return;
    const it = notes.find((n) => n.id === waited.id);
    // No route check. The reviewer pressed that row — this *is* the answer to
    // it, and arriving somewhere the note does not recognise is not a reason
    // to do nothing and say nothing. `showNote` already handles an element
    // that is not on this screen: the card opens and says so.
    if (!it) return;
    showNote(it);
  }

  /**
   * Takes the reviewer to a note, wherever it was written.
   *
   * A note written on a device has no marker on the page — its marks belong to
   * the wall — so pressing its row scrolled the desktop to a phone's
   * coordinates, which are nothing out here, and opened a card in the middle
   * saying to press the phone on the bar. The row already carries that phone's
   * icon; pressing it is the reviewer saying "show me", so the wall comes up
   * on that device and the note opens against its own mark.
   */
  function showNote(it) {
    // The reviewer asked for this one. Whatever opens from here is theirs, and
    // the app settling its own address underneath must not take it away.
    askedAt = Date.now();
    if (it.device) {
      const device = MOBILE_SIZES.find((d) => labelOf(d) === it.device);
      // On that device and no other, and decided before the wall is built: a
      // figure that is hidden from the first paint never loads its frame.
      if (!wall) setViewport("mobile", device?.id ?? null);
      // And on the screen it was written on. Taking the reviewer to the right
      // phone showing the wrong screen is taking them to a device where the
      // note they asked for has no mark at all — the element is not there, so
      // it is filtered out, and the card says the marker sits where it was
      // written while nothing sits anywhere.
      setTimeout(
        () => {
          showFrameRoute(device?.id, it);
          setTimeout(() => openDetail(it), 200);
        },
        wall ? 0 : 400,
      );
      return;
    }
    const { y } = locate(it);
    scrollTo({ top: y - innerHeight / 2, behavior: "smooth" });
    setTimeout(() => openDetail(it), 250);
  }

  /**
   * Puts the device's frame on the screen a note was written on.
   *
   * A frame is walked through on its own, so the one showing when the wall
   * opens is whatever it loaded with — the page's screen, not the note's. Its
   * marks are filtered by its own route, so a note from another screen has no
   * mark there to open against.
   */
  function showFrameRoute(id, it) {
    if (!wall || !id) return;
    const f = $(`.dev[data-id="${CSS.escape(id)}"] iframe`, wall);
    if (!f) return;
    try {
      const doc = f.contentDocument;
      if (!doc || routeOf(doc.location.href) === routeOf(it.page_url)) return;
      // `location.replace` rather than `href`: walking a reviewer's frame back
      // through Annot's own navigations is not history they asked for.
      doc.defaultView.location.replace(it.page_url);
    } catch {
      /* navigated somewhere Annot cannot read */
    }
  }

  function onResize() {
    if (orphaned()) return;
    zoomAt = null;
    // The room beside the panel changes with the window, and so does whether
    // there is enough of it to push the page into at all.
    pushPage();
    holdScale();
    renderMarkers();
    renderFrames();
    placeBar();
  }

  /**
   * Anything that scrolled, not just the window.
   *
   * A marker is placed in *document* coordinates, which is right for a page
   * the document scrolls: the host is at the document's origin, so the whole
   * overlay moves with it and a marker stays glued to its element for free.
   * That was the only case Annot handled, and it is not the shape most
   * prototypes are. An app shell gives `html, body` `overflow: hidden` and
   * scrolls a pane inside itself — `scrollY` is 0 for ever, the document never
   * moves, and a marker pinned once sat still on screen while the thing it was
   * about slid away underneath it. The reviewer is then looking at a number
   * with no relationship to anything, which is worse than no number.
   *
   * A scroll event does not bubble, so this listens in the capture phase,
   * where every one of them passes through the document on its way down. The
   * work is a measure of every marker, so it is held to one a frame.
   */
  let scrollFrame = 0;
  function onScroll() {
    if (orphaned() || scrollFrame) return;
    scrollFrame = requestAnimationFrame(() => {
      scrollFrame = 0;
      if (orphaned()) return;
      renderMarkers();
      renderFrames();
    });
  }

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
  /** When a card was last opened because the reviewer asked for it. */
  let askedAt = 0;
  function watchRoutes() {
    lastRoute = here();
    addEventListener("popstate", onRoute);
    addEventListener("hashchange", onRoute);
    try {
      window.navigation?.addEventListener?.("navigatesuccess", onRoute);
    } catch {
      /* not in this Chrome */
    }
    routeTimer = setInterval(onRoute, 400);
  }

  function onRoute() {
    if (!root) return;
    const now = here();
    if (now === lastRoute) return;
    lastRoute = now;
    // The screen under the cursor is gone; anything hanging over it should go
    // with it. A composer being written is left alone — it holds the route it
    // was opened on, and so is a card that has only just been opened on
    // purpose: every router settles its own address a tick after it loads, and
    // that tidy-up arrives here as a screen change. A reviewer who pressed a
    // row saw the card they asked for appear and then vanish on its own, which
    // is indistinguishable from the press having done nothing.
    const justAsked = askedAt && Date.now() - askedAt < 3000;
    if (!card?.dirty?.() && !justAsked) closeCard();
    ui.hover.hidden = true;
    clearBubble();
    render();
  }

  function stopWatchingRoutes() {
    clearInterval(routeTimer);
    routeTimer = null;
    removeEventListener("popstate", onRoute);
    removeEventListener("hashchange", onRoute);
    try {
      window.navigation?.removeEventListener?.("navigatesuccess", onRoute);
    } catch {
      /* same */
    }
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
   * down instead, leaving the page as it was before Annot was on it, and the
   * next load of the page brings a working one back.
   */
  function orphaned() {
    if (chrome.runtime?.id) return false;
    // Standing down touches the same dead API in places, and there is nothing
    // useful to do about that at this point: what matters is that it stops.
    try {
      unmount();
    } catch {
      /* already going */
    }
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
    // What the last list was showing is not an answer about the next one, and
    // Send reads it.
    shownNow = null;
    undone = null;
    tourAt = -1;
    picked.clear();
    // A filter, a search, an order and a set of labels are what the reviewer
    // was doing in the mount that has just ended. Switching review off and on
    // again used to bring back an empty list and a search box nobody had
    // typed in this time.
    clearNarrowing();
    repoint = null;
    repointSaid = null;
    marksOff = false;
    clearTimeout(removeWithUndo.timer);
    document.removeEventListener("mousemove", onMove, true);
    document.removeEventListener("click", onClick, true);
    document.removeEventListener("keydown", onKey, true);
    window.removeEventListener("resize", onResize);
    document.removeEventListener("scroll", onScroll, true);
    cancelAnimationFrame(scrollFrame);
    scrollFrame = 0;
    stopWatchingRoutes();
    frameWatch?.disconnect();
    zoomWatch?.disconnect();
    closeWall();
    viewport = "desktop";
    // Leave the page exactly as it was found — last, because closing the wall
    // is Annot putting its own furniture away and puts the cursor back while
    // it does it.
    unpushPage();
    root?.host.remove();
    root = null;
    ui = {};
    card = null;
    ghost = null;
    light = null;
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
      heading.id = heading.id || `annot-dlg-${++dialogs}`;
      box.setAttribute("aria-labelledby", heading.id);
    }

    const inside = () =>
      $$("button, input, select, textarea, a[href]", box).filter(
        (n) => !n.disabled && n.type !== "hidden" && n.offsetParent !== null,
      );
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
      if (e.key === "Escape" && dismissable) {
        e.preventDefault();
        leave();
        return;
      }
      if (e.key !== "Tab") return;
      // Trapped: a dialog the eye cannot leave should not be one the Tab key
      // can leave either.
      const stops = inside();
      if (!stops.length) return;
      const first = stops[0],
        last = stops[stops.length - 1];
      const on = root.activeElement;
      if (e.shiftKey && (on === first || on === box)) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && on === last) {
        e.preventDefault();
        first.focus();
      }
    });

    if (dismissable)
      m.addEventListener("mousedown", (e) => {
        if (e.target === m) leave();
      });
    if (dismissable) m.dismiss = leave; // so Escape reaches it from anywhere
    return leave;
  }

  /**
   * The whole first run: one modal over the page the reviewer is already on.
   * Shown the first time review is switched on and never again, because a
   * name in sync.me is what "already set up" means.
   */
  function askWhoIsReviewing() {
    const m = el(
      "div",
      "modal",
      `<form class="box first">
      <h2>${t("firstWho")}</h2>
      <p class="lede">${t("firstNameWhy")}</p>
      <span class="face">
        <span class="av big" id="avPreview">${AnnotAvatar.avatarSvg("")}</span>
        <button class="shoot" type="button" data-act="pick" aria-label="${t("cardUploadPicture")}" title="${t("cardUploadPicture")}"><i class="glyph" style="--glyph:url(${iconUrl("camera-ai")})"></i></button>
      </span>
      <button class="link" type="button" data-act="drop-avatar" hidden>${t("panelRemove")}</button>
      <input type="file" id="whoFile" accept="image/*" hidden>
      <p class="err" id="whoErr"></p>
      <label for="who">${t("firstNameLabel")}</label>
      <input type="text" id="who" placeholder="${t("settingsYourName")}" autocomplete="name" maxlength="80">
      <button class="btn-p" type="submit" data-act="start" disabled>${t("firstStart")}</button>
      <p class="fine">${t("panelStaysHere")}</p>
    </form>`,
    );
    m.dataset.kind = "first-run"; // the one card that has to be answered
    root.appendChild(m);

    const input = $("#who", m);
    const start = $('[data-act="start"]', m);
    asDialog(m, () => {}, { dismissable: false });
    const preview = $("#avPreview", m);
    const fail = $("#whoErr", m);
    const drop = $('[data-act="drop-avatar"]', m);
    // A picture chosen here is stored as it is chosen, the same as in
    // Settings — the two are the same thing, and the first run is where
    // someone is actually thinking about who they are.
    let picture = me?.avatar || null;
    const paint = () => {
      const name = input.value.trim();
      preview.innerHTML = picture ? `<img src="${esc(picture)}" alt="">` : AnnotAvatar.avatarSvg(name);
      drop.hidden = !picture;
    };
    paint();
    input.addEventListener("input", () => {
      start.disabled = !input.value.trim();
      // Without a picture, everyone gets an avatar drawn from the name as it
      // is typed.
      paint();
    });

    $('[data-act="pick"]', m).onclick = () => $("#whoFile", m).click();
    $("#whoFile", m).addEventListener("change", async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      fail.textContent = "";
      try {
        const r = await send({ type: "avatar-set", dataUrl: await cropToCircle(file) });
        if (!r?.ok) throw new Error(r.error || t("errChromeSilent"));
        me = r.me;
        picture = r.me?.avatar || null;
        paint();
      } catch (err) {
        fail.textContent = err.message;
      }
    });
    drop.addEventListener("click", async () => {
      const r = await send({ type: "avatar-set", dataUrl: null });
      if (!r?.ok) return;
      me = r.me;
      picture = null;
      paint();
    });

    $("form", m).addEventListener("submit", async (e) => {
      e.preventDefault(); // Enter submits
      const name = input.value.trim();
      if (!name) return;
      start.disabled = true;
      const r = await send({ type: "set-reviewer", name });
      if (!r?.ok) {
        start.disabled = false;
        return;
      }
      me = r.me;
      m.remove();
      render();
      if (review) togglePanel(true);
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
      reader.onerror = () => reject(new Error(t("errFileRead")));
      reader.onload = () => {
        const img = new Image();
        img.onerror = () => reject(new Error(t("errNotImage")));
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
    if (!r?.ok) {
      warn(r?.error ? t("sayPrefNotSaved", r.error) : t("sayPrefNotSavedWhy"));
      return prefs;
    }
    prefs = r.prefs;
    applyLook();
    return r;
  };

  /**
   * Settings: one card, four sections. Everything here is stored in sync, so
   * it follows the reviewer between machines.
   */
  /**
   * One row of Settings that is on or off. The same switch throughout — with
   * an icon it stands in a card of its own, which is what the design gives the
   * two switches that are a feature rather than a preference.
   */
  const switchRow = (id, title, note, on, { off = false, icon = "", also = "" } = {}) =>
    `<div class="switchrow${off ? " off" : ""}${icon ? " boxed" : ""}">
      ${icon ? `<i class="ico" style="--glyph:url(${iconUrl(icon)})"></i>` : ""}
      <span class="grow"><b>${esc(title)}</b>${note ? `<span class="fine left">${esc(note)}</span>` : ""}${
        // Where it lives, or why it cannot be switched yet: the line under
        // what it does rather than a word in the slot the switch stands in.
        also ? `<span class="fine left also">${esc(also)}</span>` : ""
      }</span>
      <button type="button" class="sw2" role="switch" id="${id}" aria-checked="${!!on}" aria-label="${esc(title)}"${off ? " disabled" : ""}><span class="knob"></span></button>
    </div>`;

  /**
   * A row of choices with a picture each, rather than a dropdown.
   *
   * Every one of these is a choice between things you can see — how big a
   * marker is, how much page a picture holds, what the pointer looks like —
   * and a list of words in a box is the one control that cannot show any of
   * it. The pictures are drawn here rather than exported, because each is a
   * diagram of the setting rather than an icon of it.
   *
   * Nothing about a choice moves under the pointer or under the press: the
   * only thing that changes is the border, and the one with the dark border
   * is the one that is on.
   */
  const choiceRow = (id, label, options, value, { big = false } = {}) =>
    `<span class="lab" id="${id}L">${esc(label)}</span>
    <div class="choices${big ? " big" : ""}" id="${id}" role="radiogroup" aria-labelledby="${id}L">${options
      .map(
        ([v, name, art]) =>
          `<button class="choice" type="button" role="radio" aria-checked="${String(v) === String(value)}" data-v="${esc(v)}">
        <span class="art">${art}</span><span class="nm">${esc(name)}</span></button>`,
      )
      .join("")}</div>`;

  /**
   * Wires one of those. Left and right walk it, the way a row of radios is
   * walked — and they stop at the ends rather than coming round.
   *
   * Both of those used to be otherwise, and together they were a preference
   * that changed itself. These rows stand in a pane that scrolls, where up and
   * down are how a reviewer scrolls; one of them landing on a focused choice
   * walked the row instead. And walking it came round, so from "none" — which
   * is first on the row that says what a new annotation starts as — a single
   * press backwards picked the *last* option. Every annotation written after
   * that arrived already marked Nice, the setting survives reinstalling the
   * extension because it is in `sync`, and nothing on screen said what had
   * happened.
   *
   * So up and down are not ours: they belong to the pane. Left and right are,
   * and at either end the key is not taken either — there is nowhere further
   * to go, and a scroll is what was meant.
   */
  function wireChoice(m, id, apply) {
    const box = $("#" + id, m);
    if (!box) return;
    const all = $$(".choice", box);
    const pick = (b) => {
      if (b.getAttribute("aria-checked") === "true") return;
      all.forEach((x) => x.setAttribute("aria-checked", String(x === b)));
      apply(b.dataset.v);
    };
    all.forEach((b) => (b.onclick = () => pick(b)));
    box.addEventListener("keydown", (e) => {
      const step = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
      if (!step) return;
      const i = all.findIndex((x) => x.getAttribute("aria-checked") === "true");
      const next = all[i + step];
      if (!next) return;
      e.preventDefault();
      pick(next);
      next.focus();
    });
  }

  /**
   * The pictures on a choice. Two kinds, because two different things are
   * being shown.
   *
   * Where the choice is between *things*, the picture is that thing's own
   * icon, masked out of `icons/ui` like every other icon in the overlay — the
   * same assets, the same 1.5 stroke, the same weight.
   *
   * Where the choice is between *sizes or proportions*, no icon can say it:
   * "large" is not a picture of anything. Those are drawn, in the same
   * language as the icons — a 24 grid, 1.5 round strokes, nothing filled that
   * an outline can say.
   */
  const CART = (d, extra = "") =>
    `<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="#292524" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>${extra}`;
  const ART = {
    /** One of the overlay's own icons, masked so it takes a colour. */
    icon: (name, tone) =>
      `<i class="cart" style="--glyph:url(${iconUrl(name)})${tone ? `;background:${tone}` : ""}"></i>`,
    disc: (r) => CART(`<circle cx="12" cy="12" r="${r}"/>`),
    /**
     * A phone standing up, or the same phone lying down: the wall's own
     * orientation button, which is a proportion and so has no icon to export.
     * It is drawn in `currentColor` rather than the ink every other picture
     * here takes, because the wall is a dark ground.
     */
    turn: (lying) =>
      `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${
        lying
          ? `<rect x="2.25" y="6.5" width="19.5" height="11" rx="2.5"/><path d="M18.25 9.5v5"/>`
          : `<rect x="6.5" y="2.25" width="11" height="19.5" rx="2.5"/><path d="M9.5 18.25h5"/>`
      }</svg>`,
    // The page and the panel beside it, sharing the width: the picture says
    // what the setting costs.
    panel: (w) =>
      CART(
        `<rect x="2.75" y="4.75" width="18.5" height="14.5" rx="2.5"/><path d="M${21.25 - w} 4.75v14.5"/><rect x="${21.25 - w}" y="4.75" width="${w}" height="14.5" rx="2.5" fill="#292524" stroke="none" opacity=".14"/>`,
      ),
    type: (size) =>
      `<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true"><text x="12" y="${12 + size / 3}" text-anchor="middle" font-family="Annot Inter, Inter, sans-serif" font-weight="600" font-size="${size}" fill="#292524">Aa</text></svg>`,
    /**
     * The page, what is kept out of it, and the element. The element is the
     * same size in all three and the kept box grows around it, because what
     * the setting changes is how much page comes with it — the three used to
     * shrink the element instead, which read as "the whole screen" holding
     * the least of anything.
     */
    crop: (pad) => {
      // A page with something on it, and the box a picture would keep. Drawn
      // at 76×52 rather than on the icons' 24 grid: three 24px thumbnails of
      // a page inside a page inside an element is a diagram nobody can read,
      // and this is the one choice here that is about *how much of something*
      // rather than about which of four things.
      const page = { x: 3, y: 3, w: 70, h: 46 };
      const el = { x: 30, y: 21, w: 16, h: 10 };
      const cx = el.x + el.w / 2,
        cy = el.y + el.h / 2;
      const w = pad === null ? page.w : Math.min(page.w, el.w + pad * 2);
      const h = pad === null ? page.h : Math.min(page.h, el.h + pad * 2);
      const box = {
        x: Math.max(page.x, Math.min(cx - w / 2, page.x + page.w - w)),
        y: Math.max(page.y, Math.min(cy - h / 2, page.y + page.h - h)),
        w,
        h,
      };
      // The page's own furniture, so "the whole screen" has something in it
      // to be the whole of.
      const lines = [
        [9, 9, 24, 3],
        [9, 15, 40, 2],
        [9, 38, 30, 2],
        [53, 9, 14, 12],
        [53, 38, 14, 4],
      ]
        .map(([x, y, w2, h2]) => `<rect x="${x}" y="${y}" width="${w2}" height="${h2}" rx="1" opacity=".28"/>`)
        .join("");
      return (
        `<svg viewBox="0 0 76 52" width="76" height="52" fill="none" stroke="#292524" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">` +
        `<rect class="pg" x="${page.x}" y="${page.y}" width="${page.w}" height="${page.h}" rx="4" opacity=".28"/>` +
        `<g fill="#292524" stroke="none">${lines}</g>` +
        `<rect class="el" x="${el.x}" y="${el.y}" width="${el.w}" height="${el.h}" rx="2" fill="#292524" stroke="none"/>` +
        `<rect class="keep" x="${box.x}" y="${box.y}" width="${box.w}" height="${box.h}" rx="3"/>` +
        `</svg>`
      );
    },
    paper: (w, h) => CART(`<rect x="${12 - w / 2}" y="${12 - h / 2}" width="${w}" height="${h}" rx="1.8"/>`),
    head: (n) =>
      `<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true"><text x="12" y="17" text-anchor="middle" font-family="Annot Inter, Inter, sans-serif" font-weight="600" font-size="${15 - n * 2}" fill="#292524">H${n}</text></svg>`,
  };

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
      .map(([k, theirs]) => {
        const origin = k.slice("notes:".length);
        let site = origin;
        try {
          site = new URL(origin).host;
        } catch {
          /* a key from a stranger build */
        }
        return {
          origin,
          site,
          notes: theirs.length,
          sent: theirs.filter((n) => n.sent).length,
          last: Math.max(...theirs.map(touchedAt)),
          // Where to pick it up again: the page the newest note was written on.
          href: theirs.reduce((a, b) => (touchedAt(b) > touchedAt(a) ? b : a)).page_url || origin,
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
    const m = el(
      "div",
      "modal",
      `<div class="box wide">
      <button class="x" data-act="close" aria-label="${t("close")}">✕</button>
      <h2>${t("historyTitle")}</h2>
      <p class="lede">${rows.length ? esc(rows.length === 1 ? t("historyLedeOne") : t("historyLedeMany", rows.length)) : t("historyEmpty")}</p>
      <div class="reviews">${rows
        .map(
          (r) => `<div class="rev${r.origin === location.origin ? " here" : ""}">
        <div class="grow">
          <div class="rev-t">${esc(r.site)}${r.origin === location.origin ? `<span class="pill">${t("wallThisOne")}</span>` : ""}</div>
          <div class="rev-m">${esc(r.notes === 1 ? t("historyNotesOne") : t("historyNotesMany", r.notes))}${r.sent ? ` · ${esc(t("historySentN", r.sent))}` : ""} · ${esc(when(r.last))}</div>
        </div>
        ${r.origin === location.origin ? "" : `<button class="btn-t" type="button" data-open="${esc(safeUrl(r.href) || "")}">${t("btnOpen")}</button>`}
      </div>`,
        )
        .join("")}</div>
      <p class="fine">${t("historyInBrowser")}</p>
    </div>`,
    );
    root.appendChild(m);
    const shut = asDialog(m, () => m.remove());
    $('[data-act="close"]', m).onclick = shut;
    $$("[data-open]", m).forEach(
      (b) =>
        (b.onclick = () => {
          const url = b.dataset.open;
          if (!url) return;
          // Never over unsaved work, and never without saying what happened.
          if (card?.dirty?.()) return nudge(card);
          toast(`Opening ${new URL(url).host}…`);
          // No note to wait on here: this opens a prototype, not one row of
          // it — the reviewer is going back to a review, not to a card.
          location.href = url;
        }),
    );
  }

  /**
   * Which of Settings is showing. Kept outside the modal because the modal is
   * rebuilt whenever the picture changes, and coming back on a different tab
   * from the one that was open reads as the card having lost its place.
   */
  let settingsTab = "writing";
  const SETTINGS_TABS = [
    { id: "writing", name: t("tabWriting") },
    { id: "annotations", name: t("tabAnnotations") },
    { id: "carries", name: t("tabCarries") },
    { id: "look", name: t("tabLook") },
    { id: "connection", name: t("tabConnection") },
    { id: "forget", name: t("tabForget"), end: true },
  ];
  /**
   * Which of them are offered. Everything but Connection, for now.
   *
   * The four destinations are built and driven end to end by the suite, but
   * two of them cannot be registered from this repo — Asana's OAuth app and
   * Google's are the reviewer's own to create, and Google has no token to
   * paste instead — so a Connection tab in this build is a list where half
   * the rows can only explain themselves. Annot's product rule is reports
   * first and nothing has to be connected, so a release without it is the
   * shape the design already has rather than a feature taken away.
   *
   * Two things keep it reachable. A reviewer who *is* connected keeps the tab,
   * because a connection nobody can change or disconnect is worse than one
   * nobody can make. And `local.annotDestinations` turns it on, the way
   * `annotDebug` opens the shadow root — which is how the suite goes on
   * driving every adapter through the flow a reviewer uses, so the thing that
   * comes back is the thing that was tested.
   *
   * Bringing it back is deleting this function.
   */
  const settingsTabs = () => SETTINGS_TABS.filter((tab) => tab.id !== "connection" || destinationsOn || linked);

  function openSettings(tab) {
    const already = $(".modal");
    // Only the first run has to be answered before anything else; any other
    // card left open must not be able to jam the gear shut.
    if (already?.dataset.kind === "first-run") return;
    already?.remove();
    if (tab) settingsTab = tab;
    if (!settingsTabs().some((tab) => tab.id === settingsTab)) settingsTab = "writing";

    const m = el(
      "div",
      "modal",
      `<div class="box wide settings">
      <button class="x" data-act="close" aria-label="${t("close")}">✕</button>
      <h2 class="vh">${t("panelSettings")}</h2>

      <div class="who">
        <span class="face">
          <span class="av big" id="setAv">${myAvatar()}</span>
          <button class="shoot" type="button" data-act="pick" aria-label="${t("cardUploadPicture")}" title="${t("cardUploadPicture")}"><i class="glyph" style="--glyph:url(${iconUrl("camera-ai")})"></i></button>
        </span>
        <span class="nm">
          <label for="setName">${t("settingsDisplayName")}</label>
          <input type="text" id="setName" maxlength="80" autocomplete="name" value="${esc(me?.name || "")}">
        </span>
        ${me?.avatar ? `<button class="btn-t del" type="button" data-act="drop-avatar">${t("removePicture")}</button>` : ""}
      </div>
      <input type="file" id="setFile" accept="image/*" hidden>
      <p class="err" id="profileErr"></p>

      <div class="tabrow">
      <div class="tabs" role="tablist" aria-label="${t("panelSettings")}">
        ${settingsTabs()
          .map(
            (tab) =>
              `<button type="button" role="tab" class="tab${tab.end ? " end" : ""}" data-tab="${tab.id}" aria-selected="${tab.id === settingsTab}" tabindex="${tab.id === settingsTab ? 0 : -1}">${esc(tab.name)}</button>`,
          )
          .join("")}
        <span class="ink" hidden></span>
      </div>
      </div>
      <section class="sec pane" role="tabpanel" id="setBody"></section>

      <p class="fine about">
        <span class="tell">${
          FEEDBACK_URL
            ? `<a href="${esc(FEEDBACK_URL)}" target="_blank" rel="noopener noreferrer">${t("settingsTell")}</a>`
            : t("settingsTell")
        }</span>
        <span class="by">${t("settingsMadeBy", `Annot${VERSION ? ` ${esc(VERSION)}` : ""}`, `<a href="https://risatrajin.com" target="_blank" rel="noopener noreferrer">Rajin</a>`)}</span>
      </p>
    </div>`,
    );
    root.appendChild(m);
    const shut = asDialog(m, () => m.remove());
    $('[data-act="close"]', m).onclick = shut;

    // ---- who is reviewing ----
    const name = $("#setName", m);
    const fail = $("#profileErr", m);
    name.addEventListener("input", () => {
      if (!me?.avatar) $("#setAv", m).innerHTML = AnnotAvatar.avatarSvg(name.value.trim());
    });
    name.addEventListener("change", async () => {
      const value = name.value.trim();
      if (!value || value === me?.name) return;
      const r = await send({ type: "set-reviewer", name: value }).catch((err) => ({ ok: false, error: err.message }));
      if (r?.ok) {
        me = r.me;
        render();
      } else fail.textContent = r?.error ? t("sayNameNotSaved", r.error) : t("sayNameNotSavedWhy");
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
      if (r?.ok) {
        me = r.me;
        m.remove();
        render();
        openSettings();
      }
    });

    // ---- the tabs ----
    const body = $("#setBody", m);
    const tabs = $$(".tab", m);
    const ink = $(".ink", m);
    const strip = $(".tabs", m);
    // Where the mark stands. Measured rather than declared, because the tabs
    // are as wide as their words and the row can be scrolled sideways.
    const placeInk = () => {
      const on = tabs.find((tab) => tab.dataset.tab === settingsTab);
      if (!on) return;
      ink.hidden = false;
      ink.style.width = `${on.offsetWidth}px`;
      ink.style.transform = `translateX(${on.offsetLeft}px)`;
      // A tab that does not fit is a tab nobody can see is there. The row
      // scrolls, and on a Mac the scrollbar that would have said so is not
      // drawn — so it says so itself, and the tab being shown is brought
      // into view rather than left off the end.
      const row = $(".tabrow", m);
      const over = strip.scrollWidth > strip.clientWidth + 1;
      row.classList.toggle("more", over && strip.scrollLeft + strip.clientWidth < strip.scrollWidth - 1);
      if (over) on.scrollIntoView({ block: "nearest", inline: "nearest" });
    };
    const show = (id) => {
      settingsTab = id;
      tabs.forEach((tab) => {
        const on = tab.dataset.tab === id;
        tab.setAttribute("aria-selected", String(on));
        tab.tabIndex = on ? 0 : -1;
      });
      placeInk();
      paintTab(m, body);
      paneEnd(body);
    };
    strip.addEventListener("scroll", placeInk, { passive: true });
    body.addEventListener("scroll", () => paneEnd(body), { passive: true });
    tabs.forEach((tab) => (tab.onclick = () => show(tab.dataset.tab)));
    // A tablist is walked with the arrows, and the tab that is reached is the
    // tab that is shown — there is nothing here to confirm.
    $(".tabs", m).addEventListener("keydown", (e) => {
      const step = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
      if (!step) return;
      e.preventDefault();
      const i = tabs.findIndex((tab) => tab.dataset.tab === settingsTab);
      const next = tabs[(i + step + tabs.length) % tabs.length];
      show(next.dataset.tab);
      next.focus();
    });
    paintTab(m, body);
    paneEnd(body);
    // After the card has been laid out, and again once the face is in: a tab
    // measured before Inter arrives is measured in the fallback's widths.
    requestAnimationFrame(placeInk);
    document.fonts?.ready?.then(placeInk).catch(() => {});
  }

  // How a Google Doc is laid out. It lives under Connection rather than under
  // Reports because it is a property of that destination and of nothing else:
  // there is no doc to shape until one is connected, and Asana has no heading
  // level to pick.
  const DOC_HEADINGS = [
    ["HEADING_1", t("headingOne")],
    ["HEADING_2", t("headingTwo")],
    ["HEADING_3", t("headingThree")],
  ];
  const DEFAULT_DOC_TITLE = t("settingsDocTitle");
  const docShape = () => prefs.destinations?.gdocs || {};

  function docShapeHtml() {
    if (dest?.kind !== "gdocs") return "";
    const shape = docShape();
    const level = DOC_HEADINGS.some(([v]) => v === shape.heading) ? shape.heading : "HEADING_2";
    return `<label for="docTitle">${t("settingsDocName")}</label>
      <input type="text" id="docTitle" maxlength="120" value="${esc(shape.title || DEFAULT_DOC_TITLE)}">
      <p class="fine left">${t("settingsDocNameWhy")}<b>{site}</b> is the prototype's address and <b>{date}</b> is the day it was made.</p>
      ${choiceRow(
        "docHeading",
        t("settingsHeadingLevel"),
        DOC_HEADINGS.map(([value, name], i) => [value, name, ART.head(i + 1)]),
        level,
      )}
      <p class="fine left">${t("settingsHeadingWhy")}</p>`;
  }

  function wireDocShape(m) {
    const title = $("#docTitle", m);
    if (!title) return;
    title.onchange = () => savePrefs({ destinations: { gdocs: { title: title.value.trim() || DEFAULT_DOC_TITLE } } });
    wireChoice(m, "docHeading", (v) => savePrefs({ destinations: { gdocs: { heading: v } } }));
  }

  /**
   * Dragging a row of the labels list by its handle.
   *
   * The rows are moved in the DOM while the pointer is down rather than
   * repainted from storage, because a repaint replaces the element the
   * pointer is holding. What is written is read back off the DOM at the end,
   * so what was let go of is what is saved.
   *
   * Escape puts the list back the way it was: a reorder is cheap to undo while
   * it is happening and expensive afterwards, when it looks like the order
   * somebody chose.
   */
  function startDrag(e, grip, box, write) {
    if (e.button) return; // a right-click is not a drag
    const row = grip.closest(".lrow");
    const was = [...box.children];
    e.preventDefault();
    row.classList.add("lifting");

    const over = (y) => {
      for (const other of box.children) {
        if (other === row) continue;
        const b = other.getBoundingClientRect();
        if (y < b.top + b.height / 2) return other;
      }
      return null;
    };
    const onMove = (ev) => {
      const before = over(ev.clientY);
      if (before === row.nextSibling || before === row) return;
      box.insertBefore(row, before);
    };
    const stop = (save) => {
      removeEventListener("pointermove", onMove, true);
      removeEventListener("pointerup", onUp, true);
      removeEventListener("pointercancel", onCancel, true);
      removeEventListener("keydown", onKey, true);
      row.classList.remove("lifting");
      if (!save) {
        was.forEach((n) => box.appendChild(n));
        return;
      }
      const order = [...box.querySelectorAll("input[data-was]")].map((i) => i.dataset.was);
      // Nothing moved is nothing to write, and a write repaints the list out
      // from under whatever the reviewer was about to do next.
      if (order.join("\u0000") !== labels().join("\u0000")) write(order);
    };
    const onUp = () => stop(true);
    const onCancel = () => stop(false);
    const onKey = (ev) => {
      if (ev.key !== "Escape") return;
      ev.preventDefault();
      ev.stopPropagation();
      stop(false);
    };
    // On the window, not on the grip, and not through pointer capture: moving
    // the row takes the grip out of the document and puts it back, and a node
    // that leaves the document loses the capture with it — which is why the
    // first drag reordered one row and then went dead. The composer's own
    // grip is on the window for a neighbouring reason.
    addEventListener("pointermove", onMove, true);
    addEventListener("pointerup", onUp, true);
    addEventListener("pointercancel", onCancel, true);
    addEventListener("keydown", onKey, true);
  }

  /**
   * What one key buys, said as the three things rather than as a sentence
   * about them. Locked until there is a key, because a feature nobody can
   * find is worse than one that says why it is not working yet — and
   * Summarize lives here rather than in the panel's footer: it is the one of
   * the three that is not already where it is used, and putting it under the
   * list it needs meant a reviewer with no key pressed it and got a line over
   * the footer that stayed there.
   */
  const BUYS = [
    {
      id: "tidy",
      icon: "cursor-magic-selection-02",
      name: t("buyTidyName"),
      what: t("buyTidyWhat"),
    },
    {
      id: "summary",
      icon: "pen-line",
      name: t("buySummaryName"),
      what: t("buySummaryWhat"),
    },
    {
      id: "mic",
      icon: "mic-01",
      name: t("buyMicName"),
      what: t("buyMicWhat"),
    },
  ];

  /**
   * The three rows, which a key changes without changing anything else on
   * this tab. They used to be built with the whole pane and the pane was
   * built before the key was pasted, so they went on saying "Add a key above
   * to use this" over a key that was already stored — and rebuilding the
   * whole pane to fix that took the Test button out from under the press
   * that had just saved it.
   */
  /**
   * What the last check said about the key that is stored.
   *
   * A key that is stored is not a key that works: it can be mistyped,
   * revoked, or perfectly good and pointed at a model the provider has since
   * retired. Annot knew only that the field had something in it, so the three
   * things the key buys read as ready while every press came back refused.
   */
  const keyState = (w) => {
    if (!w.hasKey) return "";
    if (!w.checked) return `<span class="dim">${esc(t("settingsKeyUnchecked"))}</span>`;
    return w.checked.ok
      ? `<span class="ok">${esc(t("settingsKeyWorks"))}</span>`
      : `<span class="warn">${esc(w.checked.said || t("settingsKeyRefused"))}</span>`;
  };

  function buyRows(w) {
    const hears = providers.find((p) => p.id === w.provider)?.hears !== false;
    return BUYS.map((b) => {
      // Each of the three is the reviewer's to switch off, and none of them
      // can be switched at all until there is a key — a switch that cannot
      // apply is dimmed and disabled, the way every other one here is. A
      // provider that takes no audio buys two of the three, and that reason
      // belongs on the row it applies to rather than in a paragraph under
      // all of them.
      const off = !w.hasKey
        ? t("settingsBuysLocked")
        : w.checked?.ok === false
          ? t("settingsBuysRefused")
          : b.id === "mic" && !hears
            ? t("settingsBuysDeaf", providerName())
            : "";
      return switchRow(`buy-${b.id}`, b.name, b.what, !off && w.use?.[b.id] !== false, {
        icon: b.icon,
        off: !!off,
        // Only the reason it cannot be thrown. Where each one lives was a
        // third line under every row saying what the row's own name and the
        // line under it had already said.
        also: off,
      });
    }).join("");
  }

  /** One tab of Settings: its markup, and the wiring that belongs to it. */
  /**
   * Whether the pane has more below it, said with a fade rather than left to
   * a scrollbar the platform may not draw. Called after a pane is painted and
   * whenever it moves, because the answer changes with both.
   */
  function paneEnd(body) {
    body.classList.toggle("ended", body.scrollTop + body.clientHeight >= body.scrollHeight - 1);
  }

  function paintTab(m, body) {
    const w = prefs.writing;
    const rp = prefs.reports;

    if (settingsTab === "writing") {
      body.innerHTML = `
        ${switchRow("setAiOn", t("settingsOwnKey"), t("settingsWritingWhat"), w.mode === "key", { icon: "stars" })}
        <div id="keyBox" class="${w.mode === "key" ? "" : "hide"}">
          <label for="setProvider">${t("settingsProvider")}</label>
          <select id="setProvider">${providers.map((p) => `<option value="${esc(p.id)}"${w.provider === p.id ? " selected" : ""}>${esc(p.name)}</option>`).join("")}</select>
          <label for="setKey">${t("settingsApiKey")}</label>
          <div class="field">
            <input type="password" id="setKey" autocomplete="off" placeholder="${esc(providers.find((p) => p.id === w.provider)?.placeholder || "")}" value="${w.hasKey ? "                " : ""}">
            <button class="eye" type="button" data-act="peek" ${w.hasKey ? "" : "hidden"} aria-pressed="false" aria-label="${t("settingsKeyShow")}" title="${t("settingsKeyShow")}"><i class="glyph" style="--glyph:url(${iconUrl("view")})"></i></button>
            <button class="btn-t inset" type="button" data-act="test" ${w.hasKey ? "" : "hidden"}>${t("btnTest")}</button>
          </div>
          <div class="keyline">
            <p class="fine" id="testOut">${keyState(w)}</p>
            ${w.hasKey ? `<button class="link del" type="button" data-act="drop-key">${t("settingsKeyRemove")}</button>` : ""}
          </div>
          <p class="fine">${t("settingsKeyKept")}</p>


          <label>${t("settingsBuysTitle")}</label>
          <div id="buyRows">${buyRows(w)}</div>
          <p class="fine" id="buyOut"></p>
        </div>`;

      // Each of the three is its own switch, and every one of them changes
      // what is drawn outside this card — Tidy under a note, the mic on it,
      // the summary beside the report — so each repaints the overlay.
      const wireBuys = () =>
        BUYS.forEach((b) =>
          wireSwitch(m, `buy-${b.id}`, async (on) => {
            await savePrefs({ writing: { use: { [b.id]: on } } });
            render();
            // Switching Dictation on is where the microphone is asked for.
            // It used to be the first press of the mic, which opens a tab
            // over a half-written annotation at a moment the reviewer did
            // not choose — and they are here, deciding about the mic, now.
            if (b.id === "mic" && on && micRecords()) {
              const r = await send({ type: "voice-permission" });
              if (r?.asked) $("#buyOut", m) && ($("#buyOut", m).textContent = t("micAskedInTab"));
            }
          }),
        );
      wireBuys();

      wireSwitch(m, "setAiOn", async (on) => {
        $("#keyBox", m).classList.toggle("hide", !on);
        await savePrefs({ writing: { mode: on ? "key" : "off" } });
        render(); // Tidy and the summary come and go with it
        if (on) $("#setKey", m)?.focus();
      });

      const provider = $("#setProvider", m);
      const key = $("#setKey", m);
      // Both of these change which of the three can be switched on — a key
      // unlocks all of them, and a provider that takes no audio locks the
      // mic — and the rows were built before either was true, so they went
      // on saying "Add a key above to use this" over a key that had just
      // been pasted. Only the rows are drawn again: rebuilding the pane took
      // the Test button out from under the press that had saved the key.
      const again = () => {
        const rows = $("#buyRows", m);
        if (!rows) return;
        rows.innerHTML = buyRows(prefs.writing);
        wireBuys();
      };
      provider?.addEventListener("change", async () => {
        await savePrefs({ writing: { provider: provider.value } });
        render(); // whether a note has a mic follows the provider
        again();
      });
      key?.addEventListener("change", async () => {
        const value = key.value.trim();
        if (!value || /^\s+$/.test(value)) return;
        await savePrefs({ writing: { key: value } });
        render(); // Tidy, the mic and the summary arrive with the key
        again();
        $("#testOut", m).textContent = t("saySaved");
      });
      // A stored key is shown as a run of spaces, which says a key is there
      // and nothing about which one — and there was no way at all to check
      // what had been pasted. `settings()` still never carries it; this asks
      // for it once, when the eye is pressed, and forgets it on the way back.
      const eye = $('[data-act="peek"]', m);
      eye?.addEventListener("click", async () => {
        const showing = eye.getAttribute("aria-pressed") === "true";
        if (showing) {
          key.type = "password";
          key.value = prefs.writing.hasKey ? "                " : "";
        } else {
          const r = await send({ type: "key-peek" });
          if (!r?.ok) return;
          key.type = "text";
          key.value = r.key;
        }
        eye.setAttribute("aria-pressed", String(!showing));
        eye.title = eye.ariaLabel = showing ? t("settingsKeyShow") : t("settingsKeyHide");
        $(".glyph", eye).style.setProperty("--glyph", `url(${iconUrl(showing ? "view" : "eye-closed")})`);
      });

      const testBtn = $('[data-act="test"]', m);
      // Nothing to test until there is something to test with, so the button
      // is not there until then — an empty field beside a live Test is an
      // invitation to press it and be told off. A stored key shows as a run of
      // spaces rather than as itself, so the length is what is asked, not the
      // trimmed length: the field having something in it is the whole question.
      const showTest = () => {
        testBtn.hidden = !key.value.length;
      };
      key?.addEventListener("input", showTest);
      showTest();
      testBtn?.addEventListener("click", async () => {
        const out = $("#testOut", m);
        const typed = key.value.trim();
        testBtn.disabled = true;
        out.className = "fine";
        out.textContent = t("settingsTestKey");
        // finally, so a button can never be left disabled by a failed call.
        try {
          if (typed) await savePrefs({ writing: { key: typed } });
          const r = await send({ type: "ai-test", writing: { mode: "key", provider: provider.value } });
          out.className = r?.ok ? "fine ok" : "fine warn";
          out.textContent = r?.ok ? t("sayKeyWorks") : r.error;
          // background.js has written the verdict down, so the three things
          // this key buys follow what the provider actually said rather than
          // the fact that the field has something in it.
          await refreshSettings();
          again();
        } catch (err) {
          out.className = "fine warn";
          out.textContent = err.message;
        } finally {
          testBtn.disabled = false;
        }
      });

      // A key that is stored and refused is a key the reviewer wants out, and
      // there was no way to take it out but to paste something else over it.
      $('[data-act="drop-key"]', m)?.addEventListener("click", async () => {
        await savePrefs({ writing: { key: "" } });
        render();
        paintTab(m, body);
        paneEnd(body);
      });
      return;
    }

    // What an annotation carries. It was the middle of the Annotations tab,
    // under what a new one starts as and over the labels — nine switches in a
    // row with nothing but their names, which is a list to be scrolled past
    // rather than nine decisions. Each says what it is for, and it is the one
    // thing on its own tab.
    if (settingsTab === "carries") {
      const f = fields();
      body.innerHTML = `
        <label>${t("settingsFieldsTitle")}</label>
        ${FIELDS.map((x) => switchRow(`field-${x.id}`, x.name, x.what, f[x.id])).join("")}
        <p class="fine left">${t("settingsFieldsWhy")}</p>`;
      FIELDS.forEach((x) => wireSwitch(m, `field-${x.id}`, (on) => savePrefs({ fields: { [x.id]: on } })));
      return;
    }

    if (settingsTab === "annotations") {
      const start = prefs.compose || {};
      body.innerHTML = `
        <label for="setStartLabel">${t("settingsComposeStart")}</label>
        <select id="setStartLabel"><option value="">${t("noLabel")}</option>${labels()
          .map((l) => `<option value="${esc(l)}"${start.label === l ? " selected" : ""}>${esc(l)}</option>`)
          .join("")}</select>
        <p class="fine left">${t("settingsComposeWhy")}</p>

        <label>${t("settingsLabelsTitle")}</label>
        <div id="setLabels"></div>
        <div class="field add"><input type="text" id="newLabel" maxlength="24" placeholder="${t("panelAddLabel")}">
          <button class="btn-t inset" type="button" data-act="add-label" hidden>${t("btnAdd")}</button></div>
        <p class="fine left">${t("settingsLabelsWhy")}</p>

`;

      $("#setStartLabel", m).addEventListener("change", (e) => savePrefs({ compose: { label: e.target.value } }));

      // Labels are a list rather than a row of chips now: a label can be
      // renamed and moved, and a chip has room for neither.
      const paintLabels = () => {
        const box = $("#setLabels", m);
        const all = labels();
        box.innerHTML = all
          .map(
            (l, i) =>
              `<div class="lrow" data-at="${i}">
              <button class="grip" type="button" data-grip="${i}" aria-label="${t("labelMove", esc(l))}" title="${t("labelMoveShort")}"></button>
              <input type="text" maxlength="24" data-was="${esc(l)}" value="${esc(l)}" aria-label="${t("labelRow", esc(l))}">
              <button class="ic del" type="button" data-drop="${esc(l)}" aria-label="${t("labelRemove", esc(l))}">✕</button></div>`,
          )
          .join("");
        const write = async (next) => {
          await savePrefs({ reports: { labels: next } });
          paintLabels();
        };
        $$("[data-drop]", box).forEach((b) => (b.onclick = () => write(labels().filter((l) => l !== b.dataset.drop))));
        const move = async (i, to) => {
          const next = labels();
          if (to < 0 || to >= next.length) return;
          next.splice(to, 0, next.splice(i, 1)[0]);
          await write(next);
          // The list is rebuilt, so the grip that was being used is a new
          // element: the focus goes to the one now holding that label, or a
          // keyboard walks the list once and is dropped at the top of it.
          $(`[data-grip="${to}"]`, box)?.focus();
        };
        // Dragging is how a list is reordered, and pressing the handle and
        // walking it with the arrows is how the same thing is done without a
        // mouse — the two buttons this replaces were the only keyboard path
        // there was, so the handle has to carry it.
        $$("[data-grip]", box).forEach((g) => {
          g.addEventListener("keydown", (e) => {
            const at = +g.dataset.grip;
            if (e.key === "ArrowUp") {
              e.preventDefault();
              move(at, at - 1);
            } else if (e.key === "ArrowDown") {
              e.preventDefault();
              move(at, at + 1);
            }
          });
          g.addEventListener("pointerdown", (e) => startDrag(e, g, box, write));
        });
        // Renaming a label renames the word on a screen, not the word on the
        // notes already filed under it: those carry the text they were given.
        // So the notes are brought along, here, rather than left orphaned.
        $$("input[data-was]", box).forEach(
          (i) =>
            (i.onchange = async () => {
              const was = i.dataset.was;
              const now = i.value.trim();
              if (!now || now === was) return paintLabels();
              if (labels().includes(now)) return paintLabels();
              await write(labels().map((l) => (l === was ? now : l)));
              await commit((all) =>
                all.map((n) =>
                  n.labels?.includes(was) ? { ...n, labels: n.labels.map((l) => (l === was ? now : l)) } : n,
                ),
              );
              render();
            }),
        );
      };
      paintLabels();
      const addLabel = async () => {
        const field = $("#newLabel", m);
        const value = field.value.trim();
        if (!value || labels().includes(value)) return;
        await savePrefs({ reports: { labels: [...labels(), value] } });
        field.value = "";
        paintLabels();
        showAdd();
      };
      const addBtn = $('[data-act="add-label"]', m);
      addBtn.onclick = addLabel;
      // Same rule as Test: a button that belongs to a field is part of it, and
      // an empty field beside a live Add is an invitation to press nothing.
      const showAdd = () => {
        addBtn.hidden = !$("#newLabel", m).value.trim();
      };
      $("#newLabel", m).addEventListener("input", showAdd);
      showAdd();
      $("#newLabel", m).addEventListener("keydown", (e) => {
        if (e.key === "Enter") {
          e.preventDefault();
          addLabel();
          showAdd();
        }
      });

      return;
    }

    if (settingsTab === "look") {
      const step = (of) => prefs.look?.[of] || (of === "cursor" ? "crosshair" : "medium");
      // The overlay's own icons: a choice between four pointers is a choice
      // between four things, and each of them has a picture already. Named
      // apart from the module's `CURSOR_ART`, which is the cursors themselves.
      // The same file the cursor itself is made from.
      const POINTERS = Object.fromEntries(Object.entries(CURSORS).map(([id, c]) => [id, ART.icon(c.icon)]));
      body.innerHTML = `
        ${choiceRow(
          "setMark",
          t("settingsMarkerSize"),
          [
            ["small", t("stepSmall"), ART.disc(3.2)],
            ["medium", t("stepMedium"), ART.disc(5)],
            ["large", t("stepLarge"), ART.disc(7)],
          ],
          step("markers"),
        )}
        <p class="fine left">${t("settingsMarkerWhy")}</p>
        ${choiceRow(
          "setWide",
          t("settingsPanelWidth"),
          [
            ["narrow", t("stepNarrow"), ART.panel(4.5)],
            ["medium", t("stepMedium"), ART.panel(7)],
            ["wide", t("stepWide"), ART.panel(10)],
          ],
          step("panel"),
        )}
        <p class="fine left">${t("settingsPanelWhy")}</p>
        ${choiceRow(
          "setCursor",
          t("settingsPointer"),
          Object.entries(CURSORS).map(([id, c]) => [id, c.name, POINTERS[id]]),
          step("cursor"),
        )}
        <p class="fine left">${t("settingsPointerWhy")}</p>
        ${choiceRow(
          "setText",
          t("settingsTextSize"),
          [
            ["small", t("stepSmall"), ART.type(8)],
            ["medium", t("stepMedium"), ART.type(11)],
            ["large", t("stepLarge"), ART.type(14)],
          ],
          step("text"),
        )}
        <p class="fine left">${t("settingsTextWhy")}</p>
        ${choiceRow(
          "setCrop",
          t("settingsCrop"),
          CROPS.map((c) => [c.id, c.name, ART.crop(c.id === "tight" ? 2.5 : c.id === "context" ? 9 : null)]),
          cropNow(),
          { big: true },
        )}
        <p class="fine left">${t("settingsCropWhy")}</p>
        ${choiceRow(
          "setPage",
          t("settingsPageSize"),
          [
            ["A4", "A4", ART.paper(9, 16)],
            ["Letter", "Letter", ART.paper(12.5, 14)],
          ],
          rp.pageSize === "Letter" ? "Letter" : "A4",
        )}
        <p class="fine left">${t("settingsReportsWhere")}</p>`;
      // Applied before it is saved, not after: a size that only arrives once
      // Chrome has written it to sync is a control that feels broken. A save
      // that then fails puts `prefs` back and `savePrefs` paints that.
      const setLook = (patch) => {
        prefs = { ...prefs, look: { ...(prefs.look || {}), ...patch } };
        applyLook();
        return savePrefs({ look: patch });
      };
      wireChoice(m, "setMark", (v) => setLook({ markers: v }));
      wireChoice(m, "setWide", (v) => {
        setLook({ panel: v });
        // The panel is the page's margin as well as its own width.
        pushPage();
        render();
      });
      wireChoice(m, "setText", (v) => setLook({ text: v }));
      wireChoice(m, "setCursor", (v) => setLook({ cursor: v }));
      wireChoice(m, "setCrop", (v) => savePrefs({ reports: { crop: v } }));
      wireChoice(m, "setPage", (v) => savePrefs({ reports: { pageSize: v } }));
      return;
    }

    if (settingsTab === "connection") {
      // The destinations themselves, not a button that goes looking for them.
      // Pressing one lands on its own credential step: the picker was a screen
      // whose whole job was to show this list.
      body.innerHTML = `
        <div class="dests">${catalog
          .map(
            (
              d,
            ) => `<button class="dest" type="button" data-kind="${esc(d.id)}"${dest.kind === d.id ? ' aria-current="true"' : ""}>
          <span class="mark"><img src="${destMark(d.id)}" alt=""></span>
          <span class="nm">${esc(d.name)}${dest.kind === d.id ? `<span class="fine left" id="destWhere"></span>` : ""}</span>
          <span class="go">${dest.kind === d.id ? (linked ? t("settingsChange") : t("dictateFinish")) : t("settingsConnect")}</span></button>`,
          )
          .join("")}</div>
        ${dest.kind ? "" : `<p class="fine left" id="destWhere"></p>`}
        ${connected ? `<div class="row2"><button class="btn-t del" type="button" data-act="disconnect">${t("settingsDisconnect")}</button></div>` : ""}
        ${linked ? switchRow("setAuto", t("settingsAutoSend", dest.name), t("panelReportTakesUnsent"), prefs.destinations.autoSend) : ""}
        ${docShapeHtml()}`;

      /** The row that was pressed, saying so while the next card is fetched. */
      const busyRow = (b) => {
        $$("[data-kind]", body).forEach((x) => (x.disabled = true));
        b.classList.add("busy");
        const go = $(".go", b);
        if (go) go.textContent = t("connectOpening");
      };

      $("#destWhere", m).textContent = linked
        ? t("settingsGoesTo", dest.name, destContainer) + (me?.email ? ` · ${me.email}` : "")
        : t("panelUnlinkedHint");
      $$("[data-kind]", body).forEach(
        (b) =>
          (b.onclick = async () => {
            // Choosing the one already connected is how its place is changed,
            // and `chooseDestination` leaves that one's credential alone.
            busyRow(b);
            await send({ type: "choose", kind: b.dataset.kind });
            // Left standing on purpose: `openConnect` takes away whatever
            // modal it finds, and what it finds is how it knows it is stepping
            // in for one rather than arriving. Removing it here first made it
            // arrive, with an entrance, over the card it had just replaced.
            openConnect();
          }),
      );
      const drop = $('[data-act="disconnect"]', m);
      drop?.addEventListener("click", () =>
        askFirst(body, {
          question: t("settingsDisconnectAsk", dest.name),
          yes: t("settingsDisconnect"),
          onYes: async () => {
            await send({ type: "disconnect" });
            m.remove();
            await refreshSettings();
            openSettings();
          },
        }),
      );
      wireSwitch(m, "setAuto", (on) => savePrefs({ destinations: { autoSend: on } }));
      wireDocShape(m);
      return;
    }

    if (settingsTab === "forget") {
      body.innerHTML = `
        <p class="fine left">${t("settingsForgetWhat")}</p>
        <button class="btn-t del" type="button" data-act="forget">${t("settingsForgetTitle")}</button>`;
      const forget = $('[data-act="forget"]', m);
      forget.onclick = () =>
        askFirst(body, {
          question: t("settingsForgetAsk"),
          yes: t("settingsForget"),
          onYes: async (row) => {
            const r = await send({ type: "forget-everything" });
            if (!r?.ok) {
              row.innerHTML = `<span class="grow">${esc(r?.error ? t("sayNothingRemoved", r.error) : t("sayNothingRemovedWhy"))}</span>`;
              return;
            }
            // Nothing is left to show, so the overlay goes with it.
            $(".box", m).innerHTML = `<h2>${t("settingsAllGone")}</h2>
            <p class="lede">${t("settingsForgotten")}</p>
            <button class="btn-p" type="button" data-act="done">${t("btnClose")}</button>`;
            $('[data-act="done"]', m).onclick = () => unmount();
          },
        });
      return;
    }
  }

  /**
   * Connecting a tool: pick, connect, choose a place. One card, three states,
   * closable at any of them without losing what was already saved.
   */
  async function openConnect() {
    const already = $(".modal");
    if (already?.dataset.kind === "first-run") return;
    // One card going and another growing in its place is two animations for
    // one thing — and what the reviewer is looking at is the same card showing
    // a different step. A card that replaces one already standing arrives
    // without the entrance.
    const swapping = !!already;
    already?.remove();
    const m = el(
      "div",
      `modal${swapping ? " swapped" : ""}`,
      `<div class="box"><button class="x" data-act="close" aria-label="${t("close")}">✕</button><div id="cBody"></div></div>`,
    );
    root.appendChild(m);
    // Every step of this flow is an answer from a service worker that may be
    // asleep, so each one lands some time after the press that asked for it —
    // and a step that lands after the reviewer has closed the flow used to
    // paint itself anyway, over whatever they had gone back to. Escape said
    // they were done with it.
    let shut = false;
    const close = () => {
      shut = true;
      m.remove();
      // Settings is what this was opened from, and it comes back whatever the
      // refresh did: `.then` alone meant a refresh that went wrong left the
      // reviewer looking at the page with nothing of Annot's open on it.
      refreshSettings().finally(() => openSettings());
    };
    asDialog(m, close);
    $('[data-act="close"]', m).onclick = close;

    const body = $("#cBody", m);
    let state = await send({ type: "settings" });

    /** The pressed row, saying so, until the step it opens has arrived. */
    const busy = (b) => {
      $$("[data-kind]", body).forEach((x) => (x.disabled = true));
      b.classList.add("busy");
      const go = $(".go", b);
      if (go) go.textContent = t("connectOpening");
    };

    const paint = async (known) => {
      if (shut) return;
      state = known || (await send({ type: "settings" }));
      if (shut || !m.isConnected) return;
      if (!state.kind) return paintPick();
      if (!state.connected) return paintConnect();
      paintPlace();
    };

    // 1. which tool
    function paintPick() {
      body.innerHTML = `<h2>${t("connectWhere")}</h2>
        <p class="lede">${t("connectWhy")}</p>
        <div class="dests">${state.catalog
          .map(
            (d) => `<button class="dest" type="button" data-kind="${esc(d.id)}">
          <span class="mark"><img src="${destMark(d.id)}" alt=""></span>
          <span class="nm">${esc(d.name)}</span>
          <span class="go">Connect</span></button>`,
          )
          .join("")}</div>`;
      $$("[data-kind]", body).forEach(
        (b) =>
          (b.onclick = async () => {
            // Two messages to a worker that may be asleep, and nothing on
            // screen between the press and the answer: the row looked dead for
            // as long as it took to wake up. It says what it is doing first,
            // and `choose` hands back the settings so the second ask is gone.
            busy(b);
            const r = await send({ type: "choose", kind: b.dataset.kind });
            paint(r?.settings);
          }),
      );
    }

    // 2. connect to it
    function paintConnect() {
      const oauth = state.authMethods.find((a) => a.id === "oauth");
      const pat = state.authMethods.find((a) => a.id === "pat");
      body.innerHTML = `<h2>Connect ${esc(state.name)}</h2>
        <p class="lede">${t("connectUnderYourName")}</p>
        ${oauth ? `<button class="btn-p" type="button" data-act="oauth"${oauth.ready === false ? " disabled" : ""}>${esc(oauth.label)}</button>` : ""}
        ${oauth?.note ? `<p class="fine">${esc(oauth.note)}</p>` : ""}
        ${pat && oauth ? `<button class="link" type="button" data-act="showPat">${esc(pat.link || t("settingsUseToken"))}</button>` : ""}
        <div id="patBox" class="${pat && !oauth ? "" : "hide"}">
          ${pat?.note ? `<p class="fine">${esc(pat.note)}</p>` : ""}
          ${
            pat
              ? `${
                  // How to get the thing this field is asking for. It was one
                  // paragraph under the box, which is where somebody looks
                  // after they are stuck rather than before — and for Notion
                  // half of it is a second job in another tab that nothing in
                  // Notion asks for, so the list of pages simply came back
                  // empty with no way to know why.
                  pat.steps?.length
                    ? `<ol class="steps">${pat.steps.map((x) => `<li>${esc(x)}</li>`).join("")}</ol>`
                    : ""
                }
          ${pat.where ? `<a class="btn-t wide" href="${esc(safeUrl(pat.where.url))}" target="_blank" rel="noopener noreferrer">${esc(pat.where.label)} ↗</a>` : ""}
          <label for="cToken">${esc(pat.field)}</label>
          <input type="password" id="cToken" autocomplete="off" placeholder="${esc(pat.placeholder || "")}">
          <button class="btn-t" type="button" data-act="pat" style="width:100%;margin-top:12px">${esc(pat.label)}</button>
          <p class="fine">${esc(pat.help || "")}</p>`
              : ""
          }
        </div>
        <p class="fine" id="cNote"></p>
        <button class="link" type="button" data-act="back">${t("connectAnotherTool")}</button>`;

      const note = $("#cNote", body);
      $('[data-act="showPat"]', body)?.addEventListener("click", (e) => {
        $("#patBox", body).classList.remove("hide");
        e.target.remove();
      });
      $('[data-act="back"]', body).onclick = async () => {
        await send({ type: "disconnect" });
        paint();
      };

      const attempt = async (button, label, message) => {
        const was = button.textContent;
        button.disabled = true;
        button.textContent = label;
        note.className = "fine";
        note.textContent = "";
        const r = await send(message);
        button.disabled = false;
        button.textContent = was;
        if (r?.ok) return paint();
        note.className = "fine warn";
        // The step stays put; only the explanation changes.
        note.textContent =
          r.code === "cancelled"
            ? t("sayNoProblem")
            : r.code === "app_approval"
              ? t("connectNeedsAdmin", state.name)
              : r.error;
      };
      $('[data-act="oauth"]', body)?.addEventListener("click", (e) =>
        attempt(e.target, t("statusWaiting"), { type: "connect", method: "oauth" }),
      );
      $('[data-act="pat"]', body)?.addEventListener("click", (e) => {
        const token = $("#cToken", body).value.trim();
        if (!token) return $("#cToken", body).focus();
        return attempt(e.target, t("statusChecking"), { type: "connect", method: "pat", token });
      });
    }

    // 3. where in it
    async function paintPlace() {
      const word = state.words?.container || t("destWordPlace");
      body.innerHTML = `<h2>${esc(t("connectWhich", word))}</h2>
        <p class="lede">${esc(t("connectAs", state.me?.email || state.me?.name || ""))}</p>
        <input type="text" id="cSearch" placeholder="${t("connectSearch", esc(word))}" autocomplete="off">
        <div class="list" id="cList"><p class="fine">${t("connectLoading")}</p></div>
        <p class="outcome hide" id="cOut"></p>
        <button class="btn-p" type="button" data-act="done" disabled>${t("btnDone")}</button>`;

      const done = $('[data-act="done"]', body);
      done.onclick = close;

      const r = await send({ type: "containers" });
      const list = $("#cList", body);
      if (!r?.ok) {
        list.innerHTML = `<p class="fine warn">${esc(r.error)}</p>`;
        return;
      }

      let chosen = state.container || null;
      const paintOut = () => {
        const out = $("#cOut", body);
        out.classList.toggle("hide", !chosen);
        done.disabled = !chosen;
        if (chosen)
          // The markup is the message's own; only the three substitutions come
          // from outside, and each of them is escaped before it goes in.
          out.innerHTML = t("connectWillAppear", esc(state.words?.item || "note"), esc(SITE), esc(chosen.name));
      };

      const paintList = () => {
        const q = $("#cSearch", body).value.trim().toLowerCase();
        const shown = q ? r.containers.filter((c) => c.name.toLowerCase().includes(q)) : r.containers;
        if (!r.containers.length) {
          const help = state.help?.noContainers;
          list.innerHTML = `<p class="fine">${esc(help?.text || t("errNowhereToSend"))}</p>
            ${help?.url ? `<a href="${esc(help.url)}" target="_blank" rel="noreferrer">${esc(help.linkLabel || t("historyOpen"))} ↗</a>` : ""}`;
          return;
        }
        list.innerHTML = shown.length
          ? shown
              .map(
                (c) =>
                  `<button class="opt" type="button" data-id="${esc(c.id)}" aria-pressed="${chosen?.id === c.id}">${esc(c.name)}</button>`,
              )
              .join("")
          : `<p class="fine">${esc(t("connectNoMatch", q))}</p>`;
        $$("[data-id]", list).forEach(
          (b) =>
            (b.onclick = async () => {
              chosen = r.containers.find((c) => c.id === b.dataset.id) || null;
              await send({ type: "pick-container", container: chosen });
              paintList();
              paintOut();
            }),
        );
      };
      $("#cSearch", body).addEventListener("input", paintList);
      paintList();
      paintOut();
    }

    paint();
  }

  /**
   * What background.js knows, taken whole. The destination is reset rather
   * than kept when there is none: Annot works with more than one tool, and after
   * disconnecting one the copy went on naming it.
   */
  function takeSettings(s, { first = false } = {}) {
    me = first ? s.me || null : s.me || me;
    linked = !!s.linked;
    connected = !!s.connected;
    destContainer = s.container?.name || "";
    if (s.prefs) prefs = s.prefs;
    if (s.providers) providers = s.providers;
    if (s.catalog) catalog = s.catalog;
    // `kind` comes with the name, because one thing in Settings is a property
    // of a particular destination rather than of destinations in general.
    dest = s.name ? { kind: s.kind, name: s.name, words: { ...NO_DEST.words, ...(s.words || {}) } } : { ...NO_DEST };
  }

  /** Re-reads what background.js knows and repaints. */
  async function refreshSettings() {
    const s = await send({ type: "settings" });
    // A service worker that woke too late, or a message nobody answered,
    // resolves with nothing at all — and reading a field off that threw,
    // which rejected this and took down whatever was waiting on it. What is
    // already known is better than that: this is a refresh, not a first read.
    if (s && s.ok !== false) takeSettings(s);
    card?.repaintMic?.();
    render();
  }

  /**
   * t("cardPointAt"): the next click on the page becomes this note's element.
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
    repointSaid = toast(t("repointAsk", numberOf(it)), { sticky: true });
    render();
  }

  function stopRepoint(quiet) {
    if (!repoint) return false;
    repoint = null;
    repointSaid?.remove();
    repointSaid = null;
    if (ui.hover) ui.hover.hidden = true;
    if (!quiet) toast(t("sayLeftWhereItWas"));
    return true;
  }

  function toggleMode() {
    if (card?.dirty?.()) return nudge(card);
    review = !review;
    // Browse is the page on its own, and that includes its own cursors.
    applyCursor();
    ui.hover.hidden = true;
    closeCard();
    // Browse has no hover to pick with, so a note waiting to be pointed at
    // something would wait for a click that can never come.
    if (!review) stopRepoint(true);
    // The mode carries the list: Annotate brings it, Browse takes it away.
    // Browse is the page on its own — nothing of Annot's over it and nothing
    // of Annot's beside it — and the list comes back with one press. What it
    // cost was that Settings and the history, which lived in the panel
    // header, were reachable from Annotate only; the gear is on the bar now,
    // which is on the page in both modes.
    togglePanel(review);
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
      if (next)
        old.remove(); // a repaint, not an opening: no animation
      else {
        old.classList.add("leaving");
        setTimeout(() => old.remove(), 240);
      }
    }
    // A note added at the same moment repaints the panel immediately, which
    // would throw the entrance away: the flag outlives the repaint.
    if (opening) {
      entering = true;
      setTimeout(() => {
        entering = false;
      }, 300);
    }
    if (panelOpen) renderPanel();
    paintBar(); // the bar moves over to make room for it
    // And so does the page: the panel stands beside it rather than over it.
    pushPage();
    // The page has reflowed under the markers, so they are drawn again on the
    // frame after it.
    requestAnimationFrame(() => {
      if (!root) return;
      renderMarkers();
      renderFrames();
      placeBar();
    });
  }
  // Capture, so the page cannot swallow Escape first. A mic that is listening
  // takes it before the composer does, and keeps it from travelling on.
  /**
   * The keys that reach the whole overlay. Everything here is one key with no
   * modifier, because a chord over somebody else's prototype is a chord that
   * prototype may already have — and because the reviewer's hands are on the
   * page, not on a menu bar.
   *
   * They are off while anything is being typed into, in the page or in the
   * overlay, and while a card, a dialog, a picture or the device dropdown is
   * up: each of those is its own context with its own Escape, and a letter
   * pressed inside one belongs to it.
   */
  const KEYS = [
    ["n", t("keyWrite")],
    ["l", t("keyList")],
    ["b", t("keyBrowse")],
    ["d", t("keyDevices")],
    ["r", t("keyReview")],
    ["?", t("keysThisCard")],
  ];
  const typingNow = () => {
    const here = [document.activeElement, root?.activeElement].filter(Boolean);
    return here.some(
      (n) =>
        n.isContentEditable || /^(input|textarea|select)$/i.test(n.tagName || "") || n.matches?.("[contenteditable]"),
    );
  };
  function loneKey(e) {
    if (e.altKey || e.ctrlKey || e.metaKey) return false;
    if (!root || orphaned()) return false;
    if (card || light || picks || $(".modal")) return false;
    if (typingNow()) return false;
    const key = e.key === "?" ? "?" : e.key.toLowerCase();
    if (!KEYS.some(([k]) => k === key)) return false;
    // Browse is the page on its own, so nothing of Annot's answers there —
    // except the way back, which is the same thing the bar's own switch is.
    if (!review && key !== "b") return false;
    e.preventDefault();
    e.stopPropagation();
    if (key === "n") {
      // The highlight is around what a click would take, so that is what this
      // takes. Nothing under the pointer, nothing to write on.
      if (!lastNode?.isConnected || ui.hover?.hidden) return toast(t("errPointFirst"));
      if (!me) return void askWhoIsReviewing();
      const r = lastNode.getBoundingClientRect();
      writeOn(lastNode, pointer || { x: r.left + r.width / 2, y: r.top + r.height / 2 });
    } else if (key === "l") togglePanel(!panelOpen);
    else if (key === "b") toggleMode();
    else if (key === "d") setViewport(wall ? "desktop" : "mobile");
    else if (key === "r") {
      if (preview) closePreview();
      else if (notes.length) openSheet();
    } else if (key === "?") openKeys();
    return true;
  }

  /** What the keys are. There is no menu bar to find them on. */
  function openKeys() {
    $(".modal")?.remove();
    const m = el(
      "div",
      "modal",
      `<div class="box"><button class="x" data-act="close" aria-label="${t("close")}">✕</button>
      <h2>${t("keysTitle")}</h2>
      <p class="lede">${t("keysHow")}</p>
      <div class="keys">${KEYS.map(([k, said]) => `<kbd>${esc(k)}</kbd><span>${esc(said)}</span>`).join("")}
        <kbd>Esc</kbd><span>${t("keysEscape")}</span>
        <kbd>/</kbd><span>${t("keysSearch")}</span></div>
      <p class="fine">${t("keysBrowserShortcut")}</p></div>`,
    );
    root.appendChild(m);
    $('[data-act="close"]', m).onclick = asDialog(m, () => m.remove());
  }

  function onKey(e) {
    if (loneKey(e)) return;
    if (e.key !== "Escape") return;
    if (orphaned()) return;
    // Whatever is on top answers first. A dialog handles its own Escape while
    // the focus is inside it; when it is not — the focus can be anywhere after
    // a click — this closes it rather than reaching past it to the wall.
    if (light) {
      e.stopPropagation();
      return closeLightbox();
    }
    const modal = $(".modal");
    if (modal) {
      if (root.activeElement && modal.contains(root.activeElement)) return;
      e.stopPropagation();
      modal.dismiss?.();
      return;
    }
    // A recording in progress is the thing Escape ends, not the card holding it.
    if (card?.stopVoice?.()) {
      e.stopPropagation();
      return;
    }
    // Escape belongs to the search box while the reviewer is in it: they are
    // looking at the list, and what is in the way is what they typed.
    const box = ui.panel && $("#q", ui.panel);
    if (box && root.activeElement === box && query) {
      e.stopPropagation();
      e.preventDefault();
      query = "";
      renderPanel();
      $("#q", ui.panel)?.focus({ preventScroll: true });
      return;
    }
    if (stopRepoint()) {
      e.stopPropagation();
      return;
    }
    // A menu is over whatever opened it — the sheet included — so it goes first.
    if ($(".pmenu") && closePanelMenu()) {
      e.stopPropagation();
      return;
    }
    // The preview is over the wall and everything under it, so it answers
    // before they do.
    if (preview) {
      e.stopPropagation();
      closePreview();
      return;
    }
    if (picks) {
      e.stopPropagation();
      return closePicks();
    }
    if (wall) {
      e.stopPropagation();
      setViewport("desktop");
      return;
    }
    if (card && closeNoteMenu(card)) {
      e.stopPropagation();
      return;
    }
    // A composer decides for itself what Escape means; a detail card just closes.
    if (card?.leave) {
      e.stopPropagation();
      card.leave();
      return;
    }
    if (card) return closeCard();
    // Nothing is open, and a bar is standing over the footer: what is in the
    // way is the selection, and Escape is what gets a selection out of the way.
    if (picked.size) {
      e.stopPropagation();
      picked.clear();
      renderPanel();
      return;
    }
    closeCard();
  }

  // ---------- hover + click ----------
  // What an element is called, remembered per element. Reading innerText is
  // what makes the browser lay the page out, and the pointer crosses the same
  // element hundreds of times on the way across it — so it is read once.
  // A WeakMap, so an element the page throws away takes its name with it.
  const named = new WeakMap();
  const describe = (n) => {
    const had = named.get(n);
    if (had !== undefined) return had;
    const said = describeNow(n);
    named.set(n, said);
    return said;
  };
  const describeNow = (n) => {
    if (n.tagName === "IFRAME") return t("wallEmbedded");
    const tag = n.tagName.toLowerCase();
    const txt = (n.innerText || n.alt || "").trim().replace(/\s+/g, " ");
    const name =
      {
        h1: t("elHeading"),
        h2: t("elHeading"),
        h3: t("elHeading"),
        h4: t("elHeading"),
        p: t("elParagraph"),
        button: t("elButton"),
        a: "Link",
        img: t("elImage"),
        svg: "Icon",
        nav: t("elNav"),
        header: t("elHeader"),
        footer: t("elFooter"),
        article: t("elCard"),
        section: t("elSection"),
        ul: t("elList"),
        li: t("elListItem"),
        input: t("elInput"),
        select: t("elSelect"),
        textarea: t("elTextArea"),
        label: t("elLabel"),
        span: t("elText"),
        div: t("elSection"),
        form: t("elForm"),
        table: t("elTable"),
      }[tag] || tag;
    return txt && txt.length < 32 && !/^(div|section|article|nav|ul|footer|header|form|table)$/.test(tag)
      ? `${name} “${txt}”`
      : name;
  };
  // Anchoring is anchor.js, loaded before this file.
  const { textOf, selectorFor, clicked, nodeFor, findByText, ANCHOR_WHY } = AnnotAnchor;
  function pick(x, y) {
    // The highlight has pointer-events: none, so it is not in the way of the
    // hit test and does not have to be hidden for one. Hiding it here cost a
    // style write and a recalculation on every single mouse move.
    let n = document.elementFromPoint(x, y);
    if (!n || inHost(n) || n === document.documentElement || n === document.body) return null;
    while (
      n.parentElement &&
      n.parentElement !== document.body &&
      /^(span|small|i|b|strong|em|svg|path|li)$/i.test(n.tagName) &&
      !/^(div|section|article)$/i.test(n.parentElement.tagName)
    )
      n = n.parentElement;
    return n;
  }
  /**
   * The pointer moves far more often than the screen is drawn, and what the
   * highlight does is a drawing. So a move records where the pointer is and
   * asks for one frame; the frame does the work, once, for wherever the
   * pointer ended up.
   *
   * Inside that frame there is exactly one hit test and one box read, and both
   * are skipped when the pointer is still over the element it was over last
   * time and nothing has scrolled — which, moving across a paragraph, is most
   * frames. On a three-thousand-node page this was three layout reads and a
   * style write per mouse move, and a mouse move is not rare.
   */
  let pointer = null,
    framed = 0,
    lastNode = null,
    lastAt = "";
  function onMove(e) {
    if (orphaned()) return;
    if (!root || !review || card || inHost(e.target)) {
      if (ui.hover) ui.hover.hidden = true;
      return;
    }
    pointer = { x: e.clientX, y: e.clientY };
    if (!framed) framed = requestAnimationFrame(paintHover);
  }

  function paintHover() {
    framed = 0;
    if (!pointer || !root || !review || card) return;
    // No zoom read here: it is watched rather than asked for, because asking
    // is a style recalculation of the whole page.
    holdScale();
    const n = pick(pointer.x, pointer.y);
    if (!n) return;
    const r = n.getBoundingClientRect();
    const at = `${n === lastNode}|${Math.round(r.left)},${Math.round(r.top)},${Math.round(r.width)},${Math.round(r.height)}`;
    if (!ui.hover.hidden && at === lastAt) return; // nothing has moved
    lastNode = n;
    lastAt = at;
    // Put it where it goes *before* showing it. A highlight coming back after
    // being away must not fly in from the last thing it was on, and moving it
    // while it is not being rendered is what makes that free — it used to need
    // a class that turned the transition off and a frame later to turn it back
    // on, which is a frame where the class could be read as the answer.
    const wasHidden = ui.hover.hidden;
    ui.hover.style.left = r.left + scrollX - 2 + "px";
    ui.hover.style.top = r.top + scrollY - 2 + "px";
    ui.hover.style.width = r.width + 4 + "px";
    ui.hover.style.height = r.height + 4 + "px";
    if (wasHidden) ui.hover.hidden = false;
    ui.hover.classList.toggle("low", r.top < 30);
    $(".tag", ui.hover).textContent = t("hoverClickToAdd", describe(n));
  }
  /**
   * Some pages stop every event at the document, in the capture phase, to
   * drive their own menus or drags. Capture reaches the document long before
   * it reaches anything inside the overlay, so Annot's own buttons never hear
   * the click: the highlight still follows the pointer and the composer still
   * opens — Annot's document listener runs either way, because stopPropagation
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
  let clickSeq = 0,
    clickLanded = 0;
  function relayClick(e, consumed) {
    // A click Annot has already acted on in the capture phase — the one that
    // closes the device dropdown, say — is not a click that went missing. It
    // did its job on the way past, and sending it on again would press
    // whatever the thing it closed was covering.
    if (e.annotRelayed || consumed) return;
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
        bubbles: true,
        composed: false,
        cancelable: true,
        clientX: e.clientX,
        clientY: e.clientY,
        button: e.button,
      });
      again.annotRelayed = true;
      // A synthetic click carries out no default action, so a field it landed
      // in has to be focused by hand or there would be nowhere to type.
      if (at.matches("input, textarea, select, [contenteditable]")) at.focus({ preventScroll: true });
      at.dispatchEvent(again);
    }, 0);
  }

  function onClick(e) {
    if (orphaned()) return;
    // The release at the end of a drag is not a click.
    if (Date.now() - draggedAt < RIDE) {
      draggedAt = 0;
      return;
    }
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
    e.preventDefault();
    e.stopPropagation();
    // A written composer keeps the click: closing it here is how a note that
    // took a minute to write used to vanish.
    if (card?.dirty?.()) return nudge(card);
    if (card) closeCard();
    if (!me) return askWhoIsReviewing();
    const n = pick(e.clientX, e.clientY);
    if (!n) return;
    const r = n.getBoundingClientRect();
    if (repoint) return void pointHere(n, e, r);
    writeOn(n, { x: e.clientX, y: e.clientY });
  }

  /**
   * Write a note on one element, from a point on it. A click is one way to
   * get here and the keyboard is the other: `n` writes on whatever the
   * highlight is around, which is the same thing the click would have taken.
   */
  function writeOn(n, at) {
    const r = n.getBoundingClientRect();
    // Describing what was clicked must never cost the reviewer the click: a
    // page can put an element anywhere, including outside the body.
    let element = "Section",
      selector = "",
      tag = "",
      anchorText = "";
    try {
      element = describe(n);
      selector = selectorFor(n);
      tag = n.tagName.toLowerCase();
      anchorText = textOf(n);
    } catch {
      /* keep the fallbacks */
    }
    openComposer({
      element,
      selector,
      tag,
      anchorText,
      // A content script only runs in the top frame, so nothing inside an
      // embedded page can be hovered, clicked or photographed from here.
      embedded: n.tagName === "IFRAME" ? n.src || "" : null,
      node: n,
      rectNow: () => {
        const b = n.getBoundingClientRect();
        return { rect: { x: b.left, y: b.top, w: b.width, h: b.height } };
      },
      ensureVisible: () => {
        const back = keepScroll(n);
        const b = n.getBoundingClientRect();
        if (b.top < 0 || b.bottom > innerHeight || b.left < 0 || b.right > innerWidth)
          n.scrollIntoView({ block: "center", inline: "nearest", behavior: "instant" });
        return back;
      },
      rel_x: (at.x - r.left) / (r.width || 1),
      rel_y: (at.y - r.top) / (r.height || 1),
      abs_x: at.x + scrollX,
      abs_y: at.y + scrollY,
      client: { x: at.x, y: at.y },
      // The box it had, so a reload can tell this copy from the other four.
      abs_w: r.width,
      abs_h: r.height,
      // Where this was written. A prototype can route away mid-sentence.
      page_url: location.href,
      page_title: document.title,
      rect: { x: r.left, y: r.top, w: r.width, h: r.height },
      meta: {
        browser: navigator.userAgent.match(/(Chrome|Edg|Firefox|Safari)\/[\d.]+/)?.[0] || "browser",
        viewport: viewportLabel(),
      },
    });
  }

  /**
   * Where a note's marker goes. `exact` is false when the element it was
   * written on is not on this screen any more and the marker is falling back
   * to the coordinates it was written at — which is a guess, and says so.
   */
  /**
   * Everything that can scroll between `n` and the top, remembered so it can be
   * put back.
   *
   * `scrollIntoView` moves whichever ancestor actually scrolls, which on an app
   * shell is a pane and not the window — and the old restore was a single
   * `scrollTo(keptX, keptY)` on a window that had never moved. So Annot took
   * its picture and left the reviewer's page scrolled somewhere they had not
   * put it, with no way back but their own scrollbar.
   */
  function keepScroll(n) {
    const kept = [];
    const top = n.ownerDocument?.documentElement;
    for (let e = n; e && e !== top; e = e.parentElement) {
      if (e.scrollHeight > e.clientHeight || e.scrollWidth > e.clientWidth)
        kept.push({ e, top: e.scrollTop, left: e.scrollLeft });
    }
    const view = n.ownerDocument?.defaultView || window;
    const page = { x: view.scrollX, y: view.scrollY };
    return () => {
      // Outermost first: putting a pane back before the thing holding it can
      // leave the pane clamped against a length it no longer has.
      for (const k of kept.reverse()) {
        k.e.scrollTop = k.top;
        k.e.scrollLeft = k.left;
      }
      view.scrollTo(page.x, page.y);
    };
  }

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
      try {
        doc = $("iframe", figure)?.contentDocument;
      } catch {
        doc = null;
      }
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
      return {
        x: r.left + scrollX + r.width * it.rel_x,
        y: r.top + scrollY + r.height * it.rel_y,
        exact: how === "selector",
        how,
      };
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
    root.appendChild(c);
    card = c;
    if (fixed) {
      // Over a device frame: the point is on screen, not in the page.
      c.classList.add("fixed");
      const w = 340,
        h = c.offsetHeight || 320;
      c.style.left = Math.max(12, Math.min(innerWidth - w - 12, x + 18)) + "px";
      c.style.top = Math.max(12, Math.min(innerHeight - h - 12, y + 18)) + "px";
      return;
    }
    const w = 340,
      h = c.offsetHeight || 320,
      right = panelWidth();
    let left = x + 18,
      top = y + 18;
    if (left - scrollX + w > innerWidth - right - 12) left = x - w - 18;
    if (top - scrollY + h > innerHeight - 12) top = Math.max(y - h - 18, scrollY + 8);
    c.style.left = Math.max(scrollX + 8, left) + "px";
    c.style.top = top + "px";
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
    const box = el(
      "div",
      "lightbox",
      `
      <div class="lb-top">
        <span class="lb-cap"></span>
        <div class="lb-tools">
          <button class="lb-b" type="button" data-act="prev" aria-label="${t("lightboxPrev")}">‹</button>
          <button class="lb-b" type="button" data-act="next" aria-label="${t("lightboxNext")}">›</button>
          <button class="lb-b lb-x" type="button" data-act="close" aria-label="${t("close")}">${`<i class="glyph" style="--glyph:url(${iconUrl("close")})"></i>`}</button>
        </div>
      </div>
      <div class="lb-stage"><img alt=""></div>
      <div class="lb-foot">
        <div class="lb-zoom">
          <button class="lb-b" type="button" data-act="out" aria-label="${t("lightboxSmaller")}">−</button>
          <span class="lb-lvl" aria-live="polite">2×</span>
          <button class="lb-b" type="button" data-act="in" aria-label="${t("lightboxBigger")}">+</button>
        </div>
      </div>`,
    );
    box.setAttribute("role", "dialog");
    box.setAttribute("aria-modal", "true");
    box.setAttribute("aria-label", title || t("shotOne"));
    // The picture is not a control, so pressing it sends the focus out of the
    // dialog and the arrows and +/- stop working. It comes straight back.
    box.tabIndex = -1;

    const img = $("img", box),
      cap = $(".lb-cap", box);
    const many = pictures.length > 1;
    $$('[data-act="prev"],[data-act="next"]', box).forEach((b) => {
      b.hidden = !many;
    });

    // A picture opens at the size it was on the reviewer's screen, and the −
    // and + under it step from there. It opened at 2× for a few builds, on
    // the reading that a picture is opened to be looked at — and what that
    // actually did was open a screenshot of a whole window twice as wide as
    // the window, so the first thing anyone saw was a corner of it and the
    // first thing they did was zoom out. 1× is the thing itself; magnifying
    // is what the + is for. There is still no "fit" and no "actual size":
    // both are words for a picture you have to do something to before you can
    // read it.
    const LEVELS = [1, 1.5, 2, 3, 4];
    const START = LEVELS.indexOf(1);
    const level = $(".lb-lvl", box);
    let lv = START;

    const paintLevel = () => {
      const times = LEVELS[lv];
      // How wide it was on the reviewer's screen. A note from before 0.6.0
      // recorded no scale, so it is 1 and nothing about it changes.
      const scale = Number(pictures[at]?.scale) || 1;
      if (img.naturalWidth) {
        img.style.width = `${Math.round((img.naturalWidth / scale) * times)}px`;
        img.style.height = "auto";
      }
      level.textContent = `${times}×`;
      img.style.cursor = lv === LEVELS.length - 1 ? "zoom-out" : "zoom-in";
      $('[data-act="out"]', box).disabled = lv === 0;
      $('[data-act="in"]', box).disabled = lv === LEVELS.length - 1;
    };
    const setLevel = (next) => {
      lv = Math.max(0, Math.min(LEVELS.length - 1, next));
      paintLevel();
    };

    const show = () => {
      const p = pictures[at];
      img.src = p.src;
      cap.textContent = [title, many ? p.cap : "", p.at ? when(p.at) : ""].filter(Boolean).join(" · ");
    };
    const step = (n) => {
      at = (at + n + pictures.length) % pictures.length;
      show();
    };
    // The level is kept across pictures, and a new one's own size is what it
    // is multiplied by — which is only known once it has loaded.
    img.onload = paintLevel;
    show();

    $('[data-act="in"]', box).onclick = () => setLevel(lv + 1);
    $('[data-act="out"]', box).onclick = () => setLevel(lv - 1);
    // Pressing the picture walks up and round again, which is what a cursor
    // that says zoom-in has always meant.
    img.onclick = (e) => {
      e.stopPropagation();
      setLevel(lv === LEVELS.length - 1 ? 0 : lv + 1);
      if (!root.activeElement || !box.contains(root.activeElement)) box.focus({ preventScroll: true });
    };
    paintLevel();
    $('[data-act="close"]', box).onclick = closeLightbox;
    $('[data-act="prev"]', box).onclick = () => step(-1);
    $('[data-act="next"]', box).onclick = () => step(1);
    // Anywhere off the picture closes it, the way a lightbox always has —
    // and the two rows of controls are not "off the picture".
    box.onclick = (e) => {
      if (!e.target.closest(".lb-top, .lb-foot")) closeLightbox();
    };
    box.addEventListener("keydown", (e) => {
      e.stopPropagation();
      if (e.key === "Escape") closeLightbox();
      if (many && e.key === "ArrowLeft") step(-1);
      if (many && e.key === "ArrowRight") step(1);
      if (e.key === "+" || e.key === "=") setLevel(lv + 1);
      if (e.key === "-" || e.key === "_") setLevel(lv - 1);
      if (e.key === "0") setLevel(START);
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
    if (which instanceof Element && which !== card) {
      which.stopVoice?.();
      which.remove();
      which.marker?.remove();
      return;
    }
    card?.stopVoice?.();
    closeLightbox();
    card?.remove();
    card = null;
    ghost?.remove();
    ghost = null;
    resumeTour();
  }

  /** Draws attention back to the card the reviewer forgot they were writing. */
  function nudge(c) {
    c.classList.remove("nudge");
    void c.offsetWidth; // restart the animation
    c.classList.add("nudge");
    toast(t("errFinishFirst"));
    $("#t", c).focus();
  }

  /**
   * The bargain every destructive step in the overlay makes: say what will be
   * lost, and offer both answers. Used by the composer, the editor, Disconnect
   * and t("settingsForget").
   */
  function askFirst(where, { question, yes, no = t("composeCancel"), before = null, onYes }) {
    if ($(".discard", where)) return null;
    const row = el(
      "div",
      "discard",
      `<span class="grow">${esc(question)}</span>
      <div class="row2"><button class="btn-t del" type="button" data-act="drop">${esc(yes)}</button>
        <button class="btn-t" type="button" data-act="stay">${esc(no)}</button></div>`,
    );
    if (before) before.before(row);
    else where.append(row);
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
    try {
      field.setSelectionRange(end, end);
    } catch {
      /* a field can refuse a range */
    }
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

    /**
     * What has been picked, over the field.
     *
     * The label comes first and the priority after it: a label is what the
     * annotation *is* and the priority is a judgment about it, and the run
     * used to read "⚑ Nice   # Bug", which puts the judgment before the
     * thing. The five labels Annot ships with carry their own picture, the
     * way they do on a row.
     *
     * Each one is the control that set it. They were plain text, so the only
     * way to change a label was to find the small icon in the toolbar that
     * had opened the menu — the reviewer is looking at the word, and the word
     * is what they press.
     */
    const paint = () => {
      const bits = [
        ...c.picked.labels.map((l) => {
          const pic = labelIcon(l);
          return `<button type="button" class="tag" data-tag="labels" title="${t("composeLabels")}">${
            pic ? `<img src="${esc(iconUrl(pic))}" alt="">` : ""
          }<span>${esc(l)}</span></button>`;
        }),
        ...(c.picked.priority
          ? [
              `<button type="button" class="tag" data-tag="priority" title="${t("composePriority")}"><i class="glyph" style="--glyph:url(${iconUrl("flag-02")})"></i><span>${esc(priorityName(c.picked.priority))}</span></button>`,
            ]
          : []),
      ];
      tags.hidden = !bits.length;
      tags.innerHTML = bits.join("");
      $$("[data-tag]", tags).forEach(
        (b) => (b.onclick = () => open($(`[data-act="${b.dataset.tag}"]`, c), b.dataset.tag)),
      );
      $('[data-act="labels"]', c).setAttribute("aria-pressed", String(!!c.picked.labels.length));
      $('[data-act="priority"]', c).setAttribute("aria-pressed", String(!!c.picked.priority));
    };

    const open = (anchor, kind) => {
      const already = $(".note-menu", c);
      already?.remove();
      if (already?.dataset.kind === kind) return anchor.setAttribute("aria-expanded", "false");

      // A line written before is not a thing that is on or off: it is put in
      // and then it is the reviewer's to edit, so its rows are plain buttons.
      if (kind === "again") {
        const menu = el(
          "div",
          "note-menu wide",
          snippets()
            .map(
              (line) =>
                `<button type="button" class="opt line" data-line="${esc(line)}"><span>${esc(line)}</span></button>`,
            )
            .join(""),
        );
        menu.dataset.kind = kind;
        c.appendChild(menu);
        anchor.setAttribute("aria-expanded", "true");
        $$("[data-line]", menu).forEach(
          (b) =>
            (b.onclick = () => {
              putIn($("#t", c), b.dataset.line);
              closeNoteMenu(c);
            }),
        );
        return;
      }
      const rows =
        kind === "labels"
          ? labels().map((l) => ({ value: l, name: l, on: c.picked.labels.includes(l) }))
          : priorities().map((p) => ({ value: p.id, name: p.name, on: c.picked.priority === p.id }));
      const menu = el(
        "div",
        "note-menu",
        rows
          .map(
            (
              r,
            ) => `<button type="button" class="opt" ${kind === "labels" ? "data-l" : "data-p"}="${esc(r.value)}" role="checkbox" aria-checked="${r.on}">
        <span class="box" aria-hidden="true">✓</span><span>${esc(r.name)}</span></button>`,
          )
          .join(""),
      );
      menu.dataset.kind = kind;
      c.appendChild(menu); // over the card, not clipped inside its white body
      anchor.setAttribute("aria-expanded", "true");

      $$("[data-l],[data-p]", menu).forEach(
        (b) =>
          (b.onclick = () => {
            if (kind === "labels") {
              const l = b.dataset.l;
              c.picked.labels = c.picked.labels.includes(l)
                ? c.picked.labels.filter((x) => x !== l)
                : [...c.picked.labels, l];
            } else {
              const p = b.dataset.p;
              c.picked.priority = c.picked.priority === p ? null : p;
              $$("[data-p]", menu).forEach((other) => other.setAttribute("aria-checked", "false"));
            }
            b.setAttribute(
              "aria-checked",
              String(kind === "labels" ? c.picked.labels.includes(b.dataset.l) : c.picked.priority === b.dataset.p),
            );
            paint();
          }),
      );
    };

    // After `open`, because a tag is a way into it.
    paint();

    $('[data-act="labels"]', c).onclick = (e) => open(e.currentTarget, "labels");
    $('[data-act="priority"]', c).onclick = (e) => open(e.currentTarget, "priority");
    $('[data-act="again"]', c)?.addEventListener("click", (e) => open(e.currentTarget, "again"));
    // Anywhere else in the card closes whichever is open — and a tag is not
    // anywhere else: it opens the menu the toolbar icon beside it opens, and
    // without it here the same click closed it again on the way out.
    c.addEventListener("click", (e) => {
      if (e.target.closest(".note-menu, [data-tag], [data-act='labels'], [data-act='priority'], [data-act='again']"))
        return;
      closeNoteMenu(c);
    });
  }

  /**
   * The grip moves the card. A composer lands next to what was clicked, which
   * is sometimes exactly what it needs to be looked at — so it can be pushed
   * out of the way without losing what is written in it.
   */
  // When the last drag let go. The click that follows a drag is not a click
  // on the page, and this is how the page's own handler knows — a *when*
  // rather than a flag cleared by a timer, because the click and the timer are
  // two tasks and on a loaded machine the timer went first: the card was then
  // dragged, let go, and closed by its own release. Nothing can get stuck
  // either, which a flag cleared by the next click could.
  let draggedAt = 0;
  const RIDE = 300; // how long after a drag a click still belongs to it

  function wireGrip(c) {
    const grip = $(".note-grip", c);
    if (!grip) return;
    grip.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      e.stopPropagation();
      const box = c.getBoundingClientRect();
      const fixed = c.classList.contains("fixed");
      const from = {
        x: e.clientX,
        y: e.clientY,
        left: parseFloat(c.style.left) || 0,
        top: parseFloat(c.style.top) || 0,
      };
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
        draggedAt = Date.now();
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
        <button class="note-grip" type="button" data-act="move" aria-label="${t("composeMove")}" title="${t("composeGrip")}${element ? ` · ${t("composeGripOn", esc(element))}` : ""}"></button>
        <button class="note-x" data-act="cancel" aria-label="${t("close")}">${icon("close")}</button>
      </div>
      <div class="note-tags" id="noteTags" hidden></div>
      <div class="note-field" id="tField">
        <textarea id="t" placeholder="${t("composePlaceholder")}" maxlength="600"></textarea>
      </div>
      <div class="ref-shelf" id="refShelf" hidden></div>
      <div class="microw"><span class="fine" id="micNote" role="status" aria-live="polite"></span></div>
      ${tidy ? `<div class="tidy" id="tidyRow"></div>` : ""}
      <p class="err" id="cardErr"></p>
      ${embedded === null || embedded === undefined ? "" : `<p class="note-embed">Annot cannot see inside an embedded page: this annotation is about the frame itself.${safeUrl(embedded) ? ` <a href="${esc(safeUrl(embedded))}" target="_blank" rel="noopener noreferrer">${t("embedOwnTab")}</a>.` : ""}</p>`}
      <div class="note-tools">
        <div class="note-icons">
          <button class="tool" type="button" data-act="labels" aria-label="${t("composeLabels")}" title="${t("composeLabels")}" aria-expanded="false">${icon("label-important")}</button>
          <button class="tool" type="button" data-act="priority" aria-label="${t("composePriority")}" title="${t("composePriority")}" aria-expanded="false">${icon("flag-02")}</button>
          ${again && snippets().length ? `<button class="tool" type="button" data-act="again" aria-label="${t("shotPasted")}" title="${t("shotPasted")}" aria-expanded="false">${icon("arrow-turn-backward")}</button>` : ""}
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
    for (let i = notes.length - 1; i >= 0 && seen.length < 8; i -= 1) {
      const line = (notes[i].title || "").trim();
      if (line && !seen.includes(line)) seen.push(line);
    }
    return seen;
  }

  /**
   * What a new note starts as: the last note's labels, because a run of notes
   * about one thing is filed the same way — and, before there is a last note,
   * whatever the reviewer set as their own default label.
   *
   * Never a priority. One was offered for a few builds, on the reading that a
   * reviewer working a backlog of "Should" should not have to say so forty
   * times — and what it actually did was put a judgment on notes nobody had
   * judged. It is stickier than it looks, too: it lives in `sync`, so it
   * follows the reviewer between machines and survives reinstalling the
   * extension, and an annotation that arrives already marked says nothing
   * about where the mark came from. `prefs.compose.priority` is left in
   * storage and ignored, like `prefs.speech`.
   */
  function startingPick() {
    const last = notes[notes.length - 1];
    const start = prefs.compose || {};
    const fallback = start.label && labels().includes(start.label) ? [start.label] : [];
    return { labels: last ? [...last.labels] : fallback, priority: null };
  }

  /**
   * A picture the reviewer pasted into a note: a design it should have looked
   * like, a screenshot from somewhere else. Scaled down and re-encoded, so
   * what goes into storage is a reference and not a 12-megapixel phone photo.
   */
  function shrinkPasted(file, max = 1400) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error(t("errPasteRead")));
      reader.onload = () => {
        const img = new Image();
        img.onerror = () => reject(new Error(t("errNotPicture")));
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
    const field = $("#" + fieldId, c),
      shelf = $("#refShelf", c),
      note = $("#micNote", c);
    const paint = () => {
      shelf.hidden = !c.picked.ref;
      shelf.innerHTML = c.picked.ref
        ? `<img src="${esc(safeShot(c.picked.ref))}" alt="${t("cardPastedRef")}"><button type="button" class="x" data-act="drop-ref" aria-label="${t("cardRemovePicture")}" title="${t("cardRemovePicture")}">✕</button>`
        : "";
      $('[data-act="drop-ref"]', shelf)?.addEventListener("click", () => {
        c.picked.ref = null;
        paint();
      });
    };
    paint();
    field.addEventListener("paste", async (e) => {
      const file = [...(e.clipboardData?.items || [])].find((i) => i.type.startsWith("image/"))?.getAsFile();
      if (!file) return; // pasted text is text
      e.preventDefault();
      try {
        c.picked.ref = await shrinkPasted(file);
        note.className = "fine";
        note.textContent = t("sayPictureAdded");
        paint();
      } catch (err) {
        note.className = "fine warn";
        note.textContent = err.message;
      }
    });
  }

  /**
   * The click that finishes t("cardPointAt"). Everything that says where the note
   * belongs is rewritten; everything that is a record of when it was written —
   * the words, the picture, who wrote it — is left alone.
   */
  async function pointHere(n, e, r, doc = document) {
    const it = notes.find((x) => x.id === repoint);
    stopRepoint(true);
    if (!it) return;
    let element = it.element,
      selector = it.selector,
      tag = it.tag,
      anchorText = it.anchorText;
    try {
      element = describe(n);
      selector = selectorFor(n, doc);
      tag = n.tagName.toLowerCase();
      anchorText = textOf(n);
    } catch {
      /* keep what the note had */
    }
    // Everything here is the clicked document's own: a note on a device is
    // pointed at something inside that phone, and the page behind the wall is
    // neither where it is nor what it says it is on.
    const view = doc.defaultView || window;
    const at = {
      element,
      selector,
      tag,
      anchorText,
      rel_x: (e.clientX - r.left) / (r.width || 1),
      rel_y: (e.clientY - r.top) / (r.height || 1),
      abs_x: e.clientX + view.scrollX,
      abs_y: e.clientY + view.scrollY,
      page_url: doc.location.href,
      page_title: doc.title,
      edited: Date.now(),
    };
    await commit(editing(it.id, (note) => ({ ...note, ...at })));
    render();
    const now = current(it);
    if (now) openDetail(now);
    toast(t("repointDone", numberOf(now || it), element));
  }

  function openComposer(d) {
    closeCard();
    ui.hover.hidden = true;
    ghost = el("div", "marker active", String(notes.length + 1));
    ghost.style.left = d.abs_x + "px";
    ghost.style.top = d.abs_y + "px";
    if (d.fixed) ghost.hidden = true; // its page position is behind the wall
    ui.layer.appendChild(ghost);
    const mine = ghost;
    const c = el(
      "div",
      "card compose",
      noteCard({
        element: d.element,
        embedded: d.embedded,
        action: { act: "add", label: t("composeAdd") },
        again: true,
      }),
    );
    c.marker = mine;
    // What was carried over from the last note is not work the reviewer would
    // miss, so an empty composer still closes without asking; changing it, or
    // pasting a picture, is work like anything else. A recording in flight is
    // too: without that, a route change closes the card and a click on Add
    // saves the note without the words being spoken into it.
    const started = startingPick();
    c.picked = { ...started, ref: null };
    c.dirty = () =>
      !!(
        $("#t", c).value.trim() ||
        c.picked.ref ||
        c.voiceBusy?.() ||
        c.picked.labels.join("|") !== started.labels.join("|") ||
        c.picked.priority !== started.priority
      );
    wireMic(c, "t");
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
    $$('[data-act="cancel"]', c).forEach((b) => (b.onclick = () => leave()));
    // Escape and ✕ on an empty composer close it. On a written one they ask,
    // because a note takes a minute to write and a keystroke to lose.
    c.leave = leave;
    function leave() {
      if (!c.dirty()) return closeCard();
      askFirst(c, {
        question: t("composeDiscard"),
        yes: t("composeDiscardYes"),
        no: t("composeKeepWriting"),
        before: $(".note-tools", c),
        onYes: () => closeCard(),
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
        $("#cardErr", c).textContent = t("composeNeedsWords");
        $("#t", c).focus();
        return;
      }
      $("#cardErr", c).textContent = "";
      // From here it is on its way to being a note, so it no longer counts as
      // unsaved work: the capture hides the card, and a click during it must
      // not be met with "add this note or cancel it first".
      c.dirty = () => false;
      const btn = $('[data-act="add"]', c);
      btn.disabled = true;
      btn.textContent = t("statusCapturing");
      // These two stay hidden for the rest of the flow — the card is on its
      // way out and the ghost is about to become a real marker — so they are
      // hidden here rather than only for the length of the capture.
      c.style.visibility = "hidden";
      mine.style.visibility = "hidden";
      const taken = await withOverlayHidden(() => screenshot(d), { keepWall: !!d.device }).catch(() => null);
      const shot = taken?.url || null;
      const note = {
        id: "n-" + Date.now().toString(36),
        title,
        desc,
        labels: c.picked.labels.slice(),
        priority: c.picked.priority,
        ref: c.picked.ref || null,
        element: d.element,
        selector: d.selector,
        tag: d.tag || null,
        anchorText: d.anchorText || "",
        rel_x: d.rel_x,
        rel_y: d.rel_y,
        abs_x: d.abs_x,
        abs_y: d.abs_y,
        abs_w: d.abs_w ?? null,
        abs_h: d.abs_h ?? null,
        screenshot: shot,
        shotScale: taken?.scale || 1,
        meta: d.meta,
        page_url: d.page_url || location.href,
        page_title: d.page_title || document.title,
        device: d.device || null,
        author_name: me.name,
        author_avatar: me.avatar || null,
        created: Date.now(),
        sent: null,
      };
      // The marker goes on the element that was clicked, not on whatever the
      // selector finds first — on a page that repeats a screen those differ.
      if (d.node) clicked.set(note.id, new WeakRef(d.node));
      hint = null;
      tourDid("write");
      const first = !notes.length;
      await commit((list) => [...list, note]);
      closeCard(c);
      togglePanel(true);
      render();
      if (!shot) warn(t("errAddedNoShot"));
      else if (first) hintOnce("firstNote", HINTS.firstNote());
      else toast(linked ? t("sayAddedSend") : t("sayAddedReport"));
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
    // itself is worse than no Tidy. Which is also why it follows the switch
    // in Settings rather than the key alone — off there means off here.
    if (!row || !uses("tidy")) return;
    row.innerHTML = `<button class="btn-t" type="button" data-act="tidy">${t("btnTidy")}</button><span class="fine" id="tidyNote"></span>`;
    const note = $("#tidyNote", c);
    const field = $("#" + fieldId, c);

    const button = $('[data-act="tidy"]', c);
    button.onclick = async () => {
      const text = field.value.trim();
      if (!text) {
        field.focus();
        return;
      }
      button.disabled = true;
      note.className = "fine";
      note.textContent = t("statusTidying");

      let r;
      // finally, so a button can never be left disabled by a failed call.
      try {
        r = await send({ type: "ai-rewrite", kind: "tidy", text });
      } catch (err) {
        r = { ok: false, error: err.message };
      } finally {
        button.disabled = false;
      }
      if (!r?.ok) {
        note.className = "fine warn";
        note.textContent = r.error;
        return;
      }
      note.textContent = "";

      // Shown, not applied. The reviewer keeps whichever they prefer.
      const offer = el(
        "div",
        "offer",
        `<p class="was">${esc(r.text)}</p>
        <div class="row2"><button class="btn-p" type="button" data-act="take">${t("useThis")}</button><button class="btn-t" type="button" data-act="keep">${t("keepMine")}</button></div>`,
      );
      row.after(offer);
      $('[data-act="take"]', offer).onclick = () => {
        field.value = r.text;
        offer.remove();
      };
      $('[data-act="keep"]', offer).onclick = () => offer.remove();
    };
  }

  /**
   * The mic under a note, which is two different things depending on what the
   * reviewer has given Annot.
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
  function wireMic(c, fieldId = "d") {
    const field = $("#" + fieldId, c);
    const note = $("#micNote", c);
    const tools = $(".note-tools", c);
    const wrap = $("#" + fieldId + t("elField"), c);
    if (!field || !note) return;
    // No mic unless there is a mic. Without a key that can hear, the button
    // recorded nothing and only ever said which keys start the machine's own
    // dictation — which reads as a recorder that does nothing, and was the
    // first thing anyone tried and reported broken. Dictation into the field
    // still works: it is the operating system's, and it needs no button of
    // ours. Settings → Writing help is where the mic comes from.
    if (!micRecords()) return;

    // The mic, and the five bars that stand in its place while it records.
    // A recorder that only says "on" is a recorder you cannot tell is hearing
    // you: the bars answer the voice itself, from the level the offscreen
    // document measures on the stream it is recording.
    const BARS = 5;
    const mic = el(
      "button",
      "mic tool",
      `<i class="glyph" style="--glyph:url(${iconUrl("mic-01")})"></i>` +
        `<span class="wave" aria-hidden="true">${`<i></i>`.repeat(BARS)}</span>`,
    );
    const bars = $$(".wave i", mic);
    // Held between messages so a quiet moment in a sentence does not drop the
    // bars flat and snap them back: they fall, and the next word lifts them.
    let level = 0;
    mic.hear = (now) => {
      level = Math.max(now, level * 0.72);
      const loud = Math.min(1, level * 3.2);
      bars.forEach((b, i) => {
        // The middle bars move most, the way a voice does.
        const share = 0.45 + 0.55 * Math.cos(((i - (BARS - 1) / 2) / BARS) * Math.PI);
        b.style.transform = `scaleY(${(0.18 + loud * share).toFixed(3)})`;
      });
    };
    mic.type = "button";
    mic.setAttribute("data-act", "mic");
    const paintMic = (state) => {
      mic.classList.toggle("on", state === "on");
      mic.classList.toggle("busy", state === "busy");
      mic.disabled = state === "busy";
      const label =
        state === "on"
          ? t("dictateStop")
          : state === "busy"
            ? t("micWritingShort")
            : micRecords()
              ? t("composeDictate")
              : t("dictateHow");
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
    let listening = false,
      writing = false,
      turn = 0,
      inFlight = null;

    let said = null;
    const clear = () => {
      clearTimeout(said);
      said = null;
      note.textContent = "";
    };
    const trouble = (text) => {
      note.className = "fine warn";
      note.textContent = text;
      clearTimeout(said);
      said = setTimeout(clear, 9000);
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
      clear();
      note.className = "fine";
      note.textContent = "";
      listening = true;
      paintMic("on");
      const r = await send({ type: "voice-start" });
      // Stopped or thrown away while the start was still travelling.
      if (mine !== turn) {
        if (r?.ok) send({ type: "voice-cancel" });
        return;
      }
      if (r?.ok) {
        note.className = "fine live";
        note.textContent = t("micListening");
        return;
      }
      listening = false;
      paintMic("off");
      if (r?.code === "busy") return trouble(t("micBusy"));
      if (r?.code === "need-permission") return trouble(t("micAsking"));
      if (r?.code === "denied") return trouble(t("micNoPermission"));
      trouble(r?.error || (r?.name ? t("micNoOpenWhy", r.name) : t("micNoOpen")));
    }

    async function transcribeIt() {
      const mine = ++turn;
      listening = false;
      writing = true;
      paintMic("busy");
      note.className = "fine live";
      note.textContent = t("micWriting");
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
          if (!write(r.text)) trouble(t("micCapped"));
          return;
        }
        if (r?.code === "silence") return trouble(t("micNothing"));
        if (r?.code === "idle") return trouble(t("micLost"));
        trouble(r?.error || t("micNoWords", providerName()));
      } finally {
        writing = false;
      }
    }

    // The recorder has its own ceiling; when it hits it, this stops looking
    // like it is still listening and writes down what it got.
    // The ceiling closed the recording off; collect it rather than going on
    // looking like the microphone is still open.
    c.voiceCapped = () => {
      if (listening) press();
    };
    /** How loud it is, while it is listening and only then. */
    c.voiceLevel = (now) => {
      if (listening) mic.hear(now);
    };
    /** Spoken but not yet written into the note. */
    c.voiceBusy = () => listening || writing;
    // A key arriving from another tab changes what this button is. Saying so
    // is the difference between a mic that has quietly become a recorder and
    // one the reviewer still believes is a signpost.
    c.repaintMic = () => {
      if (!listening && !writing) paintMic("off");
    };
    /** Stops a recording. A transcription already in flight is left to land. */
    c.stopVoice = () => {
      // Escape must not close the card out from under words that are on their
      // way back: consumed, and the card stands until they arrive.
      if (!listening) return writing;
      turn++;
      listening = false;
      paintMic("off");
      clear();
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
      const mine = (inFlight ? inFlight.then(next, next) : next()).finally(() => {
        if (inFlight === mine) inFlight = null;
      });
      inFlight = mine;
      return mine;
    }

    mic.onclick = () => press();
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
    { id: "tight", name: t("cropTight") },
    { id: "context", name: t("cropContext") },
    { id: "screen", name: t("cropScreen") },
  ];
  const cropNow = () => (CROPS.some((c) => c.id === prefs.reports.crop) ? prefs.reports.crop : "context");

  async function screenshot(d) {
    // Chrome photographs what is on screen, so what is being photographed has
    // to be on it. The page is put back the moment the picture is taken.
    const restore = d.ensureVisible?.();
    await new Promise((r) => requestAnimationFrame(() => setTimeout(r, 80)));
    const r = await send({ type: "capture" });
    if (!r?.ok) {
      restore?.();
      return null;
    }
    const shot = d.rectNow?.()?.rect;
    restore?.();
    const img = await new Promise((res, rej) => {
      const i = new Image();
      i.onload = () => res(i);
      i.onerror = rej;
      i.src = r.dataUrl;
    });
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
    const x0 = Math.max(0, rect.x - pad),
      y0 = Math.max(0, rect.y - pad),
      x1 = Math.min(innerWidth, rect.x + rect.w + pad),
      y1 = Math.min(innerHeight, rect.y + rect.h + pad);
    const minW = crop === "tight" ? 0 : Math.min(innerWidth, 520);
    const minH = crop === "tight" ? 0 : Math.min(innerHeight, 280);
    const w = crop === "screen" ? innerWidth : Math.max(x1 - x0, minW);
    const h = crop === "screen" ? innerHeight : Math.max(y1 - y0, minH);
    const cx = crop === "screen" ? 0 : Math.max(0, Math.min(x0 - (w - (x1 - x0)) / 2, innerWidth - w));
    const cy = crop === "screen" ? 0 : Math.max(0, Math.min(y0 - (h - (y1 - y0)) / 2, innerHeight - h));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(w * s);
    canvas.height = Math.round(h * s);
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
    // Kept at whatever density the capture came back at, up to 2400 across.
    // Notes live in local storage, which is unlimited, and this picture is the
    // evidence — being able to read the type in it is the whole point of it.
    //
    // That density is not always the screen's. `captureVisibleTab` has no
    // scale of its own and hands back what the tab's compositor gives it,
    // which on some setups is CSS pixels rather than device ones: measured in
    // the suite, a 1440x900 viewport at devicePixelRatio 2 captures 1440x900,
    // so `s` is 1 and a Retina screen's second pixel is simply not there. An
    // extension has no way to ask for more — the debugger API does, and shows
    // a bar across the browser saying so, which is not a trade to make for
    // sharper screenshots. What is in Annot's hands is not throwing away what
    // it does get: nothing that shows a picture ever draws it larger than its
    // own pixels, and a note written on the device wall is photographed with
    // the wall put back to 1:1 rather than at the half size it is drawn at.
    // `scale` is how many of the picture's pixels there are to a pixel of the
    // reviewer's screen. Without it "1×" in the lightbox means the picture's
    // own pixel count, which on a screen that captured at 2× is already twice
    // the size the reviewer was looking at — and 3× is six times it, which is
    // why it could not be anything but soft.
    if (canvas.width > 2400) {
      const small = document.createElement("canvas");
      small.width = 2400;
      small.height = Math.round(canvas.height * (2400 / canvas.width));
      small.getContext("2d").drawImage(canvas, 0, 0, small.width, small.height);
      return { url: small.toDataURL("image/jpeg", 0.9), scale: s * (2400 / canvas.width) };
    }
    return { url: canvas.toDataURL("image/jpeg", 0.9), scale: s };
  }

  /**
   * How a reviewer refers to a note out loud: its number, what it is on, and
   * where. `#3 · Card "Chase" · northwind.app/pricing`
   */
  function referenceTo(it, n) {
    let where = it.page_url;
    // An address a note was written at that will not parse is shown whole:
    // it is still the most useful thing anyone can be told about where it was.
    try {
      const u = new URL(it.page_url);
      where = u.host + (u.pathname === "/" ? "" : u.pathname);
    } catch {
      /* not a URL */
    }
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
    const before = notes.slice();
    undone = before;
    await commit((list) => list.filter((n) => !drop(n)));
    togglePanel(true); // the offer lives in the panel, so the panel has to be up
    render();
    sayHtml(`${esc(text)} <button type="button" class="link" data-act="undo">${t("btnUndo")}</button>`);
    removeWithUndo.timer = setTimeout(() => {
      if (undone === before) {
        undone = null;
        if (hint?.html.includes('data-act="undo"')) {
          hint = null;
          render();
        }
      }
    }, 15000);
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
    say(t("sayPutBack"));
  }

  /** A note's number in the list, found by id: the object may be a stale copy. */
  const numberOf = (it) => notes.findIndex((n) => n.id === it.id) + 1;
  /** The stored version of a note this tab is holding a copy of. */
  const current = (it) => notes.find((n) => n.id === it.id) || it;

  /**
   * The note card's own markup: what a second press on a marker opens, and
   * a string rather than the card itself, so the same markup can be built
   * somewhere other than over the page. `repoint` is false where there is no
   * page under the card to point at: over a device frame, and in the preview.
   */
  /**
   * The element is not on this screen at all — not found by its selector, not
   * found by its wording, so the marker is at the coordinates it was written
   * at and nothing on the page answers to it. A note written on a device and
   * read on the desktop is a different state and is not this one.
   */
  const isGone = (where) => !where.exact && !where.elsewhere && (where.how || "where") === "where";
  /**
   * The ids whose element `renderMarkers` could not find on this screen, so the
   * row can say so without doing the same search again. Filled there because
   * that is where every note on this route is already located, and read by the
   * panel, which `render()` paints after it.
   */
  const gone = new Set();

  function detailHTML(it, i, where, { repoint = true } = {}) {
    const ico = (act, name, label, on = null) =>
      `<button class="d-ico${act === "del" ? " del" : ""}" type="button" data-act="${act}" aria-label="${esc(label)}" title="${esc(label)}"${on === null ? "" : ` aria-pressed="${on}"`}><i class="glyph" style="--glyph:url(${iconUrl(name)})"></i></button>`;
    const shot = (src, cap) =>
      `<figure><button class="d-open" type="button" data-shot="${esc(cap || t("shotOne"))}" aria-label="${t("cardOpenFullSize")}" title="${t("cardOpenFullSizeShort")}"><img src="${esc(src)}" alt=""></button>${cap ? `<figcaption>${esc(cap)}</figcaption>` : ""}</figure>`;
    const before = safeShot(it.screenshot),
      after = safeShot(it.after);
    return `<button class="d-x" type="button" data-act="close" aria-label="${t("close")}"><i class="glyph" style="--glyph:url(${iconUrl("close")})"></i></button>
      <div class="d-head">
        <div class="d-who"><span class="av">${avatarFor(it.author_name, it.author_avatar)}</span>${esc(it.author_name)}${it.meta?.viewport ? ` · ${esc(screenSize(it.meta.viewport))}` : ""} · ${when(it.created)}${it.edited ? ` · edited ${when(it.edited)}` : ""}</div>
        <div class="d-meta">
          <span class="n">#${i}</span>
          ${it.priority ? `<span class="tag ${priorityClass(it.priority)}"># ${esc(priorityName(it.priority))}</span>` : ""}
          ${it.labels.map((l) => `<span class="tag"># ${esc(l)}</span>`).join("")}
          ${it.sent?.url ? `<a class="out" href="${esc(safeUrl(it.sent.url))}" target="_blank" rel="noopener noreferrer">In ${esc(dest.name)} ↗</a>` : ""}
        </div>
        <h4>${esc(it.title)}</h4>
        ${it.desc ? `<p class="d-desc">${esc(it.desc)}</p>` : ""}
        ${
          where.elsewhere
            ? `<span class="fine">${t("cardWrittenOn")}<b>${esc(it.device)}</b>${t("cardMarkedThere")}</span>`
            : where.exact
              ? ""
              : // The offer is its own line under the reason, not a pill dropped
                // into the middle of one. Inline, it broke the sentence across
                // it and left the last word stranded beside a control twice
                // the height of the type it was sitting in.
                // Pointing is offered where there is something to point at:
                // an element found by its wording may be the wrong one. Where
                // nothing was found at all there is nothing on this screen
                // that would be right, and the card says so and stops.
                `<span class="fine">${esc(ANCHOR_WHY[where.how] || ANCHOR_WHY.where)}</span>${repoint && !isGone(where) ? `<button class="btn-t d-point" type="button" data-act="repoint">${t("cardPointAt")}</button>` : ""}`
        }
        ${it.screenshot ? "" : `<span class="fine">${t("noShotCard")}</span>`}
        <span class="fine">${t("cardOn")}<b>${esc(it.element)}</b>${it.device ? ` · <b>${esc(it.device)}</b>` : ""}</span>
      </div>
      ${before ? `<div class="d-shot"><div class="shots${after ? " two" : ""}">${shot(before, after ? t("shotBefore") : "")}${after ? shot(after, t("shotAfter")) : ""}</div></div>` : ""}
      ${safeShot(it.ref) ? `<figure class="ref"><img src="${esc(safeShot(it.ref))}" alt=""><figcaption>${t("pastedWithNote")}</figcaption></figure>` : ""}
      ${
        isGone(where)
          ? // Nothing here to edit against, photograph or point at. What is
            // left is the only two things a reviewer does with an annotation
            // whose element has gone: say it was done, or say it is not wanted.
            `<div class="d-acts two">
        <button class="d-fixed" type="button" data-act="fixed">${t("cardFixed")}</button>
        <button class="btn-t d-drop" type="button" data-act="del">${t("panelRemove")}</button>
      </div>`
          : `<div class="d-acts">
        <div class="d-icons">
          ${ico("del", "delete-02", t("cardRemove"))}
          ${ico("edit", "pen-line", t("cardEdit"))}
          ${ico("copyref", "copy-01", t("cardCopyRef"))}
        </div>
        <button class="d-retake" type="button" data-act="retake">${it.after ? t("cardRetakeAgain") : t("cardRetake")}</button>
      </div>`
      }
      <div class="d-status"><span class="fine" data-line="retake"></span><span class="fine" data-line="ref"></span></div>`;
  }

  function openDetail(it, { at = null } = {}) {
    if (card?.dirty?.()) return nudge(card);
    closeCard();
    it = current(it);
    const where = locate(it),
      { x, y } = where,
      i = numberOf(it);
    const c = el("div", "card detail", detailHTML(it, i, where, { repoint: !at }));
    c.note = it; // so a change from another tab knows what is on screen
    // `at` is a point on screen: a note on a device frame opens beside the
    // marker that was pressed, not at the page coordinates underneath the wall.
    if (at) place(c, at.x, at.y, { fixed: true });
    else if (where.elsewhere) place(c, innerWidth / 2, innerHeight / 2, { fixed: true });
    else place(c, x, y);
    c.addEventListener("keydown", (e) => e.stopPropagation());
    $('[data-act="close"]', c).onclick = () => closeCard();
    $('[data-act="repoint"]', c)?.addEventListener("click", () => startRepoint(it));
    wireDetail(c, it, i);
  }

  /**
   * The card's own buttons — its pictures, remove, edit, copy and Retake.
   * `leave` is the card's surroundings, closed: what edit and remove do first,
   * because the composer opens over the page and a removed note has no card.
   */
  function wireDetail(c, it, i, { leave = closeCard } = {}) {
    const before = safeShot(it.screenshot),
      after = safeShot(it.after);
    $$(".d-open", c).forEach(
      (b) =>
        (b.onclick = () => {
          const pictures = [
            ...(before
              ? [{ src: before, cap: after ? t("shotBefore") : t("shotOne"), at: it.created, scale: it.shotScale }]
              : []),
            ...(after ? [{ src: after, cap: t("shotAfter"), at: it.afterAt, scale: it.afterScale }] : []),
          ];
          openLightbox(
            pictures,
            pictures.findIndex((p) => p.cap === b.dataset.shot),
            `#${i} ${it.title}`,
          );
        }),
    );
    $('[data-act="del"]', c).onclick = async () => {
      leave();
      await removeWithUndo((n) => n.id === it.id, t("sayRemoved"));
    };
    // The same act, and a different thing said about it: one of these is the
    // review being answered and the other is it being withdrawn. Both are a
    // press away from being undone.
    $('[data-act="fixed"]', c)?.addEventListener("click", async () => {
      leave();
      await removeWithUndo((n) => n.id === it.id, t("sayFixedOne"));
    });
    $('[data-act="edit"]', c).onclick = () => {
      leave();
      openEditor(it);
    };
    $('[data-act="retake"]', c).onclick = (e) => retake(it, e.currentTarget, $('[data-line="retake"]', c));
    $('[data-act="copyref"]', c).onclick = async () => {
      const out = $('[data-line="ref"]', c);
      const text = referenceTo(it, i);
      try {
        await navigator.clipboard.writeText(text);
        out.className = "fine ok";
        out.textContent = t("sayCopied");
      } catch {
        // No clipboard (an insecure origin, a denied permission): show the
        // line so it can still be selected by hand.
        out.className = "fine";
        out.textContent = text;
      }
    };
  }

  /**
   * The whole review as one sheet (Mavcil 100-1822): a white page on the dark
   * ground, the prototype's name and address at the top over a hairline, then
   * every annotation down it — a numbered black disc with a thread running
   * from it, the labels and when it was written across the top, what was said
   * under that, and the picture it was said about.
   *
   * It is what the report will say, which is why it is laid out as a page
   * rather than as the cards it is read from. It shows what the panel is
   * showing, the way the report does: a filter and a search are how a reviewer
   * says which annotations they mean.
   */
  function openSheet(rows) {
    if (card?.dirty?.()) return nudge(card);
    closeCard();
    drawSheet(rows || notes.map((it, i) => ({ it, n: i + 1 })));
    renderMarkers(); // the page's own markers have nothing to sit on now
  }

  /**
   * The sheet, drawn on the notes as they are now. Opening it is a press and
   * closes what is in the way; redrawing it is a repaint and must touch
   * nothing else — a note changed in another tab used to close the card the
   * reviewer had open over this one, and nudge a composer holding unsaved work.
   */
  function paintPreview() {
    // What the panel is showing is what the sheet is of, so a search typed
    // while it is open narrows it too — the panel stands in front of it and
    // is worked while it is read. With the panel closed there is nothing to
    // follow, so the rows it was opened on stand.
    if (preview) drawSheet(panelOpen && shownNow ? shownNow : preview.rows);
  }

  /** One annotation on the sheet. */
  function sheetEntry(it, n) {
    const shot = safeShot(it.after || it.screenshot);
    const tags = [
      ...(it.priority
        ? [`<span class="tag ${priorityClass(it.priority)}"># ${esc(priorityName(it.priority))}</span>`]
        : []),
      ...it.labels.map((l) => `<span class="tag"># ${esc(l)}</span>`),
    ].join("");
    return `<li class="entry" data-id="${esc(it.id)}">
      <div class="mark"><span class="n">${n}</span><span class="thread" aria-hidden="true"></span></div>
      <div class="said">
        <div class="top">
          <div class="tags">${tags}</div>
          <span class="ago">${when(it.created)}</span>
          <button class="more" type="button" data-act="entry-menu" aria-expanded="false" aria-label="${t("sheetMore", n)}" title="${t("sheetMoreShort")}"><i class="glyph" style="--glyph:url(${iconUrl("more-vertical")})"></i></button>
        </div>
        <h4>${esc(it.title)}</h4>
        ${it.desc ? `<p>${esc(it.desc)}</p>` : ""}
        <p class="where">${t("cardOn")}<b>${esc(it.element)}</b>${it.device ? ` · <b>${esc(it.device)}</b>` : ""} · ${esc(routeOf(it.page_url))}</p>
        ${
          shot
            ? `<button class="shot" type="button" data-act="open-shot" aria-label="${t("cardOpenFullSize")}"><img src="${esc(shot)}" alt=""></button>`
            : `<p class="where">${t("noShotSheet")}</p>`
        }
      </div>
    </li>`;
  }

  function drawSheet(rows) {
    const list = rows
      // A note removed here or in another tab takes its entry with it, and
      // the numbers are read again rather than kept: removing #1 moves every
      // number after it in the panel, and a sheet still saying "2" beside the
      // row the panel calls 1 is two answers to the same question.
      .filter(({ it }) => notes.some((x) => x.id === it.id))
      .map(({ it }) => ({ it: current(it), n: numberOf(it) }));
    if (!list.length) return closePreview();
    const held = preview && root.activeElement === $('[data-act="preview-close"]', preview);
    // A repaint must not throw the reader back to the top of the page.
    const scrolled = preview ? $(".preview-list", preview)?.scrollTop || 0 : 0;
    preview?.remove();
    preview = el(
      "div",
      "preview-all",
      `<button class="x float" type="button" data-act="preview-close" aria-label="${t("close")}"><i class="glyph" style="--glyph:url(${iconUrl("x")})"></i></button>
      <div class="preview-list"><article class="sheet">
        <header>
          <h2>${t("panelTitle")}</h2>
          <p class="url">${esc(location.href)}</p>
          <p class="fine">${esc(list.length === notes.length ? t("sheetCount", list.length) : t("sheetCountOf", list.length, notes.length))}</p>
        </header>
        <ol class="run">${list.map(({ it, n }) => sheetEntry(it, n)).join("")}</ol>
      </article></div>`,
    );
    preview.rows = list;
    root.appendChild(preview);
    if (scrolled) $(".preview-list", preview).scrollTop = scrolled;
    $('[data-act="preview-close"]', preview).onclick = () => closePreview();
    preview.addEventListener("keydown", (e) => {
      e.stopPropagation();
      // A menu standing over the sheet is what Escape is aimed at first.
      if (e.key === "Escape" && !closePanelMenu()) closePreview();
    });
    for (const { it, n } of list) {
      const li = $(`.entry[data-id="${CSS.escape(it.id)}"]`, preview);
      if (!li) continue;
      $('[data-act="open-shot"]', li)?.addEventListener("click", () => {
        const before = safeShot(it.screenshot),
          after = safeShot(it.after);
        const pictures = [
          ...(before
            ? [{ src: before, cap: after ? t("shotBefore") : t("shotOne"), at: it.created, scale: it.shotScale }]
            : []),
          ...(after ? [{ src: after, cap: t("shotAfter"), at: it.afterAt, scale: it.afterScale }] : []),
        ];
        openLightbox(pictures, pictures.length - 1, `#${n} ${it.title}`);
      });
      $('[data-act="entry-menu"]', li)?.addEventListener("click", (e) => {
        e.stopPropagation();
        openEntryMenu(e.currentTarget, it, n);
      });
    }
    if (!held) setTimeout(() => $('[data-act="preview-close"]', preview)?.focus({ preventScroll: true }), 0);
  }

  /** What can be done with one annotation from the sheet. */
  function openEntryMenu(anchor, it, n) {
    const m = panelMenu(
      anchor,
      `entry:${it.id}`,
      `<button type="button" class="opt" data-act="edit">${t("btnEdit")}</button>
      <button type="button" class="opt" data-act="copyref">${t("cardCopyRef")}</button>
      <button type="button" class="opt clear del" data-act="del">${t("panelRemove")}</button>`,
    );
    if (!m) return;
    $('[data-act="edit"]', m).onclick = () => {
      closePanelMenu();
      closePreview();
      openEditor(it);
    };
    $('[data-act="copyref"]', m).onclick = async () => {
      closePanelMenu();
      const text = referenceTo(it, n);
      try {
        await navigator.clipboard.writeText(text);
        toast(t("sayRefCopied"));
      } catch {
        toast(text);
      }
    };
    $('[data-act="del"]', m).onclick = async () => {
      closePanelMenu();
      await removeWithUndo((x) => x.id === it.id, t("sayRemoved"));
    };
  }

  function closePreview() {
    const had = !!preview;
    preview?.remove();
    preview = null;
    if (had) {
      render(); // the page's own markers come back with the page
      // Back to the button that opened it, which is where the reviewer was.
      $('[data-act="preview"]', ui.panel || root)?.focus({ preventScroll: true });
    }
    return had;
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
    try {
      return frame?.contentDocument?.body ? frame : null;
    } catch {
      return null;
    }
  }

  async function retake(it, button, note) {
    const frame = frameFor(it);
    if (frame) return retakeInFrame(it, button, note, frame);

    const n = nodeFor(it).node;
    if (!n) {
      note.className = "fine warn";
      note.textContent = t("errGone");
      return;
    }

    button.disabled = true;
    note.className = "fine";
    note.textContent = t("statusTaking");
    const keep = { x: scrollX, y: scrollY };
    n.scrollIntoView({ block: "center", inline: "nearest", behavior: "instant" });

    const r = n.getBoundingClientRect();
    const taken = await withOverlayHidden(() =>
      screenshot({
        rect: { x: r.left, y: r.top, w: r.width, h: r.height },
        // The dot goes back where the reviewer clicked, relative to the element.
        client: { x: r.left + r.width * it.rel_x, y: r.top + r.height * it.rel_y },
      }),
    ).catch(() => null);
    const shot = taken?.url || null;

    // Put the page back where the reviewer had it.
    scrollTo(keep.x, keep.y);
    button.disabled = false;
    if (!shot) {
      note.className = "fine warn";
      note.textContent = t("errShot");
      return;
    }
    it.after = shot;
    it.afterAt = Date.now();
    it.afterScale = taken?.scale || 1;
    await commit(editing(it.id, (n) => ({ ...n, after: it.after, afterAt: it.afterAt, afterScale: it.afterScale })));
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
      note.textContent = t("cardGoneOnDevice", it.device);
      return;
    }

    button.disabled = true;
    note.className = "fine";
    note.textContent = t("statusTaking");
    const view = doc.defaultView;
    const keep = { x: view.scrollX, y: view.scrollY };
    n.scrollIntoView({ block: "center", inline: "nearest", behavior: "instant" });

    // Where it is is read after the wall is back at 1:1, not before: the zoom
    // is what those coordinates are in.
    const back = atFullSize(frame);
    const where = () => {
      const zoom = Number(getComputedStyle(wall).getPropertyValue("--z")) || 1;
      const box = frame.getBoundingClientRect();
      const r = n.getBoundingClientRect();
      return { x: box.left + r.left * zoom, y: box.top + r.top * zoom, w: r.width * zoom, h: r.height * zoom };
    };
    const rect = where();
    const taken = await withOverlayHidden(
      () =>
        screenshot({
          rect,
          rectNow: () => ({ rect: where() }),
          client: { x: rect.x + rect.w * it.rel_x, y: rect.y + rect.h * it.rel_y },
        }),
      { keepWall: true },
    ).catch(() => null);
    const shot = taken?.url || null;

    back();
    view.scrollTo(keep.x, keep.y);
    button.disabled = false;
    if (!shot) {
      note.className = "fine warn";
      note.textContent = t("errShot");
      return;
    }
    it.after = shot;
    it.afterAt = Date.now();
    it.afterScale = taken?.scale || 1;
    await commit(editing(it.id, (n2) => ({ ...n2, after: it.after, afterAt: it.afterAt, afterScale: it.afterScale })));
    closeCard();
    render();
    openDetail(current(it), { at: { x: rect.x + rect.w, y: rect.y } });
  }

  /**
   * Puts the device wall back to 1:1 for the length of a picture, and brings
   * the frame being photographed to the middle of the screen.
   *
   * The wall is drawn at whatever zoom fits ten phones on one screen — about
   * a half — and `transform: scale()` is how. A picture taken at that zoom is
   * a picture of a shrunken rendering: a 100px button in the phone is 55
   * pixels of screen, and no amount of showing it large afterwards puts the
   * detail back. That was the blur on every note written on a device.
   *
   * The element is centred inside its frame first, by the caller, so centring
   * the frame on screen is what puts the element there — at 1:1 a phone is
   * taller than the room the wall has.
   */
  function atFullSize(frame) {
    if (!wall) return () => {};
    const scroller = $(".wall-scroll", wall);
    const was = wall.style.getPropertyValue("--z");
    const keep = { x: scroller?.scrollLeft || 0, y: scroller?.scrollTop || 0 };
    wall.style.setProperty("--z", "1");
    frame?.scrollIntoView?.({ block: "center", inline: "center", behavior: "instant" });
    return () => {
      if (scroller) {
        scroller.scrollLeft = keep.x;
        scroller.scrollTop = keep.y;
      }
      if (was) wall.style.setProperty("--z", was);
      else wall.style.removeProperty("--z");
    };
  }

  /**
   * Runs `fn` with Annot's own furniture out of the picture — all of it, by
   * hiding the host rather than by naming the parts. A list of what to hide is
   * a list to forget something from, and what had been forgotten was the
   * toast, the hover highlight and the markers of every note already written:
   * a note taken straight after another one came out with t("sayAdded") across it.
   *
   * Nothing of Annot's belongs in a picture of the page. The dim and the halo
   * that mark the element are painted onto the crop afterwards, never into it.
   */
  async function withOverlayHidden(fn, { keepWall = false } = {}) {
    const host = root?.host;
    if (!host) return fn();
    host.style.visibility = "hidden";
    // Except when the picture is *of* a device. The wall lives inside the host
    // like everything else, so hiding the host hid the phone being
    // photographed — and `captureVisibleTab` came back with the desktop page
    // that was behind it, which the crop then cut at the device's coordinates.
    // Every picture ever taken on the wall was of the wrong thing.
    //
    // `visibility` is inherited and a descendant can take it back, so the wall
    // is shown again and Annot's own furniture *within* it — the header, the
    // device dropdown and the marks of every note already written — is put
    // back under the rule the host set.
    const show = keepWall && wall ? wall : null;
    const hid = [];
    if (show) {
      show.style.visibility = "visible";
      for (const n of $$(".wall-top, .marks, .picks, figcaption", show)) {
        hid.push([n, n.style.visibility]);
        n.style.visibility = "hidden";
      }
    }
    try {
      return await fn();
    } finally {
      host.style.visibility = "";
      if (show) show.style.visibility = "";
      for (const [n, v] of hid) n.style.visibility = v;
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
    const c = el(
      "div",
      "card compose",
      noteCard({
        element: it.element,
        embedded: undefined,
        action: { act: "save", label: "Save" },
        tidy: true,
      }),
    );

    // Filled rather than templated, so nothing has to be escaped twice.
    $("#t", c).value = [it.title || "", it.desc || ""].filter(Boolean).join("\n");
    c.note = it;
    c.picked = { labels: [...(it.labels || [])], priority: it.priority || null, ref: it.ref || null };
    const was = {
      title: it.title || "",
      desc: it.desc || "",
      labels: (it.labels || []).join("|"),
      priority: it.priority || null,
      ref: it.ref || null,
    };
    c.dirty = () => {
      if (c.voiceBusy?.()) return true; // spoken, not written down yet
      const { title, desc } = splitNote($("#t", c).value);
      return (
        title !== was.title ||
        desc !== was.desc ||
        c.picked.labels.join("|") !== was.labels ||
        (c.picked.priority || null) !== was.priority ||
        (c.picked.ref || null) !== was.ref
      );
    };
    if (it.sent) {
      const note = $("#micNote", c);
      note.textContent = t("cardEditedHere", dest.words.item || "note", dest.name);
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
    $$('[data-act="cancel"]', c).forEach((b) => (b.onclick = () => leave()));
    $('[data-act="save"]', c).onclick = save;

    // Same bargain as the composer: unsaved changes are asked about, not lost.
    c.leave = leave;
    function leave() {
      if (!c.dirty()) return openDetail(it);
      askFirst(c, {
        question: t("composeThrowAway"),
        yes: t("composeThrowAwayYes"),
        no: t("composeKeepEditing"),
        before: $(".note-tools", c),
        onYes: () => {
          c.dirty = () => false;
          openDetail(it);
        },
      });
    }

    async function save() {
      await c.finishVoice?.();
      const { title, desc } = splitNote($("#t", c).value);
      if (!title) {
        $("#cardErr", c).textContent = t("composeNeedsWords");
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
      const { title: ttl, desc: dsc, labels: ls, priority, ref, edited } = it;
      await commit(editing(it.id, (n) => ({ ...n, title: ttl, desc: dsc, labels: ls, priority, ref, edited })));
      render();
      openDetail(current(it));
      toast(t("sayNoteUpdated"));
    }
  }

  // ---------- one-time hints ----------
  // One bubble at a time, ever. Shown once each on the real page and
  // remembered in local.hints.

  const HINTS = {
    reviewOn: { title: t("barReviewOn"), text: t("barHoverHint") },
    firstNote: () => ({
      title: t("hintThatIsOne"),
      text: linked ? t("sayKeepSend") : t("sayKeepReport"),
    }),
  };

  let bubble = null;

  function clearBubble() {
    bubble?.remove();
    bubble = null;
  }

  /** anchor: an element in the shadow root, or null to sit bottom-centre. */
  function showBubble({ step, title, text, html, anchor, place = "above" }) {
    clearBubble();
    const b = el(
      "div",
      "coach",
      `${step ? `<div class="step">${esc(step)}</div>` : ""}<b>${esc(title)}</b>${html || esc(text)}`,
    );
    root.appendChild(b);
    bubble = b;
    // Stay clear of the panel when it is open, so the bubble never covers the
    // list it is talking about.
    const right = panelWidth() + 12;
    const r = anchor?.getBoundingClientRect();
    if (r && r.width) {
      const top = place === "above" ? r.top - b.offsetHeight - 12 : r.bottom + 12;
      b.style.top = Math.max(12, Math.min(innerHeight - b.offsetHeight - 12, top)) + "px";
      b.style.left =
        Math.max(12, Math.min(innerWidth - b.offsetWidth - right, r.left + r.width / 2 - b.offsetWidth / 2)) + "px";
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
      title: t("tourWriteTitle"),
      text: t("tourWriteText"),
      anchor: () => null,
    },
    {
      id: "list",
      title: t("tourListTitle"),
      text: t("tourListText"),
      anchor: () => $('[data-act="feedback"]', ui.bar),
    },
    {
      id: "sizes",
      title: t("tourSizesTitle"),
      text: t("tourSizesText"),
      anchor: () => $('[data-act="mobile"]', ui.bar),
    },
    {
      id: "done",
      title: t("tourDoneTitle"),
      text: t("tourDoneText"),
      // Over the bar like the rest: the panel it is talking about is open on
      // the right, and a bubble anchored to its footer is pushed off the panel
      // and into the window's bottom edge, where it loses its own buttons.
      anchor: () => ui.bar,
    },
  ];

  let tourAt = -1;
  const touring = () => tourAt >= 0;

  async function startTour() {
    const hints = await readHints();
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
  function resumeTour() {
    if (touring() && !bubble && !$(".modal") && !card && !picks) paintTour();
  }

  function paintTour() {
    if (!touring() || !root) return;
    const step = TOUR[tourAt];
    const last = tourAt === TOUR.length - 1;
    const b = showBubble({
      step: t("tourStep", tourAt + 1, TOUR.length),
      title: step.title,
      html: `${esc(step.text)}<div class="row2 tour-acts">
        <button type="button" class="btn-t" data-act="tour-next">${last ? t("barGotIt") : "Next"}</button>
        ${last ? "" : `<button type="button" class="link" data-act="tour-skip">${t("btnSkip")}</button>`}</div>`,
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
    rememberHint({ tourAt });
  }

  /** The reviewer just did what a step was asking for, so that step is over. */
  function tourDid(id) {
    if (touring() && TOUR[tourAt].id === id) nextTour();
  }

  async function endTour() {
    tourAt = -1;
    clearBubble();
    await rememberHint({ tour: Date.now(), reviewOn: Date.now() });
  }

  /**
   * Writes down that a one-time thing has been shown. A hint nobody can record
   * is shown twice, which is a small annoyance; interrupting the reviewer to
   * say so would be a larger one, so this is the one place that decides to
   * stay quiet about it.
   */
  /** What has been shown before. Nothing yet, if this browser will not say. */
  async function readHints() {
    try {
      const { hints = {} } = await chrome.storage.local.get("hints");
      return hints;
    } catch {
      return {}; // shown again rather than never, which is the kinder failure
    }
  }

  async function rememberHint(patch) {
    try {
      const { hints = {} } = await chrome.storage.local.get("hints");
      await chrome.storage.local.set({ hints: { ...hints, ...patch } });
      return true;
    } catch {
      return false; // shown again next time, and nothing else is the worse for it
    }
  }

  async function hintOnce(id, body) {
    // One bubble at a time: a hint over a step is two voices at once.
    if (touring()) return;
    const hints = await readHints();
    if (hints[id]) return;
    await rememberHint({ [id]: Date.now() });
    const b = showBubble({ ...body, anchor: ui.bar });
    setTimeout(() => {
      if (bubble === b) clearBubble();
    }, 9000);
  }

  // ---------- render ----------
  const STATUS = { queued: t("statusQueued"), sending: t("statusSending"), failed: t("statusFailed") };
  function statusPill(it) {
    const live = liveStatus.get(it.id);
    if (live && live !== "sent") return `<span class="pill ${live}">${STATUS[live]}</span>`;
    if (it.sent) return `<span class="pill sent">In ${esc(dest.name)}</span>`;
    if (it.lastError) return `<span class="pill failed">Failed</span>`;
    return "";
  }
  // "Send these 3" when a filter or a search has narrowed the list, the way the
  // report says it, so nobody presses it expecting the rest.
  const sendLabel = (pending, all = true) =>
    sending
      ? t("statusSending")
      : !pending
        ? t("sendNone", dest.name)
        : all
          ? t("sendAll", pending, dest.name)
          : t("sendThese", pending, dest.name);

  /**
   * A page that sets CSS `zoom` on <html> scales everything under it, and the
   * overlay's host is under it. Every coordinate Annot works in comes from
   * getBoundingClientRect(), which already reads in the zoomed space — so a
   * marker placed at what it reported was then drawn at that again times the
   * zoom, which put the highlight and every marker off by the zoom factor.
   *
   * Cancelling the zoom on the host puts the overlay back in the space its
   * measurements are in, and leaves it at the size it was designed at: a
   * `zoom` in the page's stylesheet is the page styling itself, not the
   * reviewer asking for everything to be bigger.
   */
  /**
   * Reading the zoom means asking for the root element's computed style, and
   * that makes the browser recalculate the style of the whole document. Doing
   * it on every frame of a hover cost 50ms of main thread a second on a page
   * of three thousand nodes — for an answer that changes when a stylesheet
   * changes, which is to say almost never.
   *
   * So it is read when something could have changed it: at mount, on a resize,
   * and when anything touches the root element's style or class.
   */
  let zoomAt = null;
  const zoomWatch =
    typeof MutationObserver === "function"
      ? new MutationObserver(() => {
          zoomAt = null;
          holdScale();
        })
      : null;

  function holdScale() {
    if (!root) return;
    if (zoomAt === null) zoomAt = Number(getComputedStyle(document.documentElement).zoom) || 1;
    const z = zoomAt;
    // "initial" is what `all: initial` left on the host, and it means 1 — so
    // compare the numbers rather than the strings, or this would rewrite the
    // style on every mouse move for the whole life of the page.
    const undo = z === 1 ? 1 : 1 / z;
    if ((Number(root.host.style.zoom) || 1) !== undo) root.host.style.zoom = undo === 1 ? "1" : String(undo);
  }

  function render() {
    if (orphaned()) return;
    zoomAt = null;
    holdScale();
    renderMarkers();
    renderFrameMarks();
    renderFrames();
    // With the panel open, renderPanel is what hands the sheet its rows.
    if (preview && !panelOpen) paintPreview();
    if (panelOpen) renderPanel();
    paintBar();
  }
  /**
   * Embedded prototypes. A content script runs in the top frame only, so the
   * pointer never reaches Annot while it is over an iframe: no highlight, no
   * click, no note, and — until now — no explanation either.
   *
   * So each frame gets a cover of our own while review is on. It carries the
   * one thing worth saying (open it in its own tab, where Annot works) and lets
   * a note be written about the frame itself.
   */
  // An iframe that loads late, or one the page resizes, would otherwise keep
  // the cover it had, in the wrong place. Observing an element calls back at
  // once, so the covers are only redrawn when a frame has actually moved —
  // otherwise the observer would keep repainting what it just painted.
  const frameShapes = () =>
    [...document.querySelectorAll("iframe")]
      .map((f) => {
        const r = f.getBoundingClientRect();
        return `${Math.round(r.x)},${Math.round(r.y + scrollY)},${Math.round(r.width)},${Math.round(r.height)}`;
      })
      .join("|");
  let framesAt = "";
  const frameWatch =
    typeof ResizeObserver === "function"
      ? new ResizeObserver(() => {
          if (frameShapes() !== framesAt) renderFrames();
        })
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
      try {
        doc = frame.contentDocument;
      } catch {
        doc = null;
      }
      if (!doc) continue;
      // The screen this device is showing, which is not necessarily the one
      // the page behind the wall is on: a frame is walked through on its own.
      // Without this every note ever written on this device was drawn on
      // whatever screen the frame happened to be at — the element is on
      // another screen, so each one fell back to the coordinates it was
      // written at and stood there calling itself approximate. The page's own
      // markers have filtered by route from the start; these never did.
      let route = null;
      try {
        route = routeOf(doc.location.href);
      } catch {
        continue; // navigated somewhere Annot cannot read
      }
      const label = labelOf(device);
      const sx = doc.defaultView?.scrollX || 0;
      const sy = doc.defaultView?.scrollY || 0;

      notes.forEach((it, i) => {
        if (it.device !== label) return;
        if (routeOf(it.page_url) !== route) return;
        // On the element it was written on, the same as on the page: this
        // frame holds the whole page, repeated components and all, and the
        // coordinates alone cannot tell one copy of a card from another once
        // anything above them has moved.
        const { node, sure } = nodeFor(it, doc);
        const r = node && sure ? node.getBoundingClientRect() : null;
        const m = el("button", "marker" + (it.sent ? " sent" : "") + (r ? "" : " approx"), String(i + 1));
        m.title = r ? it.title : t("markApproxOn", it.title, label);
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
      if (!f.dataset.annotWatched) {
        f.dataset.annotWatched = "1";
        f.addEventListener("load", () => renderFrames());
      }
      const r = f.getBoundingClientRect();
      if (r.width < 24 || r.height < 24) continue;
      const src = safeUrl(f.src);
      const cover = el(
        "div",
        "frame",
        `<span class="lab">Embedded page${src ? ` · <a href="${esc(src)}" target="_blank" rel="noopener noreferrer">${t("embedOpenTab")}</a>` : ""}</span>`,
      );
      cover.style.left = r.left + scrollX + "px";
      cover.style.top = r.top + scrollY + "px";
      cover.style.width = r.width + "px";
      cover.style.height = r.height + "px";
      cover.title = t("wallEmbeddedWhy");
      cover.onclick = (e) => {
        if (e.target.closest("a")) return; // the link is the link
        e.stopPropagation();
        const box = f.getBoundingClientRect();
        openComposer({
          element: describe(f),
          selector: selectorFor(f),
          tag: "iframe",
          anchorText: textOf(f),
          embedded: f.src || "",
          node: f,
          rectNow: () => {
            const b = f.getBoundingClientRect();
            return { rect: { x: b.left, y: b.top, w: b.width, h: b.height } };
          },
          rel_x: (e.clientX - box.left) / (box.width || 1),
          rel_y: (e.clientY - box.top) / (box.height || 1),
          abs_x: e.clientX + scrollX,
          abs_y: e.clientY + scrollY,
          client: { x: e.clientX, y: e.clientY },
          abs_w: box.width,
          abs_h: box.height,
          rect: { x: box.left, y: box.top, w: box.width, h: box.height },
          page_url: location.href,
          page_title: document.title,
          meta: {
            browser: navigator.userAgent.match(/(Chrome|Edg|Firefox|Safari)\/[\d.]+/)?.[0] || "browser",
            viewport: viewportLabel(),
          },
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
  const markTitle = (it, exact, how) =>
    exact ? it.title : how === "text" ? t("markByText", it.title) : t("markApprox", it.title);

  function renderMarkers() {
    if (!root) return;
    // While the wall is up, a note's marker belongs on the device it was
    // written on, not on the page underneath it — and while the preview is up
    // there is no page to see: markers drawn over its cards landed on whatever
    // happened to be at those pixels.
    // Browse is the page on its own: nothing of Annot's over it and nothing
    // beside it. `renderFrames` has said that from the start and this did not,
    // so a marker stayed — over the very button it was written on, covering it
    // and opening Annot's card when the reviewer pressed the page.
    if (!review || wall || preview || marksOff) {
      $$(".marker:not(.active)", ui.layer).forEach((m) => m.remove());
      return;
    }
    // Markers are kept and moved rather than rebuilt: a marker rebuilt while
    // it is still landing loses the animation mid-air, and the page reflows
    // under them every time the panel opens.
    const had = new Map();
    for (const m of $$(".marker:not(.active)", ui.layer)) had.set(m.dataset.key, m);

    // Notes written on the same button land on the same pixels, and the
    // numbers stack until only the last one can be read or pressed. They are
    // gathered into one marker instead, which says how many are under it.
    const spots = [];
    gone.clear();
    notes.forEach((it, i) => {
      if (!onThisRoute(it)) return;
      // A note written on a device belongs to that device, and is drawn on it
      // when the wall is up. Nothing of the wall's is drawn out here.
      if (it.device) return;
      const at = locate(it);
      const { x, y, exact, how } = at;
      if (isGone(at)) gone.add(it.id);
      const near = spots.find((sp) => Math.abs(sp.x - x) < CLOSE && Math.abs(sp.y - y) < CLOSE);
      if (near) near.notes.push({ it, i, exact, how });
      else spots.push({ x, y, notes: [{ it, i, exact, how }] });
    });

    const kept = new Set();
    for (const sp of spots) {
      const [first] = sp.notes;
      const many = sp.notes.length > 1;
      const key = many ? `many:${sp.notes.map((n) => n.it.id).join(",")}` : first.it.id;
      const label = many ? String(sp.notes.length) : String(first.i + 1);
      const look =
        "marker" +
        (many ? " many" : first.it.sent ? " sent" : "") +
        (many || first.exact ? "" : " approx") +
        (drawn.has(key) ? "" : " new");
      kept.add(key);
      const m = had.get(key) || el("button", look, label);
      if (!had.has(key)) {
        // The arrival is a one-off: the class goes when it has played, so a
        // redraw mid-flight neither restarts it nor cuts it off.
        m.addEventListener("animationend", () => m.classList.remove("new"), { once: true });
      } else {
        const want = m.classList.contains("new") ? look.replace(" new", "") + " new" : look.replace(" new", "");
        if (m.className !== want) m.className = want;
        if (m.textContent !== label) m.textContent = label;
      }
      m.dataset.key = key;
      drawn.add(key);
      m.title = many
        ? t("markMany", sp.notes.length, sp.notes.map((n) => `#${n.i + 1} ${n.it.title}`).join(" · "))
        : markTitle(first.it, first.exact, first.how);
      m.style.left = sp.x + "px";
      m.style.top = sp.y + "px";
      m.onclick = (e) => {
        e.stopPropagation();
        if (!many) return openDetail(first.it);
        openPileHere(sp);
      };
      if (!m.isConnected) ui.layer.appendChild(m);
    }
    // Whatever has no note under it any more.
    for (const [key, m] of had) if (!kept.has(key)) m.remove();
  }

  /** The notes under one gathered marker, to pick from. */
  function openPileHere(sp) {
    closeCard();
    const c = el(
      "div",
      "card pile",
      `<button class="x" data-act="close" aria-label="${t("close")}">✕</button>
      <h4>${sp.notes.length} notes here</h4>
      <div class="pile-list">${sp.notes
        .map(
          ({ it, i }) => `<button type="button" class="pile-row" data-id="${esc(it.id)}">
        <span class="num">${i + 1}</span><span class="t">${esc(it.title)}</span></button>`,
        )
        .join("")}</div>`,
    );
    place(c, sp.x, sp.y);
    $('[data-act="close"]', c).onclick = () => closeCard();
    $$(".pile-row", c).forEach(
      (b) =>
        (b.onclick = () => {
          const it = notes.find((n) => n.id === b.dataset.id);
          if (it) openDetail(it);
        }),
    );
  }

  /**
   * What the panel can be narrowed to. Sent and Not sent only exist once
   * there is somewhere to send to.
   */
  function filters() {
    const out = [{ id: "all", name: t("filterAll"), count: null }];
    if (linked)
      out.push(
        { id: "unsent", name: t("filterUnsent"), count: notes.filter((it) => !it.sent).length },
        { id: "sent", name: t("filterSent"), count: notes.filter((it) => it.sent).length },
      );
    for (const p of priorities())
      out.push({ id: p.id, name: p.name, count: notes.filter((it) => it.priority === p.id).length });
    return out;
  }

  // Which labels the list is narrowed to. Kept the way the filter, the search
  // and the order are: this is what the reviewer is doing this minute, not a
  // setting, so nothing about it is stored.
  const onLabels = new Set();
  // The rows the panel drew last, so the sheet can be of the same list.
  // What the list is showing, and `null` until it has been painted once — an
  // empty array is a real answer (a filter that matches nothing) and must not
  // read as "not asked yet".
  let shownNow = null;
  /**
   * What Send would send: the unsent annotations *the list is showing*.
   * The report has always been of what the panel shows — a filter and a search
   * are how a reviewer says which annotations they mean — and Send counted the
   * whole of `notes` instead, so a list narrowed to one still offered to send
   * three, and a list narrowed to nothing still offered to send them all. The
   * one action that cannot be taken back is the last one that should ignore
   * the narrowing. Before the first paint the list is everything.
   */
  const pendingNow = () => (shownNow ? shownNow.map(({ it }) => it) : notes).filter((i) => !i.sent);
  const matches = (it) =>
    (filter === "all" || (filter === "sent" ? !!it.sent : filter === "unsent" ? !it.sent : it.priority === filter)) &&
    // A note matches if it carries any of the ticked labels: ticking two is
    // "either of these", which is what picking two things off a list means.
    (!onLabels.size || (it.labels || []).some((l) => onLabels.has(l)));

  /** Every label that is actually on a note here, plus the ones Settings offers. */
  function labelsInUse() {
    const seen = new Set(labels());
    for (const it of notes) for (const l of it.labels || []) seen.add(l);
    return [...seen];
  }
  /** Is the list narrowed by anything at all? */
  const narrowed = () => filter !== "all" || order !== "written" || onLabels.size > 0 || !!query;
  function clearNarrowing() {
    filter = "all";
    order = "written";
    onLabels.clear();
    query = "";
  }

  // Searched by everything the panel shows about a note, so what is on screen
  // is what can be typed. The screen it was written on is in there too: it is
  // on the row, and it is how a reviewer thinks about where a thing was.
  const searchable = (it) =>
    [
      it.title,
      it.desc,
      it.element,
      it.author_name,
      routeOf(it.page_url),
      priorityName(it.priority),
      ...(it.labels || []),
    ]
      .join(" ")
      .toLowerCase();

  // Every word has to be somewhere in it, in any order: two words narrow the
  // list rather than being looked for as a phrase.
  const asked = () => query.trim().toLowerCase().split(/\s+/).filter(Boolean);

  /** What the list can be put in. t("orderWritten") is the order notes are numbered in. */
  const ORDERS = [
    { id: "written", name: t("orderWritten") },
    { id: "priority", name: t("orderPriority") },
    { id: "screen", name: t("orderScreen") },
  ];
  const orders = () => ORDERS;
  const PRIORITY_RANK = { must: 0, should: 1, nice: 2 };

  /**
   * What the chosen order sorted by, for this row. A list in an order nobody
   * can see the shape of is only a list in a surprising order, so every order
   * but "as written" says its groups out loud above them.
   */
  const groupOf = ({ it }) =>
    order === "priority"
      ? priorityName(it.priority) || t("priorityNone")
      : order === "screen"
        ? routeOf(it.page_url)
        : "";

  /**
   * The rows in the chosen order. Sorting is stable, so notes that rank the
   * same stay in the order they were written — which is the order their
   * numbers are in, and the only order that reads as an accident of nothing.
   */
  function ordered(rows) {
    if (order === "written") return rows;
    if (order === "screen") {
      // Screens in the order they were first written on, not alphabetically:
      // a prototype is walked through, and that walk is the useful order.
      const key = ({ it }) => routeOf(it.page_url);
      const seen = new Map();
      for (const row of rows) if (!seen.has(key(row))) seen.set(key(row), seen.size);
      return [...rows].sort((a, b) => seen.get(key(a)) - seen.get(key(b)));
    }
    // A note with no priority is not a "nice to have"; it is unsorted, and it
    // goes last rather than being read as the lowest of the three.
    const rank = ({ it }) => (it.priority in PRIORITY_RANK ? PRIORITY_RANK[it.priority] : 3);
    return [...rows].sort((a, b) => rank(a) - rank(b));
  }

  /**
   * Every row that is showing, ticked — or, when they already are, none of
   * them. A selection is also cleared with Escape, which is what a reviewer
   * reaches for when a bar has come up over the footer.
   */
  function pickAll(rows) {
    if (rows.length && rows.every(({ it }) => picked.has(it.id))) picked.clear();
    else for (const { it } of rows) picked.add(it.id);
    renderPanel();
  }

  function togglePick(id) {
    if (picked.has(id)) picked.delete(id);
    else picked.add(id);
    renderPanel();
  }

  async function bulkRemove() {
    const ids = new Set(picked);
    if (!ids.size) return;
    picked.clear();
    await removeWithUndo((n) => ids.has(n.id), `${ids.size} annotation${ids.size === 1 ? "" : "s"} removed.`);
  }

  /** Adds one label to every ticked note. A note that already has it is left alone. */
  async function bulkLabel(label) {
    const ids = new Set(picked);
    if (!label || !ids.size) return;
    await commit((list) =>
      list.map((n) => (ids.has(n.id) && !n.labels.includes(label) ? { ...n, labels: [...n.labels, label] } : n)),
    );
    render();
    toast(`${ids.size} note${ids.size === 1 ? "" : "s"} labelled “${label}”.`);
  }

  /** A note's label tile: its first label's picture, or a + to pick one. */
  function labelTile(it, n) {
    const first = (it.labels || [])[0];
    const icon = labelIcon(first);
    const inside = !first
      ? `<i class="glyph" style="--glyph:url(${iconUrl("add-01")})"></i>`
      : icon
        ? `<img src="${esc(iconUrl(icon))}" alt="">`
        : `<span class="ltr" aria-hidden="true">${esc(first.trim().slice(0, 1).toUpperCase())}</span>`;
    const said = !first
      ? t("rowLabelNone", n)
      : it.labels.length === 1
        ? t("rowLabelOne", n, it.labels[0])
        : t("rowLabelMany", n, it.labels.join(", "));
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
    const r = anchor.getBoundingClientRect(),
      w = m.offsetWidth,
      h = m.offsetHeight;
    const below = r.bottom + 6;
    let top = below + h > innerHeight - 8 ? r.top - h - 6 : below;
    // Taller than the window it has to fit in: sit it against the top.
    top = Math.min(Math.max(8, top), Math.max(8, innerHeight - h - 8));
    m.style.left = `${Math.round(Math.min(Math.max(8, r.left), innerWidth - w - 8))}px`;
    m.style.top = `${Math.round(top)}px`;
    m.addEventListener("keydown", (e) => {
      e.stopPropagation();
      if (e.key === "Escape") closePanelMenu();
    });
    return m;
  }

  /** The label on a note, chosen from its own tile. */
  function openLabelMenu(anchor, id) {
    const it = notes.find((n) => n.id === id);
    if (!it) return;
    const m = panelMenu(
      anchor,
      `l:${id}`,
      labels()
        .map((l) => {
          const icon = labelIcon(l);
          return `<button type="button" class="opt" data-l="${esc(l)}" role="checkbox" aria-checked="${(it.labels || []).includes(l)}">
        <span class="box" aria-hidden="true">✓</span>${icon ? `<img src="${esc(iconUrl(icon))}" alt="">` : ""}<span>${esc(l)}</span></button>`;
        })
        .join(""),
    );
    if (!m) return;
    $$("[data-l]", m).forEach(
      (b) =>
        (b.onclick = async () => {
          const l = b.dataset.l,
            now = notes.find((n) => n.id === id);
          if (!now) return closePanelMenu();
          const next = now.labels.includes(l) ? now.labels.filter((x) => x !== l) : [...now.labels, l];
          await commit(editing(id, (n) => ({ ...n, labels: next })));
          closePanelMenu();
          render();
        }),
    );
  }

  /** What the sift button opens: what the list is narrowed to, and its order. */
  function openSiftMenu(anchor) {
    const m = panelMenu(
      anchor,
      "sift",
      `<div class="pmenu-t" id="siftShow">${t("btnShow")}</div>
      <div class="pgroup" role="radiogroup" aria-labelledby="siftShow">${filters()
        .map(
          (
            f,
          ) => `<button type="button" class="opt" data-f="${f.id}" role="radio" aria-checked="${filter === f.id}" tabindex="${filter === f.id ? 0 : -1}">
        <span class="box pick" aria-hidden="true"></span><span>${esc(f.name)}</span>${f.count === null ? "" : `<span class="n">${f.count}</span>`}</button>`,
        )
        .join("")}</div>
      <div class="pmenu-t">${t("btnLabels")}</div>${labelsInUse()
        .map(
          (
            l,
          ) => `<button type="button" class="opt" data-l="${esc(l)}" role="checkbox" aria-checked="${onLabels.has(l)}">
        <span class="box" aria-hidden="true">✓</span><span>${esc(l)}</span><span class="n">${notes.filter((it) => (it.labels || []).includes(l)).length}</span></button>`,
        )
        .join("")}
      <div class="pmenu-t" id="siftOrder">${t("btnOrder")}</div>
      <div class="pgroup" role="radiogroup" aria-labelledby="siftOrder">${orders()
        .map(
          (
            o,
          ) => `<button type="button" class="opt" data-o="${o.id}" role="radio" aria-checked="${order === o.id}" tabindex="${order === o.id ? 0 : -1}">
        <span class="box pick" aria-hidden="true"></span><span>${esc(o.name)}</span></button>`,
        )
        .join("")}</div>
      ${narrowed() ? `<button type="button" class="opt clear" data-act="clear-sift">${t("btnClear")}</button>` : ""}`,
    );
    if (!m) return;
    $$("[data-l]", m).forEach(
      (b) =>
        (b.onclick = () => {
          const l = b.dataset.l;
          if (onLabels.has(l)) onLabels.delete(l);
          else onLabels.add(l);
          // The menu stays up while labels are picked — ticking one is rarely
          // the whole of what someone came here to do — and says so by
          // repainting itself where it stands.
          renderPanel();
          openSiftMenu($('[data-act="sift"]', ui.panel));
        }),
    );
    $('[data-act="clear-sift"]', m)?.addEventListener("click", () => {
      clearNarrowing();
      closePanelMenu();
      renderPanel();
    });
    $$("[data-f]", m).forEach(
      (b) =>
        (b.onclick = () => {
          filter = b.dataset.f;
          closePanelMenu();
          renderPanel();
        }),
    );
    $$("[data-o]", m).forEach(
      (b) =>
        (b.onclick = () => {
          order = b.dataset.o;
          closePanelMenu();
          renderPanel();
        }),
    );
    // One of these is always on, which is what a radio says and a tick box
    // does not: a square with a ✓ in it promises that pressing it again takes
    // it off, and neither of these groups has an off — "All" and "As written"
    // are what going back means, and they are in the list. Choosing closes the
    // menu, so the arrows move the focus and leave the choosing to Enter.
    $$(".pgroup", m).forEach((g) => {
      const opts = $$(".opt", g);
      g.addEventListener("keydown", (e) => {
        const at = opts.indexOf(document.activeElement);
        if (at < 0) return;
        const step = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key];
        const to = step
          ? (at + step + opts.length) % opts.length
          : e.key === "Home"
            ? 0
            : e.key === "End"
              ? opts.length - 1
              : -1;
        if (to < 0) return;
        e.preventDefault();
        e.stopPropagation();
        opts.forEach((o, i) => (o.tabIndex = i === to ? 0 : -1));
        opts[to].focus();
      });
    });
  }

  /** One row of the list. `n` is the note's number on the page, not its place here. */
  function panelRow(it, n) {
    const on = picked.has(it.id);
    const dot = `<span class="dot" aria-hidden="true"></span>`;
    const state = [
      statusPill(it),
      // Said on the row as well as on the card: a reviewer reading the list
      // wants to know which of these the prototype no longer has anything for,
      // without opening each one to find out.
      gone.has(it.id) ? `<span class="pill gone">${t("rowGone")}</span>` : "",
      it.priority ? `<span class="pill ${priorityClass(it.priority)}">${esc(priorityName(it.priority))}</span>` : "",
      // The screen is not state: it is where this was written. A pill around
      // a route made an object out of an address, and its border pushed the
      // word off the left edge every other line of the row starts at.
      onThisRoute(it) ? "" : `<span class="where">${esc(screenName(it))}</span>`,
    ]
      .filter(Boolean)
      .join("");
    return `<div class="note-row ${it.sent ? "sent" : ""}${on ? " picked" : ""}" data-id="${esc(it.id)}">
      ${labelTile(it, n)}
      <div class="body">
        <button type="button" class="open">
          <div class="m"><span class="num">${String(n).padStart(2, "0")}</span>${dot}<i class="on ${it.device ? "phone" : "desk"}" style="--glyph:url(${iconUrl(it.device ? "smart-phone-02" : "modern-tv")})" title="${esc(it.device || t("wallDesktop"))}" aria-label="${esc(it.device || t("wallDesktop"))}"></i>${dot}<span class="when">${esc(rowDate(it.created))}</span></div>
          <div class="t">${esc(it.title)}</div>
          ${state ? `<div class="st">${state}</div>` : ""}
          ${it.lastError ? `<div class="why${it.sent ? " soft" : ""}">${esc(it.lastError.message)}</div>` : ""}
        </button>
        <button type="button" class="pick" role="checkbox" aria-checked="${on}" data-pick="${esc(it.id)}" aria-label="${t("rowSelect", n)}" title="${t("rowSelectShort")}">✓</button>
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
    return shown
      .map((row) => {
        const g = groupOf(row);
        let out = "";
        if (g && g !== head) {
          out = `<div class="grp">${esc(g)}<span>${sizes.get(g)}</span></div>`;
          head = g;
        }
        return out + panelRow(row.it, row.n);
      })
      .join("");
  }

  // A report of everything says so plainly; a report of what a filter and a
  // search have left says how many, so nobody presses it expecting the rest.
  const reportLabel = (n) => (n === notes.length ? t("panelReport") : t("reportThese", n));

  let entering = false;

  function renderPanel() {
    // The panel is rebuilt rather than patched, and a search, a tick and an
    // arrow key all repaint it — so whatever the reviewer was on has to be put
    // back, or the box loses the focus on the first letter and the keyboard
    // loses its place on the first tick.
    const was = root.activeElement;
    const inPanel = was && ui.panel?.contains(was);
    const caret = inPanel && was.id === "q" ? [was.selectionStart, was.selectionEnd] : null;
    const hadFocus = !inPanel
      ? null
      : was.id
        ? `#${was.id}`
        : was.dataset.pick
          ? `[data-pick="${was.dataset.pick}"]`
          : was.classList.contains("open")
            ? `.note-row[data-id="${was.closest(".note-row").dataset.id}"] .open`
            : null;
    // A repaint replaces every button in here, so a menu still standing would
    // be pointing at a node that is no longer on the page.
    $(".pmenu")?.remove();
    ui.panel?.remove();
    // A note removed here or in another tab takes its tick with it.
    for (const id of picked) if (!notes.some((n) => n.id === id)) picked.delete(id);
    // Numbered by the whole list, so a note keeps its number under a filter,
    // a search and any order.
    const words = asked();
    const shown = ordered(
      notes
        .map((it, i) => ({ it, n: i + 1 }))
        .filter(({ it }) => matches(it))
        .filter(({ it }) => !words.length || words.every((w) => searchable(it).includes(w))),
    );
    shownNow = shown;
    const pending = pendingNow();
    const sifted = narrowed();
    // Every row that is showing, ticked or not. "Clear list" used to be the
    // way a list was emptied; ticking thirty rows one at a time is not a
    // replacement for it, so the header ticks them all.
    const allShown = shown.length > 0 && shown.every(({ it }) => picked.has(it.id));
    const someShown = shown.some(({ it }) => picked.has(it.id));
    const p = el(
      "div",
      "panel",
      `<div class="ph"><h3>${t("panelTitle")}</h3>
        <button class="x" data-act="history" aria-label="${t("panelHistory")}" title="${t("panelHistory")}"><i class="glyph" style="--glyph:url(${iconUrl("history")})"></i></button>
        <button class="x" data-act="marks" aria-pressed="${marksOff}" aria-label="${marksOff ? t("panelMarksShow") : t("panelMarksHide")}" title="${marksOff ? t("panelMarksShowShort") : t("panelMarksHideShort")}"><i class="glyph" style="--glyph:url(${iconUrl(marksOff ? "eye-closed" : "view")})"></i></button>
        <button class="x" data-act="close" aria-label="${t("close")}"><i class="glyph" style="--glyph:url(${iconUrl("x")})"></i></button></div>
      ${
        notes.length
          ? `<div class="find">
        <input type="search" id="q" value="${esc(query)}" placeholder="${t("panelSearch")}" aria-label="${t("panelSearchAria")}" autocomplete="off" spellcheck="false">
        <button type="button" class="sift${sifted ? " on" : ""}" data-act="sift" aria-expanded="false" aria-label="${t("panelSift")}" title="${t("panelSift")}"><i class="glyph" style="--glyph:url(${iconUrl("filter-vertical")})"></i></button>
      </div>`
          : ""
      }
      <div class="pcard">
        ${
          picked.size
            ? `<div class="bulk">
          <button type="button" class="pick all" role="checkbox" aria-checked="${allShown ? "true" : someShown ? "mixed" : "false"}" data-act="pick-all" aria-label="${allShown ? t("panelUntickEvery") : esc(t("panelTickEveryN", shown.length))}" title="${allShown ? t("panelUntickAll") : t("panelTickAll")}">${allShown ? "✓" : "–"}</button>
          <span class="n">${esc(t("panelSelected", picked.size))}</span>
          <select id="bulkLabel" aria-label="${t("panelAddLabelTo")}"><option value="">${t("panelBulkLabel")}</option>${labels()
            .map((l) => `<option value="${esc(l)}">${esc(l)}</option>`)
            .join("")}</select>
          <button class="lnk del" type="button" data-act="bulk-del">${t("panelRemove")}</button>
        </div>`
            : ""
        }
        <div class="list">${
          notes.length
            ? shown.length
              ? panelList(shown)
              : `<div class="empty narrowed"><b>${t("panelNothingHere")}</b><span>${
                  words.length
                    ? filter === "all"
                      ? t("panelNoMatch", esc(query.trim()))
                      : t("panelNoMatchFiltered", esc(query.trim()))
                    : t("panelNoFilterMatch")
                }</span></div>`
            : `<div class="empty"><i class="art" style="--art:url(${iconUrl("empty")})" aria-hidden="true"></i>
              <b>${t("panelEmptyTitle")}</b><span>${t("panelEmptyWhat")}</span></div>`
        }</div>
        <div class="foot">
          <p class="${hint?.error ? "err" : "hint"}${hint ? " said" : ""}" id="hint" role="status" aria-live="polite">${
            hint
              ? hintHtml()
              : linked
                ? // Two lines of standing type over a list with room for four rows,
                  // saying the same thing on the first annotation and the
                  // three-hundredth. The parent and the container are named in
                  // full by the question Send asks before it sends anything,
                  // which is where the reviewer is actually deciding.
                  t("panelGoesTo", esc(dest.name), esc((dest.words.item || "note") + "s"))
                : t("panelStaysHere")
          }</p>
          ${
            // The summary is of the same notes the report is of, so it stands
            // beside it: a square of its own rather than a word in the row of
            // quiet links, where it read as a third thing to decide between.
            // It is there only once there is a key and the reviewer has left
            // it switched on.
            (() => {
              const sum = uses("summary")
                ? `<button class="sq" data-act="summary" ${notes.length ? "" : "disabled"} aria-label="${t("buySummaryName")}" title="${t("buySummaryName")}"><i class="glyph" style="--glyph:url(${iconUrl("pen-line")})"></i></button>`
                : "";
              const act = linked
                ? `<button class="btn-p" data-act="send" ${pending.length && !sending ? "" : "disabled"}>${esc(sendLabel(pending.length, pending.length === notes.filter((i) => !i.sent).length))}</button>
                  <div class="acts"><button class="btn-s grow" data-act="report" ${shown.length ? "" : "disabled"}>${esc(reportLabel(shown.length))}</button>${sum}</div>`
                : `<div class="acts"><button class="btn-p grow" data-act="report" ${shown.length ? "" : "disabled"}>${esc(reportLabel(shown.length))}</button>${sum}</div>`;
              return act;
            })()
          }
          <div class="row2">
            <button class="lnk" data-act="preview" ${shown.length ? "" : "disabled"}>${t("panelReadReview")}</button>
          </div>
        </div>
      </div>`,
    );
    if (entering) p.classList.add("enter");
    ui.panel = p;
    root.appendChild(p);
    // The list is walked with the arrows and ticked with space — but only from
    // the list itself: in the search box those are letters.
    p.addEventListener("keydown", (e) => {
      e.stopPropagation();
      if (e.target === $("#q", p) || e.target.tagName === "SELECT") return;
      const opens = $$(".note-row .open", p);
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        if (!opens.length) return;
        e.preventDefault();
        const row = e.target.closest?.(".note-row");
        const here = row ? opens.findIndex((o) => o.closest(".note-row") === row) : -1;
        // From anywhere else in the panel, down means the top of the list.
        const to = here < 0 ? 0 : e.key === "ArrowDown" ? Math.min(opens.length - 1, here + 1) : Math.max(0, here - 1);
        opens[to].focus({ preventScroll: true });
        return;
      }
      if (e.key === "Escape" && closePanelMenu()) {
        e.preventDefault();
        return;
      }
      if (e.key === "/") {
        e.preventDefault();
        $("#q", p)?.focus({ preventScroll: true });
        return;
      }
      const row = e.target.closest?.(".note-row");
      if (!row) return;
      const it = notes.find((n) => n.id === row.dataset.id);
      if (!it) return;
      // preventDefault, or space would press whichever button has the focus
      // as well as ticking the row.
      if (e.key === " ") {
        e.preventDefault();
        togglePick(it.id);
      }
    });
    p.addEventListener(
      "click",
      (e) => {
        if (!e.target.closest(".pmenu, [data-act='sift'], [data-label]")) closePanelMenu();
      },
      true,
    );
    $('[data-act="close"]', p).onclick = () => togglePanel(false);
    $('[data-act="history"]', p).onclick = () => openHistory();
    $('[data-act="marks"]', p).onclick = () => {
      // The markers go away so the page underneath can be looked at, and the
      // largest thing Annot leaves standing over that page is an open card —
      // with its own marker still under it, because a composer's anchor is
      // not one of the notes being put away. So the card goes the way Escape
      // would take it: a detail card closes, an empty composer closes, and a
      // written one asks first — and until that has been answered nothing is
      // hidden, because throwing away a note nobody agreed to lose is worse
      // than a marker in the way.
      if (card) {
        if (card.leave) card.leave();
        else closeCard();
        if ($(".card")) return;
      }
      marksOff = !marksOff;
      // Every marker has to be drawn again when they come back, so none of
      // them is treated as one that was already on screen and lands quietly.
      if (!marksOff) drawn.clear();
      render();
      toast(marksOff ? t("sayMarkersHidden") : t("sayMarkersBack"));
    };
    const box = $("#q", p);
    if (hadFocus) {
      const back = $(hadFocus, p);
      back?.focus({ preventScroll: true });
      if (back && caret) {
        try {
          back.setSelectionRange(caret[0], caret[1]);
        } catch {
          /* an input can refuse a range */
        }
      }
    }
    box?.addEventListener("input", (e) => {
      query = e.target.value;
      renderPanel();
    });
    $('[data-act="pick-all"]', p)?.addEventListener("click", () => pickAll(shown));
    $('[data-act="sift"]', p)?.addEventListener("click", (e) => openSiftMenu(e.currentTarget));
    $$("[data-label]", p).forEach(
      (b) =>
        (b.onclick = (e) => {
          e.stopPropagation();
          openLabelMenu(e.currentTarget, b.dataset.label);
        }),
    );
    $$("[data-pick]", p).forEach(
      (b) =>
        (b.onclick = (e) => {
          e.stopPropagation();
          togglePick(b.dataset.pick);
        }),
    );
    $('[data-act="bulk-del"]', p)?.addEventListener("click", () => bulkRemove());
    $("#bulkLabel", p)?.addEventListener("change", (e) => bulkLabel(e.target.value));
    $$(".note-row .open", p).forEach(
      (open) =>
        (open.onclick = async () => {
          const it = notes.find((n) => n.id === open.closest(".note-row").dataset.id);
          // A note on another page means leaving this one. Never with unsaved
          // work in a composer, and never without saying that is what happened.
          //
          // A note written on a device is not on another page: its route is
          // the *frame's*, and the frame is what goes there. Sending the top
          // page to a phone's screen left the reviewer somewhere they had not
          // asked to be, with the wall shut.
          if (!it.device && !onThisRoute(it)) {
            if (card?.dirty?.()) return nudge(card);
            toast(t("panelOpening", routeOf(it.page_url)));
            // What was pressed, kept across the navigation it causes. Without
            // it the page changed and nothing opened: the overlay mounts fresh
            // on the other screen with no memory of the row, and for a note
            // written on a device there is not even a marker out here to find
            // — those belong to the device and are drawn on the wall.
            await waitOn(it.id);
            // The *route* on this origin, not the whole URL the note stored.
            // `routeOf` drops the origin, so a note written before the
            // prototype moved — http to https, one port to another, an IP to
            // a name — is still "another screen" here, and following its URL
            // took the reviewer off this origin. Review is switched on per
            // origin, so nothing mounted there: the bar was gone, and the
            // only way back was the toolbar icon. Everything in this list
            // belongs to this origin by construction, because that is the key
            // it is stored under.
            location.href = location.origin + routeOf(it.page_url);
            // A screen that differs only by its hash is the same document:
            // nothing loads, so nothing mounts, so nothing collects what was
            // just put aside — and the row did nothing until it was pressed a
            // second time, by which point it was no longer another screen.
            // Where the address really is another document this line never
            // runs, because the world it is in has gone.
            setTimeout(openWhatWasWaitedOn, 60);
            return;
          }
          showNote(it);
        }),
    );
    $('[data-act="preview"]', p)?.addEventListener("click", () => openSheet(shown));
    const report = $('[data-act="report"]', p);
    if (report) report.onclick = () => makeReport(shown);
    const sendBtn = $('[data-act="send"]', p);
    if (sendBtn) sendBtn.onclick = () => confirmSend(p);
    $('[data-act="summary"]', p)?.addEventListener("click", summarize);
    // The status line is rendered with the panel, so anything inside it —
    // "Undo" — has to be wired again here.
    paintHint();
    // And the sheet is of this list: a search typed while it is open narrows
    // it too. renderPanel is reached without render() — typing is one — so it
    // is said here rather than there.
    if (preview) paintPreview();
  }

  /**
   * The report. When the reviewer has asked for it, the same press also sends
   * whatever is still pending, and the panel says both things happened.
   */
  /**
   * The picture the report needs, which is not always the one the note has.
   *
   * A capture is kept at up to 2400 across, because the picture is the
   * evidence an annotation rests on and being able to read the type in it is
   * the whole point. The report draws it 145mm wide and at most 80mm tall —
   * 1700×950 at 300dpi — so everything past that is pixels no printer will
   * use and no screen will show, carried in a data URL in every copy of the
   * document. Thirty annotations made a file nobody wanted to send anybody.
   *
   * What is dropped is resolution the page cannot render, so the reader sees
   * the same picture. The note keeps its own, untouched: this is a copy made
   * for the document.
   */
  async function makeReport(rows) {
    const auto = prefs.destinations.autoSend && linked;
    // The same set Send would take, so the report and the send that follows it
    // are of the same annotations.
    const pending = pendingNow().length;
    await send({ type: "report", html: reportHtml(rows) });
    if (!auto || !pending) return;
    await sendBatch();
    if (!hint?.error)
      say(pending === 1 ? t("reportAndSentOne", dest.name) : t("reportAndSentMany", pending, dest.name));
  }

  /** One paragraph from every note, on the clipboard. */
  /**
   * One paragraph from every note, in a card of its own.
   *
   * It used to arrive in the panel's status line, which is one line high: a
   * summary is a paragraph somebody reads before they paste it, and a
   * paragraph pushed through a one-line slot is neither readable nor
   * dismissable. The card opens on the press, says it is thinking while the
   * provider thinks, and holds the words when they come.
   */
  async function summarize(e) {
    if (!notes.length) return;
    const button = e.currentTarget;
    button.disabled = true;
    const m = el(
      "div",
      "modal",
      `<div class="box summary">
        <button class="x" data-act="close" aria-label="${t("close")}">✕</button>
        <h2><i class="glyph" style="--glyph:url(${iconUrl("pen-line")})" aria-hidden="true"></i>${t("buySummaryName")}</h2>
        <p class="lede">${t("summaryWhat")}</p>
        <div class="sum-body" id="sumBody"><p class="thinking">${t("statusSummarizing")}</p></div>
        <div class="sum-acts" id="sumActs"></div>
      </div>`,
    );
    root.appendChild(m);
    const shut = asDialog(m, () => m.remove());
    $('[data-act="close"]', m).onclick = shut;

    const text = notes.map((it, i) => `${i + 1}. ${it.title}${it.desc ? ` — ${it.desc}` : ""}`).join("\n");
    const r = await send({ type: "ai-rewrite", kind: "changelog", text });
    button.disabled = false;
    if (!m.isConnected) return; // closed while the provider was thinking
    const body = $("#sumBody", m);
    if (!r?.ok) {
      body.innerHTML = `<p class="err">${esc(r.error)}</p>`;
      return;
    }
    body.innerHTML = `<p class="said">${esc(r.text)}</p>`;
    $("#sumActs", m).innerHTML =
      `<button class="btn-p" type="button" data-act="copy">${t("summaryCopy")}</button>` +
      `<button class="btn-t" type="button" data-act="close2">${t("btnClose")}</button>`;
    $('[data-act="close2"]', m).onclick = shut;
    $('[data-act="copy"]', m).onclick = async (ev) => {
      try {
        await navigator.clipboard.writeText(r.text);
        ev.currentTarget.textContent = t("summaryCopied");
      } catch {
        // Refused, so the words are on screen and selectable — which is the
        // whole reason this is a card rather than a line.
        ev.currentTarget.textContent = t("summaryCopyNo");
      }
    };
  }

  function say(text, isError) {
    hint = { html: esc(text), error: !!isError };
    paintHint();
  }
  function sayHtml(html, error = false) {
    hint = { html, error };
    paintHint();
  }
  /**
   * What Annot last said, with the way to take it back down.
   *
   * It stays said until something else is said, which on a line the reviewer
   * has read and acted on is a line standing over the footer for the rest of
   * the session with nothing to press.
   */
  const hintHtml = () =>
    `${hint.html}<button type="button" class="hint-x" data-act="hint-off" aria-label="${t("close")}" title="${t("close")}">✕</button>`;

  function paintHint() {
    const h = ui.panel && $("#hint", ui.panel);
    if (!h || !hint) return;
    h.className = `${hint.error ? "err" : "hint"} said`;
    h.innerHTML = hintHtml();
    const back = $('[data-act="undo"]', h);
    if (back) back.onclick = undoRemove;
    // Retrying is the same send, and it asks the same question first.
    const again = $('[data-act="retry"]', h);
    if (again) again.onclick = () => confirmSend(ui.panel);
    const off = $('[data-act="hint-off"]', h);
    if (off)
      off.onclick = () => {
        hint = null;
        renderPanel();
      };
  }

  // background.js reports each note as it lands. Persisting here, one note at a
  // time, is what makes a half-finished batch safe to press Send on again.
  async function onNoteStatus(u) {
    const it = notes.find((n) => n.id === u.id);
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
    const pending = pendingNow();
    if (!pending.length || sending) return;
    const retry = pending.filter((i) => i.lastError).length;
    askFirst($(".foot", p), {
      // One sentence rather than four fragments joined with `+`: a language
      // that puts the destination before the count cannot reorder a
      // concatenation, and the count is the whole point of asking.
      question: (() => {
        const all = retry === pending.length;
        const n = pending.length;
        const where = destContainer ? t("sendAskIn", SITE, destContainer, dest.name) : t("sendAskAt", SITE, dest.name);
        const what = all ? t("sendAskRetry", n) : n === 1 ? t("sendAskOne2") : t("sendAskMany", n);
        return t("sendAskJoin", what, where);
      })(),
      yes: retry === pending.length ? t("statusTryAgain") : t("sendAskYes"),
      no: t("statusNotYet"),
      before: $("#hint", p),
      onYes: (row) => {
        row.remove();
        sendBatch();
      },
    });
  }

  async function sendBatch() {
    if (sending) return;
    const pending = pendingNow();
    if (!pending.length) return;

    sending = true;
    liveStatus.clear();
    pending.forEach((n) => liveStatus.set(n.id, "queued"));
    hint = { html: t("sendTalking", esc(dest.name)), error: false };
    render();

    const r = await send({ type: "send", notes: pending, host: location.hostname, origin: location.origin });

    sending = false;
    liveStatus.clear();
    render();

    if (!r.ok) {
      say(r.error, true);
      return;
    }

    // The per-note messages already wrote each result; this is the summary.
    const stuck = notes.filter((i) => !i.sent && i.lastError);
    const failed = stuck.length;
    // A dead sign-in fails the same way however many times it is tried, so
    // offering "try again" for one is offering to waste the reviewer's
    // afternoon. When that is the whole reason nothing landed, the summary
    // says what actually has to happen instead.
    if (failed && stuck.every((i) => i.lastError.code === "auth")) {
      say(t("saySentWaiting", r.sent, failed, stuck[0].lastError.message), true);
    } else if (failed) {
      sayHtml(
        `${r.sent} sent, ${failed} still waiting. <button type="button" class="link" data-act="retry">Try ${failed === 1 ? "it" : `all ${failed}`} again</button>`,
        true,
      );
    } else if (r.parent?.url) {
      sayHtml(
        `Done. <a href="${esc(r.parent.url)}" target="_blank" style="color:#292524">Open “${esc(r.parent.name)}” in ${esc(dest.name)} ↗</a>`,
      );
      hintOnce("firstSend", {
        title: t("historyTitle"),
        html: `<a href="${esc(r.parent.url)}" target="_blank" style="color:#292524">${esc(r.parent.name)} ↗</a><br>${esc(t("sayNextTimeSame", dest.words.parent || t("destWordTask")))}`,
      });
    }
    if (r.sent) toast(`${r.sent} note${r.sent > 1 ? "s" : ""} sent to ${r.destination || dest.name}`);
  }

  chrome.runtime.onMessage.addListener((msg, _s, reply) => {
    if (msg.type === "start") mount().then(() => reply({ ok: true }));
    else if (msg.type === "stop") {
      unmount();
      reply({ ok: true });
    } else if (msg.type === "note-status") {
      onNoteStatus(msg).then(() => reply({ ok: true }));
    }
    // The recording hit its ceiling: write down what it got rather than
    // leaving a mic pulsing at a microphone nobody is speaking into.
    else if (msg.type === "voice-capped") {
      card?.voiceCapped?.();
      reply({ ok: true });
    }
    // How loud it is right now, on its way to the bars that are standing in
    // for the mic while it records.
    else if (msg.type === "voice-level") {
      card?.voiceLevel?.(msg.level);
      reply({ ok: true });
    }
    return true;
  });

  /** One note, as the report renders it. `n` is the reviewer's own number. */
  /**
   * One annotation, with whatever `prefs.fields` says it carries. The title
   * and the description are not on that list: a note with neither is not a
   * note, and there would be nothing left to read.
   */
  // The report is the sheet, on paper. t("keyReview") is what a reviewer
  // looks at before pressing the button, and a document that then arrived in
  // another language was a second design for one thing — so this is the sheet's
  // own layout (Mavcil 100-1822): a white page on the dark ground, the number
  // on a 32px disc down the margin with a thread running to the next one, the
  // labels across the top, what was said under them, and the picture it was
  // said about. Measured in px, the same as the sheet, so the preview and the
  // PDF cannot drift apart; only the page itself is in paper units, because
  // only the page is paper.
  /**
   * The cover's two drawings, from the report's own Figma. Inline rather
   * than files, because "Save as HTML" writes one self-contained page and a
   * `chrome-extension://` URL in it is a picture that only works here.
   */
  const REPORT_MARK = `<svg class="logo" viewBox="63 53 88 24" aria-hidden="true"><path d="M 72.72 55.12 C 73.62 53.62 75.79 53.62 76.68 55.12 C 77.25 56.06 78.39 56.48 79.42 56.12 C 81.07 55.55 82.73 56.95 82.46 58.67 C 82.29 59.75 82.89 60.8 83.92 61.19 C 85.55 61.82 85.93 63.95 84.61 65.1 C 83.78 65.81 83.57 67.01 84.1 67.97 C 84.95 69.49 83.86 71.37 82.12 71.4 C 81.02 71.42 80.09 72.2 79.89 73.27 C 79.55 74.99 77.52 75.73 76.16 74.63 C 75.31 73.94 74.09 73.94 73.25 74.63 C 71.89 75.73 69.85 74.99 69.52 73.27 C 69.31 72.2 68.38 71.42 67.29 71.4 C 65.54 71.37 64.46 69.49 65.3 67.97 C 65.84 67.01 65.62 65.81 64.8 65.1 C 63.48 63.95 63.86 61.82 65.48 61.19 C 66.51 60.8 67.12 59.75 66.94 58.67 C 66.67 56.95 68.33 55.55 69.98 56.12 C 71.02 56.48 72.16 56.06 72.72 55.12 Z M 94.38 58.16 C 96.2 58.16 97.61 58.79 98.62 60.05 L 98.62 58.52 L 101.98 58.52 L 101.98 71.54 L 98.62 71.54 L 98.62 70 C 97.61 71.27 96.2 71.9 94.38 71.9 C 92.64 71.9 91.15 71.24 89.9 69.92 C 88.67 68.59 88.05 66.95 88.05 65.03 C 88.05 63.1 88.67 61.48 89.9 60.16 C 91.15 58.82 92.64 58.16 94.38 58.16 Z M 147.46 58.52 L 150.41 58.52 L 150.41 61.75 L 147.46 61.75 L 147.46 67.16 C 147.46 67.61 147.58 67.94 147.8 68.15 C 148.03 68.36 148.36 68.48 148.79 68.52 C 149.23 68.54 149.77 68.52 150.41 68.49 L 150.41 71.54 C 148.1 71.8 146.47 71.58 145.51 70.89 C 144.58 70.19 144.11 68.95 144.11 67.16 L 144.11 61.75 L 141.91 61.75 C 142.44 62.72 142.7 63.81 142.7 65.03 C 142.7 66.95 142.03 68.59 140.7 69.92 C 139.36 71.24 137.73 71.9 135.8 71.9 C 133.88 71.9 132.25 71.24 130.91 69.92 C 129.59 68.59 128.93 66.95 128.93 65.03 C 128.93 63.1 129.59 61.48 130.91 60.16 C 132.25 58.82 133.88 58.16 135.8 58.16 C 137.73 58.16 139.36 58.82 140.7 60.16 C 141.16 60.62 141.54 61.11 141.84 61.64 L 141.84 58.52 L 144.11 58.52 L 144.11 55.89 L 147.46 54.88 Z M 110.44 58.16 C 111.86 58.16 113.03 58.63 113.95 59.59 C 114.89 60.54 115.36 61.86 115.36 63.54 L 115.36 71.54 L 112 71.54 L 112 63.96 C 112 63.09 111.77 62.43 111.3 61.98 C 110.83 61.51 110.2 61.28 109.42 61.28 C 108.55 61.28 107.86 61.55 107.34 62.09 C 106.82 62.62 106.56 63.43 106.56 64.51 L 106.56 71.54 L 103.2 71.54 L 103.2 58.52 L 106.56 58.52 L 106.56 59.98 C 107.38 58.76 108.67 58.16 110.44 58.16 Z M 123.64 58.16 C 125.06 58.16 126.23 58.63 127.16 59.59 C 128.09 60.54 128.56 61.86 128.56 63.54 L 128.56 71.54 L 125.2 71.54 L 125.2 63.96 C 125.2 63.09 124.97 62.43 124.5 61.98 C 124.03 61.51 123.41 61.28 122.62 61.28 C 121.76 61.28 121.06 61.55 120.54 62.09 C 120.02 62.62 119.76 63.43 119.76 64.51 L 119.76 71.54 L 116.4 71.54 L 116.4 58.52 L 119.76 58.52 L 119.76 59.98 C 120.58 58.76 121.87 58.16 123.64 58.16 Z M 95 61.36 C 93.96 61.36 93.1 61.7 92.43 62.4 C 91.75 63.07 91.41 63.95 91.41 65.03 C 91.41 66.11 91.75 66.99 92.43 67.68 C 93.1 68.36 93.96 68.7 95 68.7 C 96.04 68.7 96.9 68.36 97.58 67.68 C 98.27 66.99 98.62 66.11 98.62 65.03 C 98.62 63.95 98.27 63.07 97.58 62.4 C 96.9 61.7 96.04 61.36 95 61.36 Z M 135.8 61.43 C 134.8 61.43 133.95 61.77 133.28 62.45 C 132.62 63.13 132.29 63.99 132.29 65.03 C 132.29 66.07 132.62 66.93 133.28 67.61 C 133.95 68.28 134.8 68.62 135.8 68.62 C 136.81 68.62 137.65 68.28 138.33 67.61 C 139 66.93 139.34 66.07 139.34 65.03 C 139.34 63.99 139 63.13 138.33 62.45 C 137.65 61.77 136.81 61.43 135.8 61.43 Z M 135.8 61.43"/></svg>`;
  const REPORT_WAVE = `<svg class="wave" viewBox="0 498 595 344" preserveAspectRatio="none" aria-hidden="true"><defs><clipPath id="annotWave"><path d="M 368.8 526.63 L 30.82 498.89 C 24.99 498.41 20 503.01 20 508.86 L 20 812 C 20 817.52 24.48 822 30 822 L 565 822 C 570.52 822 575 817.52 575 812 L 575 535.39 C 575 529.87 570.52 525.39 565 525.39 L 505.54 525.39 C 495.1 525.39 485.66 531.65 481.59 541.27 L 458.93 594.89 C 457.28 598.79 452.23 599.8 449.21 596.85 L 384.85 533.95 C 380.51 529.71 374.84 527.12 368.8 526.63 Z M 368.8 526.63 "/></clipPath></defs><path d="M 368.8 526.63 L 30.82 498.89 C 24.99 498.41 20 503.01 20 508.86 L 20 812 C 20 817.52 24.48 822 30 822 L 565 822 C 570.52 822 575 817.52 575 812 L 575 535.39 C 575 529.87 570.52 525.39 565 525.39 L 505.54 525.39 C 495.1 525.39 485.66 531.65 481.59 541.27 L 458.93 594.89 C 457.28 598.79 452.23 599.8 449.21 596.85 L 384.85 533.95 C 380.51 529.71 374.84 527.12 368.8 526.63 Z M 368.8 526.63 "/><g clip-path="url(#annotWave)"><path class="crease" d="M 502.83 573.58 L 502.38 573.36 Z M 457 646.08 L 456.66 646.45 Z M 469.67 643.64 L 469.21 643.43 Z M 371.05 566.4 L 371.39 566.03 Z M 0.5 536.5 L 0.46 537 L 366.18 564.79 L 366.21 564.29 L 366.25 563.79 L 0.54 536 Z M 371.05 566.4 L 370.71 566.77 L 456.66 646.45 L 457.34 645.71 L 371.39 566.03 Z M 469.67 643.64 L 470.12 643.85 L 503.29 573.79 L 502.83 573.58 L 502.38 573.36 L 469.21 643.43 Z M 510.06 569 L 510.06 569.5 L 610.5 569.5 L 610.5 568.5 L 510.06 568.5 Z M 502.83 573.58 L 503.29 573.79 C 504.53 571.17 507.16 569.5 510.06 569.5 L 510.06 568.5 C 506.78 568.5 503.79 570.39 502.38 573.36 Z M 457 646.08 L 456.66 646.45 C 460.87 650.36 467.66 649.04 470.12 643.85 L 469.67 643.64 L 469.21 643.43 C 467.05 648 461.05 649.16 457.34 645.71 Z M 366.21 564.29 L 366.18 564.79 C 367.87 564.91 369.46 565.61 370.71 566.77 L 371.39 566.03 C 369.98 564.73 368.17 563.93 366.25 563.79 Z M 366.21 564.29 "/><path class="crease" d="M 510.83 612.08 L 510.38 611.86 Z M 465.05 685.2 L 464.72 685.57 Z M 477.48 682.54 L 477.03 682.32 Z M 366.39 602.8 L 366.36 603.3 Z M 370.99 604.7 L 371.31 604.32 Z M 0.5 575 L 0.46 575.5 L 366.36 603.3 L 366.39 602.8 L 366.43 602.3 L 0.54 574.5 Z M 370.99 604.7 L 370.66 605.08 L 464.72 685.57 L 465.05 685.2 L 465.37 684.81 L 371.31 604.32 Z M 477.48 682.54 L 477.93 682.75 L 511.29 612.29 L 510.83 612.08 L 510.38 611.86 L 477.03 682.32 Z M 518.06 607.5 L 518.06 608 L 610.5 608 L 610.5 607 L 518.06 607 Z M 510.83 612.08 L 511.29 612.29 C 512.53 609.67 515.16 608 518.06 608 L 518.06 607 C 514.78 607 511.79 608.89 510.38 611.86 Z M 465.05 685.2 L 464.72 685.57 C 468.98 689.21 475.54 687.82 477.93 682.75 L 477.48 682.54 L 477.03 682.32 C 474.91 686.79 469.13 688.03 465.37 684.81 Z M 366.39 602.8 L 366.36 603.3 C 367.94 603.42 369.45 604.04 370.66 605.08 L 370.99 604.7 L 371.31 604.32 C 369.94 603.15 368.23 602.44 366.43 602.3 Z M 366.39 602.8 "/><path class="crease" d="M 517.94 648.86 L 518.39 649.07 Z M 472.06 722.35 L 472.38 721.96 Z M 484.43 719.64 L 484.88 719.86 Z M 370.97 637.65 L 370.65 638.04 Z M 0.5 608 L 0.46 608.5 L 366.4 636.3 L 366.44 635.8 L 366.48 635.31 L 0.54 607.5 Z M 370.97 637.65 L 370.65 638.04 L 471.74 722.73 L 472.06 722.35 L 472.38 721.96 L 371.29 637.27 Z M 484.43 719.64 L 484.88 719.86 L 518.39 649.07 L 517.94 648.86 L 517.48 648.64 L 483.98 719.43 Z M 524.82 644.29 L 524.84 644.79 L 610.52 641 L 610.48 640 L 524.79 643.79 Z M 517.94 648.86 L 518.39 649.07 C 519.58 646.56 522.06 644.91 524.84 644.79 L 524.82 644.29 L 524.79 643.79 C 521.64 643.93 518.83 645.8 517.48 648.64 Z M 472.06 722.35 L 471.74 722.73 C 476.01 726.31 482.5 724.89 484.88 719.86 L 484.43 719.64 L 483.98 719.43 C 481.88 723.86 476.15 725.12 472.38 721.96 Z M 366.44 635.8 L 366.4 636.3 C 367.96 636.42 369.45 637.03 370.65 638.04 L 370.97 637.65 L 371.29 637.27 C 369.93 636.12 368.25 635.44 366.48 635.31 Z M 366.44 635.8 "/></g></svg>`;

  const CSS_REPORT = `@page{size:PAGESIZE;margin:18mm 16mm}
/* The cover is a page of its own and bleeds to the paper's edge, which is
   outside the box every other page's margin leaves — a negative margin will
   not reach there, because Chrome clips print content to that box. A page of
   its own, with no margin at all, is the one thing that will. */
@page cover{margin:0}
@font-face{font-family:"Annot Inter";src:url("fonts/inter-latin.woff2") format("woff2");font-weight:400 700;font-display:swap;unicode-range:U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD}@font-face{font-family:"Annot Inter";src:url("fonts/inter-latin-ext.woff2") format("woff2");font-weight:400 700;font-display:swap;unicode-range:U+0100-02BA,U+02BD-02C5,U+02C7-02CC,U+02CE-02D7,U+02DD-02FF,U+0304,U+0308,U+0329,U+1D00-1DBF,U+1E00-1E9F,U+1EF2-1EFF,U+2020,U+20A0-20AB,U+20AD-20C0,U+2113,U+2C60-2C7F,U+A720-A7FF}
:root{--annot-font:"Annot Inter",Inter,system-ui,sans-serif;--ink:#0c0a09;--body:#292524;--quiet:#6b6b6b;--faint:#a8a29e;--rule:#e7e5e4;--pad:16mm;--padY:18mm;--coverPad:22mm;--wave:121mm}
*{box-sizing:border-box}
/* The dark ground the sheet stands on, so the preview and this tab are the
   same room. */
body{margin:0;background:#1c1917;color:var(--ink);font:400 15px/22px var(--annot-font);-webkit-font-smoothing:antialiased}
.bar{position:sticky;top:0;z-index:4;max-width:760px;margin:0 auto;padding:24px 0 12px;display:flex;gap:8px;
background:linear-gradient(#1c1917 72%,rgba(28,25,23,0))}
.bar button{background:rgba(255,255,255,.12);color:#fff;border:0;border-radius:999px;padding:10px 20px;font:500 14px/20px var(--annot-font);cursor:pointer}
.bar button:hover{background:rgba(255,255,255,.24)}
main{max-width:760px;margin:0 auto 64px;background:#fff;border-radius:10px;box-shadow:0 24px 70px rgba(0,0,0,.45);overflow:hidden}

/* ---- the cover: its own sheet, to its own Figma.
   It was the top of the first page, on the grounds that five annotations do
   not earn a sheet of paper with a title on it. They do when the thing is
   handed to somebody: a report with a cover is a document, and one without is
   a printout. */
.cover{position:relative;z-index:2;background:#fff;min-height:1000px;display:flex;flex-direction:column;
padding:var(--padY) var(--coverPad) 0;overflow:hidden}
.cover .logo{display:block;width:88px;height:24px;flex:none;fill:#000}
/* The type stops where the drawing starts: it used to be centred in the
   whole sheet and the last line of it ran under the black. */
.cover .lead{flex:1 1 auto;display:flex;flex-direction:column;justify-content:flex-end;padding:40px 0 calc(var(--wave) + 14mm)}
.cover h1{margin:0;font:300 68px/1.05 var(--annot-font);letter-spacing:-2.4px;color:#000}
.cover .site{margin:14px 0 0;font:400 13px/20px var(--annot-font);color:#000;overflow-wrap:anywhere}
.cover .about{margin:26px 0 0;font:400 12px/18px var(--annot-font);color:var(--faint);max-width:52ch;overflow-wrap:anywhere}
/* What the reader is holding, as facts rather than one grey run of words
   joined with middots. A title page: each thing has a name and a value, and
   they line up. */
.cover .facts{margin:30px 0 0;padding:20px 0 0;border-top:1px solid var(--rule);
display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:16px 40px;max-width:520px}
.cover .facts dt{margin:0;font:500 9px/14px var(--annot-font);letter-spacing:.14em;text-transform:uppercase;color:var(--faint)}
.cover .facts dd{margin:2px 0 0;font:400 14px/20px var(--annot-font);color:#000;overflow-wrap:anywhere}
.cover .facts a{color:#000}
.cover .foot{position:relative;z-index:1;margin:0;padding:0 0 16mm;text-align:center;
font:500 8px/12px var(--annot-font);letter-spacing:.24em;text-transform:uppercase;color:#fff}
/* Full width whatever the sheet's padding is, and under the type. */
.cover .wave{position:absolute;left:0;right:0;bottom:0;width:100%;height:var(--wave);display:block}
.cover .wave path{fill:#000}
.cover .wave .crease{fill:#fff}

/* ---- every page but the cover */
.pages{padding:0 var(--pad) var(--padY)}
.runhead{display:flex;align-items:baseline;justify-content:space-between;gap:20px;
padding:var(--padY) 0 10px;border-bottom:1px solid var(--rule);
font:400 13px/20px var(--annot-font);color:#000}
.runhead .when{flex:none;color:var(--body)}
.runhead a{color:inherit;text-decoration:none}
.runfoot{padding:22px 0 0;text-align:center;font:500 8px/12px var(--annot-font);letter-spacing:.24em;text-transform:uppercase;color:#d6d3d1}

/* ---- a screen, and a group inside it */
.grp{margin:24px 0 12px;font:500 11px/16px var(--annot-font);letter-spacing:.12em;text-transform:uppercase;color:var(--faint);break-after:avoid;page-break-after:avoid}
.grp span{margin-left:6px;letter-spacing:0}

/* ---- the run, and one annotation in it */
.run{list-style:none;margin:0;padding:0}
.entry{display:grid;grid-template-columns:24px 1fr;gap:14px;padding:22px 0;border-bottom:1px solid var(--rule)}
.entry:last-child{border-bottom:0}
/* The disc is drawn rather than filled in: Chrome’s print dialog has
   "Background graphics" off by default, and a background is exactly what
   that takes away — so the number lost its disc and printed as a pale grey
   figure against the page, which is the one thing on an annotation a reader
   counts by. An SVG is foreground, the way the cover’s drawing is, and it
   survives the checkbox either way. */
.n{position:relative;width:24px;height:24px;margin-top:1px;flex:none;color:#fff;
display:flex;align-items:center;justify-content:center;font:700 11px/1 var(--annot-font);font-variant-numeric:tabular-nums}
.n svg{position:absolute;inset:0;width:100%;height:100%;fill:#000}
/* Both are positioned, so the later one in the markup is the one on top: a
   plain text node would be in flow, which paints under the disc. */
.n i{position:relative;font-style:normal}
.said>h3{margin:0;font:500 15px/22px var(--annot-font);color:#000;break-after:avoid;page-break-after:avoid}
.said>p{margin:0;font:400 15px/22px var(--annot-font);color:#000;white-space:pre-wrap}
/* The fields an annotation carries, each as its own tag: they were a run of
   grey words joined with middots, which is one sentence to read rather than
   four things to glance at. */
.said>p.tags{margin:8px 0 0;display:flex;flex-wrap:wrap;gap:4px 18px;
font:400 13px/20px var(--annot-font);color:var(--quiet);white-space:normal;overflow-wrap:anywhere}
.tag.must{color:#dc2626}
.tag.nice{color:#16a34a}
.tag.state{color:var(--body);font-weight:500}
/* The route is what the reader looks for last and is the longest of them, so
   it has the line to itself. */
.tags .route{flex:1 0 100%}
/* A picture is evidence, not a poster: it never owns a page on its own. */
.shot{margin:14px 0 0;padding:0;background:#ececec;border-radius:12px;overflow:hidden;width:fit-content;max-width:100%}
.shot img{display:block;width:auto;height:auto;max-width:100%;max-height:720px}
figcaption{padding:0 14px 10px;font:400 12px/16px var(--annot-font);color:var(--faint)}
.shots{display:flex;gap:14px;align-items:flex-start}
.shots .shot{flex:1 1 0;min-width:0}
.shots img{max-height:280px}
.said>p.missing{margin:10px 0 0;font:400 13px/20px var(--annot-font);color:var(--faint)}
@media (max-width:820px){main{border-radius:0}:root{--pad:20px;--padY:28px;--coverPad:20px}.cover h1{font-size:48px;letter-spacing:-1.6px}.bar{padding-left:20px;padding-right:20px}}
@media print{
body{background:#fff}
main{max-width:none;margin:0;border-radius:0;box-shadow:none;overflow:visible}
.bar{display:none}
a{color:inherit}
/* The head and the foot are printed once, where they fall, rather than fixed
   to every page: a fixed element reserves no space when Chrome prints, so the
   first annotation was laid out under the head and lost its first line — and
   the date, pinned to a page box the content no longer filled, ran off the
   right edge. */
.pages{padding:0}
.runhead{padding-top:0}
.run,.grp{padding-top:0}
.runfoot{margin-top:6mm}
/* The cover bleeds to the paper's edge, which means out of the page box the
   margin leaves — so it takes that margin back and adds it to its own size. */
.cover{page:cover;break-after:page;page-break-after:always;min-height:0;height:100vh;margin:0;padding:var(--padY) var(--coverPad) 0}
/* An annotation goes on one page. It used to be allowed to break so a tall
one did not leave half a sheet blank, and what that actually did was put the
words at the top of one page and the picture they are about alone on the next,
with the rest of the first page empty anyway. */
.entry{break-inside:avoid;page-break-inside:avoid}
.said>h3{break-after:avoid;page-break-after:avoid}
.shot{break-inside:avoid;page-break-inside:avoid}
/* Two annotations to a page when both carry a picture, which is what the
   design shows: at 105mm one of them filled the sheet on its own. */
.shot img{max-height:170mm}
.shots img{max-height:62mm}
}`;

  // What every annotation in this report has in common. Set by `reportHtml`
  // before it builds any of them, and empty when they disagree — in which case
  // each one prints its own.
  /**
   * The pictures this report is carrying, each already sized for the page.
   * Set while one is being built and null the rest of the time, because
   * `reportNote` is also what the preview and the tests read.
   */
  let oneAuthor = "";
  let oneBrowser = "";
  let oneScreen = "";
  /** Just the browser, which is what two annotations can actually share. */
  const justBrowser = (it) => String(it.meta?.browser || "");
  /**
   * Which screen it was written at, when the device has not already said so.
   *
   * A note taken on the wall records its viewport as "402×874 iPhone 16 Pro
   * (device frame)" and its device as "iPhone 16 Pro 402×874", so the line
   * read `iPhone 16 Pro 402×874 · … · 402×874 iPhone 16 Pro (device frame)` —
   * the same phone twice, in two spellings, four words apart.
   */
  const justScreen = (it) => (it.device ? "" : screenSize(it.meta?.viewport));

  function reportNote(it, n) {
    const f = fields();
    // Everything an annotation carries, each as its own tag rather than a run
    // of grey words joined with middots: four things to glance at instead of
    // one sentence to read.
    const tags = [];
    if (f.priority && it.priority)
      tags.push(`<span class="tag ${priorityClass(it.priority)}"># ${esc(priorityName(it.priority))}</span>`);
    if (f.labels) for (const l of it.labels) tags.push(`<span class="tag"># ${esc(l)}</span>`);
    if (f.element) tags.push(`<span class="tag"># ${esc(it.element)}</span>`);
    // Which screen it was written on, and how big it was: a device when there
    // was one, and the desktop's own size when there was not. Both of these
    // and the browser were held back whenever every annotation agreed, on the
    // reading that the cover had already said it — which left the only two
    // facts that say *what was being looked at* off every annotation in a
    // review done on one machine, which is most of them. The cover still says
    // it once; an annotation is also read on its own.
    if (f.device) {
      const size = it.device ? esc(it.device) : justScreen(it) ? `Desktop (${esc(justScreen(it))})` : "";
      if (size) tags.push(`<span class="tag"># ${size}</span>`);
    }
    if (f.browser && justBrowser(it)) tags.push(`<span class="tag"># ${esc(justBrowser(it).split("/")[0])}</span>`);
    // Who wrote it is still the cover's, because a name is not what a reader
    // is checking an annotation against.
    if (f.author && it.author_name && it.author_name !== oneAuthor)
      tags.push(`<span class="tag"># ${esc(it.author_name)}</span>`);
    if (it.sent) tags.push(`<span class="tag state"># In ${esc(dest.name)}</span>`);
    // Last and on its own line: the longest of them, and the one a reader
    // looks for last.
    if (f.page) tags.push(`<span class="tag route"># ${esc(routeOf(it.page_url))}</span>`);

    // The picture is named rather than carried. A hundred annotations inlined
    // is a twenty-eight megabyte string built here, written to storage, read
    // back and parsed — three copies of every screenshot to show one. The
    // report page reads `shot:<id>` itself, so there is one, and it sizes
    // them for the page there rather than holding a second set here.
    // `decoding="async"` keeps the decode off the parse; `loading="lazy"`
    // was tried with it and taken out again — it bought four per cent of
    // the open and left every picture past the fold unloaded, which is a
    // document that cannot be saved as one file or printed whole without
    // first being scrolled through.
    const picture = (which, caption) =>
      `<figure class="shot"><img data-pic="${esc(it.id)}" data-of="${which}" alt="" decoding="async">${caption ? `<figcaption>${caption}</figcaption>` : ""}</figure>`;
    return `<li class="entry">
      <span class="n"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="12"/></svg><i>${n}</i></span>
      <div class="said">
        <h3>${esc(it.title)}</h3>
        ${it.desc ? `<p>${esc(it.desc)}</p>` : ""}
        ${tags.length ? `<p class="tags">${tags.join("")}</p>` : ""}
        ${f.screenshot && safeShot(it.ref) ? picture("ref", t("pastedWithAnnotation")) : ""}
        ${
          !f.screenshot
            ? // Pictures are switched off for every annotation: nothing is
              // missing, so nothing is said.
              ""
            : safeShot(it.screenshot)
              ? safeShot(it.after)
                ? `<div class="shots">${picture("screenshot", t("shotBefore2"))}${picture("after", t("shotAfter2"))}</div>`
                : picture("screenshot", "")
              : // The sheet says so rather than leaving a gap, and a reader
                // holding the document cannot ask why the picture is missing.
                `<p class="missing">${t("noShotSheet")}</p>`
        }
      </div>
    </li>`;
  }

  /**
   * Notes grouped by priority, what is wanted most first. A note without one
   * comes last under its own heading rather than being dropped.
   */
  // One run of entries, threaded together. The thread belongs inside a run and
  // never crosses a heading, the way the panel's connector never does — so a
  // grouping is a heading over a run of its own rather than a line drawn
  // through it.
  const reportRun = (rows) => `<ol class="run">${rows.map(({ it, n }) => reportNote(it, n)).join("")}</ol>`;

  function reportGroups(list, tag = "h2") {
    const groups = [...priorities(), { id: null, name: t("priorityNone") }];
    const held = groups
      .map((g) => ({ g, rows: list.filter(({ it }) => (it.priority || null) === g.id) }))
      .filter(({ rows }) => rows.length);
    // A grouping that gathers nothing is not a grouping. Four headings over
    // four annotations is four lines saying what the tag beside each of them
    // already says — and one heading over everything is a label on the whole
    // page, which is why a single bucket is no grouping either however many
    // it holds: "No priority 3" over three unprioritised annotations tells a
    // reader what the cover told them.
    if (held.length < 2 || !held.some(({ rows }) => rows.length > 1)) return reportRun(list);
    return held
      .map(({ g, rows }) => `<${tag} class="grp">${esc(g.name)}<span>${rows.length}</span></${tag}>${reportRun(rows)}`)
      .join("");
  }

  /**
   * One run of annotations, in the order the panel is showing.
   *
   * A review that wandered across pages used to read as one section per page,
   * with the route as a heading over each. The route is on the annotation
   * itself now, in the line of tags under what was written — which is where
   * the design puts it, and where it is read without having to look up the
   * page for the section you are in. Priority is still a heading, because
   * that is the one grouping a reader acts on.
   */
  function reportBody(rows) {
    return reportGroups(rows);
  }

  /** What the list has been narrowed to, said in the report's own words. */
  function narrowing() {
    const bits = [];
    if (filter !== "all") bits.push(filters().find((f) => f.id === filter)?.name || filter);
    if (onLabels.size) bits.push([...onLabels].join(" or "));
    if (asked().length) bits.push(`“${query.trim()}”`);
    return bits.join(" · ");
  }

  /**
   * `rows` is what the panel is showing — a filter and a search are how a
   * reviewer says which notes they mean, and a report that quietly includes
   * the other four is a report they have to explain.
   */
  /**
   * The report, as a document rather than as a page that was printed.
   *
   * It was a column of rounded white cards on a grey ground — which is what
   * the panel is, and what a reader holding paper has no use for. A document
   * has a cover, rules between its parts and margins that belong to the sheet:
   * millimetres and points here rather than pixels, because that is what the
   * page is measured in. The cards are gone; an annotation is a rule and some
   * space, and the numbers run down the margin.
   *
   * `rows` is what the panel is showing — a filter and a search are how a
   * reviewer says which notes they mean, and a report that quietly includes
   * the other four is a report they have to explain.
   */
  function reportHtml(rows) {
    const when = new Date().toLocaleDateString(undefined, { day: "numeric", month: "long", year: "numeric" });
    // One reviewer, one browser: say it once on the cover instead of under
    // every annotation. `only` is the value when they all share it, "" when
    // they do not — and then each annotation carries its own again.
    const only = (of) => {
      const all = new Set(rows.map(({ it }) => of(it)).filter(Boolean));
      return all.size === 1 ? [...all][0] : "";
    };
    oneAuthor = only((it) => it.author_name);
    oneBrowser = only(justBrowser);
    // Not `justScreen`, which is empty for a note written on a device because
    // the device has already said it on the annotation. `only` drops empties
    // so that one annotation missing a browser does not stop the rest from
    // agreeing — and an empty screen is not a missing fact here, it is a
    // *different* screen. A review of one desktop note and one written on a
    // phone had the cover telling the reader every annotation was written at
    // the desktop's size.
    oneScreen = only((it) => it.device || justScreen(it));
    const counted = priorities()
      .map((p) => ({ p, n: rows.filter(({ it }) => it.priority === p.id).length }))
      .filter(({ n }) => n);
    const none = rows.filter(({ it }) => !it.priority).length;
    // What the reader is holding, before they read any of it.
    const tally = [
      ...counted.map(({ p, n }) => `<b>${n}</b> ${esc(p.name.toLowerCase())}`),
      none ? `<b>${none}</b> unprioritised` : "",
    ].filter(Boolean);
    // Where they went, when they have gone: the cover is the one place a
    // reader can be handed the link without opening an annotation.
    const parent = rows.map(({ it }) => it.sent).find((sent) => sent?.url);
    // What the reader is holding, as facts rather than as one grey run of
    // words joined with middots: a title page, where each thing has a name
    // and a value and they line up.
    const fact = (label, value) => (value ? `<div><dt>${esc(label)}</dt><dd>${value}</dd></div>` : "");
    const facts = [
      fact(
        t("coverAnnotations"),
        rows.length === notes.length ? `${notes.length}` : t("coverOfMany", rows.length, notes.length),
      ),
      fact(t("coverWhen"), esc(when)),
      fields().author && oneAuthor ? fact(t("coverBy"), esc(oneAuthor)) : "",
      fields().browser && (oneBrowser || oneScreen)
        ? fact(t("coverOn"), [oneBrowser, oneScreen].filter(Boolean).map(esc).join(" · "))
        : "",
      tally.length ? fact(t("coverWanted"), tally.join(" · ")) : "",
      rows.length !== notes.length && narrowing() ? fact(t("coverNarrowed"), esc(narrowing())) : "",
      parent
        ? fact(
            t("coverLanded"),
            `<a href="${esc(safeUrl(parent.url))}">${esc(parent.gid ? dest.name : parent.url)}</a>`,
          )
        : "",
    ]
      .filter(Boolean)
      .join("");
    // The annotations keep the numbers they have on the prototype, so a
    // grouped report counts 1, 3, 2. That is deliberate and it looks like a
    // mistake, which is a line of type cheaper to write than to explain twice.
    const numbering = rows.length > 1 ? t("reportNumbering") : "";

    return `<!doctype html><html><head><meta charset="utf-8"><title>${esc(t("reportDocTitle", SITE))}</title>
<style>${CSS_REPORT.replace("PAGESIZE", prefs.reports.pageSize === "Letter" ? "Letter" : "A4")}</style></head><body>
<div class="bar"><button id="printBtn">${t("reportSavePdf")}</button><button id="saveBtn">${t("reportSaveHtml")}</button></div>
<main>
<section class="cover">
  ${REPORT_MARK}
  <div class="lead">
    <h1>${t("reportCoverTitle")}</h1>
    <p class="site">${esc(location.origin)}</p>
    <dl class="facts">${facts}</dl>
    ${numbering ? `<p class="about">${esc(numbering)}</p>` : ""}
  </div>
  ${REPORT_WAVE}
  <p class="foot">${t("reportPoweredBy")}</p>
</section>
<div class="pages">
  <div class="runhead"><a href="${esc(location.origin)}">${esc(location.origin)}</a><span class="when">${esc(when)}</span></div>
  ${reportBody(rows)}
  <p class="runfoot">${t("reportPoweredBy")}</p>
</div>
</main></body></html>`;
  }

  // `sticky` is for a mode rather than an event: something the reviewer is in
  // the middle of, which has to keep saying so until it is over. The caller
  // owns what it gets back and is the one that takes it away.
  function toast(m, { sticky = false } = {}) {
    // Shifted only when the page was actually pushed. Below `PUSH_MIN` the
    // panel stands over the page instead, and centring in the sliver left
    // beside it put the toast half off the right of the window — on a
    // 420px window there is no sliver to centre anything in.
    const beside = panelOpen && panelWidth() && innerWidth - panelWidth() >= PUSH_MIN;
    const note = el("div", "toast" + (beside ? " shifted" : ""), `<i></i>${esc(m)}`);
    root.appendChild(note);
    if (sticky) return note;
    setTimeout(() => {
      note.classList.add("out");
      setTimeout(() => note.remove(), 200);
    }, 2600);
  }

  chrome.storage.local.get("activeOrigins").then(({ activeOrigins = [] }) => {
    if (activeOrigins.includes(location.origin)) mount();
  });
})();
