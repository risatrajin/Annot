// Annot background: the only file that talks to a destination's API.
//
// Everything destination-neutral lives here — pacing, retries, credential
// storage and renewal, the resumable send loop, screenshots, the report tab.
// Everything destination-specific lives in destinations/<kind>.js behind the
// adapter interface. Adding a destination should not need a line in this file.

import { ADAPTERS, CATALOG, adapterFor } from "./destinations/index.js";
import { rewrite, transcribe, providerList } from "./writing.js";

// --- annot:config --- (test builds merge an override in here; see test/build.mjs)
const CONFIG = {
  // Retries and pacing apply to every destination.
  retries: 4,
  backoffMs: 500,
  maxBackoffMs: 8000,
  perMinute: 140,
  attachmentGapMs: 350,
  // Where the extension lives once it is listed. Placeholder until then; the
  // "Invite your team" copy pastes it.
  storeUrl: "https://chrome.google.com/webstore/detail/REPLACE_WITH_STORE_ID",
  // Writing help only ever talks to the provider the reviewer picked, with
  // the key they supplied, after they pressed a button.
  // `hearModel` is the one that turns a recording into words; a provider
  // without one cannot, and says so rather than failing on a press.
  // A model id is the one thing here with an expiry date on it. Google
  // retired `gemini-2.0-flash` and answered every press with a paragraph
  // naming its replacement, which is a feature that breaks on a date nobody
  // here chose — so where a provider publishes a name that always points at
  // its current model, that is the name used, and the retirement is theirs to
  // handle rather than ours. Google, Mistral and DeepSeek have one. The rest
  // are pinned: when one of those goes it is a line changed here, which for
  // an extension the store updates is a day rather than a release anybody has
  // to think about. It was briefly a field in Settings — a developer's
  // control on a designer's screen, insurance against something the floating
  // names had already stopped happening.
  writing: {
    anthropic: { apiBase: "https://api.anthropic.com/v1", model: "claude-sonnet-5" },
    openai: { apiBase: "https://api.openai.com/v1", model: "gpt-4o-mini", hearModel: "whisper-1" },
    google: { apiBase: "https://generativelanguage.googleapis.com/v1beta", model: "gemini-flash-latest" },
    groq: {
      apiBase: "https://api.groq.com/openai/v1",
      model: "llama-3.3-70b-versatile",
      hearModel: "whisper-large-v3-turbo",
    },
    mistral: { apiBase: "https://api.mistral.ai/v1", model: "mistral-small-latest", hearModel: "voxtral-mini-latest" },
    kimi: { apiBase: "https://api.moonshot.ai/v1", model: "kimi-k2-turbo-preview" },
    deepseek: { apiBase: "https://api.deepseek.com/v1", model: "deepseek-chat" },
  },
  destinations: {
    asana: {
      apiBase: "https://app.asana.com/api/1.0",
      oauthAuthorizeUrl: "https://app.asana.com/-/oauth_authorize",
      oauthTokenUrl: "https://app.asana.com/-/oauth_token",
      oauthRevokeUrl: "https://app.asana.com/-/oauth_revoke",
      // Client id of the Asana app for this listing. Empty in the repo: fill it
      // in before publishing, or Connect offers the token path only. PKCE is
      // used, so there is no client secret to ship.
      oauthClientId: "",
    },
    gdocs: {
      docBase: "https://docs.googleapis.com/v1",
      driveBase: "https://www.googleapis.com/drive/v3",
      uploadBase: "https://www.googleapis.com/upload/drive/v3",
      userinfoUrl: "https://openidconnect.googleapis.com/v1/userinfo",
      docUrl: "https://docs.google.com/document/d/",
      fileUrl: "https://drive.google.com/file/d/",
      oauthAuthorizeUrl: "https://accounts.google.com/o/oauth2/v2/auth",
      oauthTokenUrl: "https://oauth2.googleapis.com/token",
      oauthRevokeUrl: "https://oauth2.googleapis.com/revoke",
      // drive.file is the narrow one: it reaches the files Annot itself made
      // and nothing else in the reviewer's Drive.
      scopes:
        "https://www.googleapis.com/auth/documents https://www.googleapis.com/auth/drive.file openid email profile",
      // Filled in before publishing, like Asana's. PKCE is used either way;
      // see the note in destinations/gdocs.js about what Google's installed-app
      // "secret" actually is.
      oauthClientId: "",
      oauthClientSecret: "",
    },
    notion: { apiBase: "https://api.notion.com/v1" },
    clickup: { apiBase: "https://api.clickup.com/api/v2" },
  },
};
// --- annot:config:end ---

// There is no popup: everything it used to hold is in the panel's Settings,
// so that is where the copy sends anyone who has to fix something.
/** Every word a reviewer reads out of this file. See `t` in content.js. */
const t = (key, ...subs) => chrome.i18n.getMessage(key, subs.length ? subs.map(String) : undefined) || key;

const WHERE = t("bgWhere");
const NOT_CONNECTED = t("bgNotConnected", WHERE);
const SIGN_IN_AGAIN = (name) => t("bgSignInAgain", name, WHERE);
const REJECTED = (name) => t("bgRejected", name, WHERE);
/**
 * A credential failure, marked as one. "Try again" is useless advice for a
 * dead sign-in — it will fail the same way every time — so the panel has to be
 * able to tell this apart from a server that was briefly unhappy, and reading
 * the sentence to find out is not a way to tell anything apart.
 */
const authError = (message) => Object.assign(new Error(message), { code: "auth" });

// ---- the stored destination ----------------------------------------------
// sync.destination = { kind, auth, container }
//   auth      whatever the adapter returned from connect(); opaque here
//   container { id, name, group } — the project/board/repo notes land in
// sync.me     = { id, name, email, groups } — who the reviewer is over there

const DEST_KEY = "destination";
const LEGACY_KEYS = ["token", "auth", "project", "projectName", "workspace", "workspaces"];

/** Reads sync.destination, migrating anything an older Annot left behind. */
async function readDestination() {
  const s = await chrome.storage.sync.get([DEST_KEY, ...LEGACY_KEYS, "me"]);
  if (s[DEST_KEY]) return s[DEST_KEY];

  // 0.2.0 kept a bare Asana credential in sync.auth and the project alongside.
  // 0.1.0 kept a personal access token as a plain string in sync.token.
  const auth = s.auth
    ? { ...s.auth, method: s.auth.method || s.auth.kind }
    : s.token
      ? { method: "pat", token: s.token }
      : null;
  if (!auth) return null;
  delete auth.kind;

  const migrated = {
    kind: "asana",
    auth,
    container: s.project ? { id: s.project, name: s.projectName || "", group: { id: s.workspace, name: "" } } : null,
  };
  const me = s.me
    ? {
        id: s.me.gid || s.me.id,
        name: s.me.name,
        email: s.me.email,
        groups: (s.workspaces || []).map((w) => ({ id: w.gid, name: w.name })),
      }
    : null;

  await chrome.storage.sync.set(me ? { [DEST_KEY]: migrated, me } : { [DEST_KEY]: migrated });
  await chrome.storage.sync.remove(LEGACY_KEYS);
  return migrated;
}

const writeDestination = (destination) => chrome.storage.sync.set({ [DEST_KEY]: destination });

async function forgetDestination(keepKind) {
  // The tool goes; the reviewer's name stays. It was theirs before any tool
  // was connected and it is what the report is signed with.
  const { me } = await chrome.storage.sync.get("me");
  await chrome.storage.sync.remove([DEST_KEY, "me", ...LEGACY_KEYS]);
  if (me?.name) await chrome.storage.sync.set({ me: { name: me.name } });
  if (keepKind) await writeDestination({ kind: keepKind, auth: null, container: null });
}

/**
 * The reviewer's name, typed into the modal on their first review. Its
 * presence is what "the first run is done" means — there is no separate flag,
 * and any sync.onboarding an older build left behind is ignored.
 * A connected tool later replaces it with its own identity.
 */
async function setReviewer(name) {
  const clean = String(name || "")
    .trim()
    .slice(0, 80);
  if (!clean) throw new Error(t("bgTypeName"));
  const { me } = await chrome.storage.sync.get("me");
  // What is handed back is what was stored, not just the name: a picture
  // chosen on the first run is part of `me` by the time the name is typed,
  // and returning `{ name }` alone took it off the bar until the next reload.
  const next = { ...(me || {}), name: clean };
  await chrome.storage.sync.set({ me: next });
  return next;
}

// ---- the toolbar button ---------------------------------------------------
// There is no popup. Clicking the icon switches review on for the site in the
// active tab, and the bar appears at the bottom of the page itself.

/**
 * The toolbar button used to return quietly on a page it cannot inject into —
 * a chrome:// tab, the Web Store, a PDF — which reads as a broken extension.
 * It says so on the icon instead, for as long as that tab is in front.
 */
async function cannotReview(tabId, why) {
  try {
    await chrome.action.setBadgeText({ tabId, text: "—" });
    await chrome.action.setBadgeBackgroundColor({ tabId, color: "#a72027" });
    await chrome.action.setTitle({ tabId, title: t("bgBadgeWhy", why) });
  } catch {
    /* the tab went away; nothing to say it to */
  }
}

async function clearBadge(tabId) {
  try {
    await chrome.action.setBadgeText({ tabId, text: "" });
    await chrome.action.setTitle({ tabId, title: t("bgBadgeIdle") });
  } catch {
    /* same */
  }
}

async function toggleReview(tab) {
  let origin;
  try {
    origin = new URL(tab.url).origin;
  } catch {
    origin = null;
  }
  if (!origin || !/^https?:/.test(origin)) {
    return cannotReview(tab.id, "this page cannot be reviewed. Open the prototype at its http:// or https:// address.");
  }

  const { activeOrigins = [] } = await chrome.storage.local.get("activeOrigins");
  const on = activeOrigins.includes(origin);
  await chrome.storage.local.set({
    activeOrigins: on ? activeOrigins.filter((o) => o !== origin) : [...activeOrigins, origin],
  });

  try {
    await chrome.tabs.sendMessage(tab.id, { type: on ? "stop" : "start" });
  } catch {
    // The content script is not in this tab yet — a page that was already open
    // when Annot was installed, say.
    try {
      await chrome.scripting.executeScript({
        target: { tabId: tab.id },
        files: ["loops.js", "avatar.js", "styles.js", "anchor.js", "content.js"],
      });
      if (!on) await chrome.tabs.sendMessage(tab.id, { type: "start" });
    } catch (err) {
      // Injection refused: an extension gallery, a file:// page without
      // permission, a tab that is still loading its error page.
      await chrome.storage.local.set({ activeOrigins });
      return cannotReview(tab.id, t("bgCannotOpen", err.message));
    }
  }
  await clearBadge(tab.id);
}

chrome.action.onClicked.addListener(toggleReview);

// ---- preferences ----------------------------------------------------------
// sync, so they follow the reviewer between machines. The API key lives in
// here and is read only by writing.js — settings() never returns it.

const PREFS_KEY = "prefs";
const DEFAULT_PREFS = {
  // `use` is which of the three the key is spent on. All three the moment
  // there is a key — one key, three things — and each one the reviewer's to
  // switch off, which is not the same as having no key at all.
  writing: {
    mode: "off" /* or "key" */,
    provider: "anthropic",
    key: "",
    use: { tidy: true, summary: true, mic: true },
    // What the last check said. A key that is stored is not a key that works
    // — it can be mistyped, revoked, or perfectly good and pointed at a model
    // the provider has since retired — and "there is something in the field"
    // was the only thing Annot knew. Cleared whenever the key, the provider
    // or the model changes, because none of those has been checked yet.
    checked: null,
  },
  // Which devices the wall shows. null means all of them.
  viewport: { devices: null },
  reports: {
    labels: ["Bug", "Design", "Copy", "Question", "Idea"],
    pageSize: "A4",
    crop: "context",
  },
  // What an annotation carries wherever it is read: the report, and the body
  // of whatever is created at the destination. Each is one line that can be
  // taken off — a review for a client is not the review the team reads, and
  // the difference between them is which of these are on.
  fields: {
    screenshot: true,
    element: true,
    page: true,
    device: true,
    priority: true,
    labels: true,
    author: true,
    browser: true,
  },
  // What a new annotation starts as. Empty means nothing is picked, which is
  // what it was before there was a choice.
  compose: { label: "", priority: "" },
  // The overlay's own size. Three steps each, because a slider over a number
  // nobody can picture is a way of asking the reviewer to guess.
  look: { markers: "medium", panel: "medium", text: "medium", cursor: "crosshair" },
  destinations: { autoSend: false },
};

const mergePrefs = (base, patch) => {
  const out = { ...base };
  for (const [k, v] of Object.entries(patch || {})) {
    out[k] = v && typeof v === "object" && !Array.isArray(v) ? mergePrefs(base[k] || {}, v) : v;
  }
  return out;
};

async function readPrefs() {
  const { [PREFS_KEY]: saved } = await chrome.storage.sync.get(PREFS_KEY);
  const prefs = mergePrefs(DEFAULT_PREFS, saved || {});
  // 0.3.0 offered Chrome's own on-device model as a third mode. It is gone;
  // anyone left on it lands back on off rather than on something that cannot
  // run.
  if (prefs.writing.mode !== "off" && prefs.writing.mode !== "key") prefs.writing.mode = "off";
  // Before 0.6.0 the only two of these were reports.screenshots and
  // reports.reporter, and they meant the report alone. They mean the same two
  // lines now, everywhere an annotation is read, so anyone who turned one off
  // keeps it off; the old keys stay in storage and are not read again.
  const was = saved?.reports || {};
  if (was.screenshots === false && saved?.fields?.screenshot === undefined) prefs.fields.screenshot = false;
  if (was.reporter === false && saved?.fields?.author === undefined) prefs.fields.author = false;
  return prefs;
}

async function writePrefs(patch) {
  const next = mergePrefs(await readPrefs(), patch);
  await chrome.storage.sync.set({ [PREFS_KEY]: next });
  return next;
}

/** Preferences as the overlay may see them: the key is replaced by a flag. */
function publicPrefs(prefs) {
  const { key, ...writing } = prefs.writing;
  return { ...prefs, writing: { ...writing, hasKey: !!key } };
}

// ---- the reviewer's picture -----------------------------------------------
// chrome.storage.sync allows 8 KB per item and sync.me holds the name too, so
// a picture has to be small. It arrives already cropped and scaled by the
// overlay; this only refuses one that would not fit.
const AVATAR_LIMIT = 6000;

async function setAvatar(dataUrl) {
  const { me } = await chrome.storage.sync.get("me");
  if (!dataUrl) {
    const { avatar, ...rest } = me || {};
    await chrome.storage.sync.set({ me: rest });
    return rest;
  }
  if (!/^data:image\/(png|jpeg|webp);base64,/.test(dataUrl)) throw new Error(t("bgNotAnImage"));
  if (dataUrl.length > AVATAR_LIMIT) throw new Error(t("bgPictureTooBig"));
  const next = { ...(me || {}), avatar: dataUrl };
  await chrome.storage.sync.set({ me: next });
  return next;
}

// ---- pacing and retries ---------------------------------------------------
// A destination answers 429 when the reviewer goes over its rate limit, and 5xx
// when it is having a bad day. Both are worth waiting out rather than failing
// the batch.

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const isRetryable = (status) => status === 408 || status === 429 || (status >= 500 && status < 600);

const rate = { hits: [], lastUpload: 0 };

/** Blocks until one more request stays inside the destination's limits. */
async function pace(limits, isUpload) {
  const now = Date.now();
  rate.hits = rate.hits.filter((at) => now - at < 60_000);
  if (rate.hits.length >= limits.perMinute) {
    await sleep(60_000 - (now - rate.hits[0]) + 50);
    return pace(limits, isUpload);
  }
  if (isUpload) {
    const wait = limits.uploadGapMs - (now - rate.lastUpload);
    if (wait > 0) await sleep(wait);
    rate.lastUpload = Date.now();
  }
  rate.hits.push(Date.now());
}

/** Retry-After is either a number of seconds or an HTTP date. */
function retryAfterMs(res) {
  const raw = res.headers.get("Retry-After");
  if (!raw) return null;
  const seconds = Number(raw);
  const ms = Number.isFinite(seconds) ? seconds * 1000 : Date.parse(raw) - Date.now();
  if (!Number.isFinite(ms) || ms < 0) return null;
  return Math.min(ms, 60_000);
}

const backoff = (attempt) =>
  Math.min(CONFIG.maxBackoffMs, CONFIG.backoffMs * 2 ** attempt) * (0.75 + Math.random() / 2);

/**
 * A destination's own words, with the credential taken out of them.
 *
 * `errorText` is whatever the destination's API said, verbatim, and some
 * services quote the token they refused. This one is not a key the reviewer
 * typed into a masked field — it is a personal access token with the run of
 * their account — so it has even less business appearing in a status line
 * that is shown, logged by whoever is watching, and kept with the batch.
 *
 * writing.js has `hideKey` for exactly this, for the AI provider's half; this
 * is the same rule on the other half. Cheap, because it only ever runs on an
 * error.
 */
function hideAuth(said, auth) {
  let text = String(said || "");
  const secrets = [auth?.token, auth?.refresh_token].filter((s) => typeof s === "string" && s.trim().length >= 8);
  for (const secret of secrets) {
    text = text.split(secret.trim()).join("…");
    // And the long run of it that a service which truncates leaves behind.
    if (secret.trim().length >= 12) text = text.split(secret.trim().slice(0, 12)).join("…");
  }
  return text;
}

function httpError(adapter, status, json, auth) {
  const err =
    status === 429
      ? new Error(t("sendRateLimited", adapter.name))
      : status >= 500
        ? new Error(t("sendServerError", adapter.name, status))
        : new Error(hideAuth(adapter.errorText?.(status, json), auth) || `${status}`);
  // `createOnce` needs to know which kind of failure this was: a 4xx is the
  // destination refusing, which trying again cannot change, and a 5xx may be a
  // thing that happened whose answer was lost.
  err.status = status;
  return err;
}

// One renewal at a time, however many calls hit a stale credential at once.
let renewing = null;

async function renew(ctx) {
  const run = async () => {
    const next = await ctx.adapter.refresh(ctx);
    if (!next) return null;
    const destination = { ...(await readDestination()), auth: next };
    await writeDestination(destination);
    return next;
  };
  return (renewing ||= run().finally(() => {
    renewing = null;
  }));
}

/**
 * The context every adapter method gets.
 *   http(req)      one API call, with pacing, retries and credential renewal
 *   with(patch)    the same context with something swapped in (a fresh auth)
 *   config         this destination's slice of CONFIG
 *   auth           the stored credential, in the adapter's own shape
 *   container      the chosen project/board/repo, or null
 *   identity       { id, name, email, groups }, or null
 */
function makeCtx(adapter, { auth = null, container = null, identity = null, options = {}, parent = null } = {}) {
  const limits = { perMinute: CONFIG.perMinute, uploadGapMs: CONFIG.attachmentGapMs, ...(adapter.limits || {}) };
  const ctx = {
    adapter,
    config: CONFIG.destinations[adapter.id] || {},
    auth,
    container,
    identity,
    // The reviewer's own options for this destination — `prefs.destinations
    // .<kind>` — for a destination that has any. Opaque here, like `auth`.
    options,
    // The parent this batch is filling, once there is one. A destination where
    // an item is a row in a document needs to know which document it is
    // writing into when it is asked to tag or attach.
    parent,
    with: (patch) => makeCtx(adapter, { auth, container, identity, options, parent, ...patch }),
  };

  ctx.http = async (req) => {
    let attempt = 0;
    let renewed = false;
    for (;;) {
      await pace(limits, !!req.upload);
      if (!ctx.auth) throw new Error(NOT_CONNECTED);

      const headers = { ...adapter.authorize(ctx) };
      if (!req.form && !req.raw && req.body !== undefined) headers["Content-Type"] = "application/json";
      // A media upload is the bytes and nothing else — no envelope, no form.
      if (req.raw) headers["Content-Type"] = req.raw.type || "application/octet-stream";

      let res;
      try {
        res = await fetch(req.url || ctx.config.apiBase + req.path, {
          method: req.method,
          headers,
          body: req.raw ? req.raw : req.form ? req.form : req.body !== undefined ? JSON.stringify(req.body) : undefined,
        });
      } catch {
        // Offline, DNS, a dropped connection: worth another try, then give up
        // — unless this request makes something. A connection that dropped
        // says nothing about whether the destination acted on it, and none of
        // these APIs takes an idempotency key to settle it, so a retry is a
        // coin flip between recovering and writing the annotation twice. The
        // send loop looks instead.
        if (req.creates || attempt >= CONFIG.retries) {
          const err = new Error(t("bgUnreachable", adapter.name));
          err.unreachable = true;
          throw err;
        }
        await sleep(backoff(attempt++));
        continue;
      }

      if (res.status === 401 && !renewed) {
        renewed = true;
        const next = await renew(ctx);
        if (next) {
          ctx.auth = next;
          continue;
        }
        await forgetDestination(adapter.id);
        throw authError(SIGN_IN_AGAIN(adapter.name));
      }
      if (res.status === 401) {
        await forgetDestination(adapter.id);
        throw authError(REJECTED(adapter.name));
      }
      // A 429 is the one failure that is safe to repeat whatever the request
      // was: the destination is saying it did not take it. A 5xx or a 408 may
      // mean the thing was made and only the answer lost.
      const worthRepeating = req.creates ? res.status === 429 : isRetryable(res.status);
      if (worthRepeating && attempt < CONFIG.retries) {
        const wait = retryAfterMs(res) ?? backoff(attempt);
        attempt += 1; // Retry-After must still count against the attempt budget
        await sleep(wait);
        continue;
      }

      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw httpError(adapter, res.status, json, ctx.auth);
      return json;
    }
  };

  return ctx;
}

/** The live context for whatever destination is connected. */
async function current({ needContainer = false } = {}) {
  const destination = await readDestination();
  if (!destination?.kind) throw new Error(NOT_CONNECTED);
  const adapter = adapterFor(destination.kind);
  if (!adapter) throw new Error(t("bgDropped", destination.kind, WHERE));
  if (!destination.auth) throw new Error(NOT_CONNECTED);

  const { me } = await chrome.storage.sync.get("me");
  const prefs = await readPrefs();
  const ctx = makeCtx(adapter, {
    auth: destination.auth,
    container: destination.container,
    identity: me || null,
    options: prefs.destinations?.[adapter.id] || {},
  });

  // Renew a credential that is about to expire rather than eat a 401 first.
  if (ctx.auth.expires_at && ctx.auth.expires_at - Date.now() < 60_000) {
    const next = await renew(ctx);
    if (!next) {
      await forgetDestination(adapter.id);
      throw authError(SIGN_IN_AGAIN(adapter.name));
    }
    ctx.auth = next;
  }
  if (needContainer && !ctx.container?.id)
    throw new Error(t("bgPickContainer", adapter.words?.container || "destination", WHERE));
  return ctx;
}

// ---- what Settings asks for ----------------------------------------------
async function settings() {
  const destination = await readDestination();
  const { me } = await chrome.storage.sync.get("me");
  const adapter = destination?.kind ? adapterFor(destination.kind) : null;
  // Deliberately no credential: nothing outside this file needs to see it.
  return {
    catalog: CATALOG,
    kind: destination?.kind || null,
    name: adapter?.name || null,
    words: adapter?.words || null,
    authMethods: adapter ? adapter.authMethods(CONFIG.destinations[adapter.id] || {}) : [],
    authMethod: destination?.auth?.method || null,
    connected: !!(destination?.auth && me?.id),
    // What the panel branches on: a tool is connected and a place was chosen.
    linked: !!(destination?.auth && me?.id && destination?.container?.id),
    reviewer: me?.name || null,
    container: destination?.container || null,
    me: me || null,
    storeUrl: CONFIG.storeUrl,
    help: adapter?.help || null,
    // Deliberately no API key either: publicPrefs swaps it for hasKey.
    prefs: publicPrefs(await readPrefs()),
    providers: providerList(),
  };
}

async function chooseDestination(kind) {
  const adapter = adapterFor(kind);
  if (!adapter) throw new Error(t("bgNotReady"));
  const existing = await readDestination();
  if (existing?.kind === kind) return;
  await forgetDestination(kind);
}

async function connect({ method, token }) {
  const destination = await readDestination();
  const adapter = adapterFor(destination?.kind);
  if (!adapter) throw new Error(t("bgChooseFirst"));

  const ctx = makeCtx(adapter);
  let result;
  try {
    result = await adapter.connect(ctx, { method, token });
  } catch (e) {
    await forgetDestination(adapter.id);
    // t("bgConnectAgain") is useless advice while connecting.
    const rejected = e.message === REJECTED(adapter.name) || e.message === SIGN_IN_AGAIN(adapter.name);
    const wrapped = new Error(rejected ? t("sendNotAccepted", adapter.name) : e.message);
    wrapped.code = e.code || null; // the connect modal branches on this, not on prose
    throw wrapped;
  }
  await writeDestination({ kind: adapter.id, auth: result.auth, container: destination?.container || null });
  await chrome.storage.sync.set({ me: result.identity });
  return result.identity;
}

async function disconnect() {
  const destination = await readDestination();
  const adapter = adapterFor(destination?.kind);
  if (adapter && destination?.auth) {
    // Best effort: if the destination never hears about it, the local copy is
    // gone anyway.
    try {
      await adapter.revoke?.(makeCtx(adapter, { auth: destination.auth }));
    } catch {
      /* offline, or it is down */
    }
  }
  // Everything goes, including which destination it was: Settings returns to
  // the picker, which is what "Disconnect" should mean.
  await forgetDestination();
}

async function listContainers() {
  const ctx = await current();
  return ctx.adapter.listContainers(ctx);
}

async function pickContainer(container) {
  const destination = await readDestination();
  if (!destination) throw new Error(NOT_CONNECTED);
  await writeDestination({ ...destination, container });
}

// ---- the microphone -------------------------------------------------------
// Annot has no recogniser of its own and no server to send audio to. What it has
// is the reviewer's own API key, already there for Writing help — so the mic
// records, and the provider they picked turns it into words. That is why it
// works in browsers where Chrome's own speech API does not: Brave ships that
// API with Google's backend switched off, and nothing here touches it.
//
// The recording happens in an offscreen document, because a content script on
// an http prototype has no secure context and so no getUserMedia to call. The
// core owns that document's life: one at a time, made on demand, closed after
// a minute of quiet.

const OFFSCREEN_PAGE = "offscreen.html";
const OFFSCREEN_IDLE_MS = 60000;

let opening = null; // in-flight createDocument, so two presses make one document
let idleTimer = null;
let voiceTab = null; // the tab whose note is being spoken into

async function hasOffscreen() {
  try {
    const contexts = await chrome.runtime.getContexts({ contextTypes: ["OFFSCREEN_DOCUMENT"] });
    return contexts.length > 0;
  } catch {
    // Chrome will not say. Answering "no" makes the next step try to open one,
    // which either works or fails with something worth repeating; answering
    // "yes" would send a message into nothing.
    return false;
  }
}

async function openOffscreen() {
  if (opening) return opening;
  opening = (async () => {
    if (await hasOffscreen()) return;
    try {
      await chrome.offscreen.createDocument({
        url: OFFSCREEN_PAGE,
        reasons: ["USER_MEDIA"],
        justification: "voice notes",
      });
    } catch (err) {
      // Two service worker wake-ups can race past hasOffscreen(); the loser is
      // told one already exists, which is the state it wanted anyway.
      if (!/single offscreen|already/i.test(err.message || "")) throw err;
    }
  })().finally(() => {
    opening = null;
  });
  return opening;
}

async function closeOffscreen() {
  clearTimeout(idleTimer);
  idleTimer = null;
  if (!(await hasOffscreen())) return;
  try {
    await chrome.offscreen.closeDocument();
  } catch {
    /* already gone */
  }
}

/**
 * A minute after the last word, the document goes — and the mic with it. But
 * a recording sends no messages while it runs, so the timer must not take
 * "quiet" for "finished": it asks the document first. Asking rather than
 * keeping a flag is what survives the service worker being shut down and
 * woken by something else halfway through a recording.
 */
async function idleClose() {
  if (!(await hasOffscreen())) return;
  const state = await chrome.runtime.sendMessage({ to: "offscreen", type: "voice-state" }).catch(() => null);
  if (state?.recording) return keepOffscreen(); // still being spoken into
  await closeOffscreen();
}

function keepOffscreen() {
  clearTimeout(idleTimer);
  idleTimer = setTimeout(idleClose, OFFSCREEN_IDLE_MS);
}

async function toOffscreen(message) {
  await openOffscreen();
  keepOffscreen();
  try {
    return await chrome.runtime.sendMessage({ to: "offscreen", ...message });
  } catch {
    // The document that holds the microphone has gone — closed for being idle
    // at the wrong moment, or taken down with the extension. Chrome's own
    // wording for this is "Could not establish connection", which tells a
    // reviewer nothing they can act on.
    throw new Error(t("bgRecorderStopped"));
  }
}

/** The one-time ask, in a tab of its own — an offscreen document has no window. */
async function askForMic() {
  await chrome.tabs.create({ url: chrome.runtime.getURL("permission.html") });
}

// A service worker that woke for something else may find a document left over
// from a recording whose timer died with the previous one.
hasOffscreen()
  .then((yes) => {
    if (yes) keepOffscreen();
  })
  .catch(() => {});

// ---- sending a batch ------------------------------------------------------
const dataUrlToBlob = async (dataUrl) => (await fetch(dataUrl)).blob();

// Every item carries the note's local id, so a batch that died halfway through
// can be pressed again without creating the same item twice. The ref lives in
// the item body because that is the one field every destination has.
const REF = "Annot ref:";
const refOf = (body) => new RegExp(`${REF}\\s*(\\S+)`).exec(body || "")?.[1] || null;

/**
 * The body of the item a note becomes. Which lines are in it is the
 * reviewer's — `prefs.fields` — and the ref line is not: it is how a batch
 * that died halfway through knows what it already sent.
 */
function bodyFor(n, fields, named) {
  const lines = [n.desc || "", ""];
  const put = (on, line) => on && lines.push(line);
  put(fields.priority && n.priority, t("bodyPriority", named(n.priority)));
  put(fields.labels && n.labels?.length, t("bodyLabels", (n.labels || []).join(", ")));
  put(fields.element, t("bodyOn", n.element));
  put(fields.element, t("bodyElement", n.selector));
  put(fields.page, t("bodyPage", n.page_url));
  put(fields.device && n.device, t("bodyDevice", n.device));
  put(fields.author, t("bodyReporter", n.author_name));
  put(fields.browser, t("bodyBrowser", n.meta?.browser, n.meta?.viewport));
  lines.push(`${REF} ${n.id}`);
  return lines.join("\n").trim();
}

/** note id -> item, for items a previous run already created. */
async function alreadySent(ctx, parentId) {
  const map = new Map();
  try {
    for (const item of await ctx.adapter.listItems(ctx, parentId)) {
      const ref = refOf(item.body);
      if (ref) map.set(ref, item);
    }
  } catch {
    // Worst case we cannot dedupe; better to send than to refuse the batch.
  }
  return map;
}

/**
 * One annotation, written once.
 *
 * A create is the one call that cannot be repeated on a guess: a 5xx or a
 * dropped connection says nothing about whether the destination acted, and
 * none of these APIs takes an idempotency key to settle it. `ctx.http` does
 * not retry one (see `req.creates`), so the retry happens here, where there is
 * something better than a guess — the destination itself. Between attempts it
 * is asked what it has: the item is there and the failure was a lost answer,
 * or it is not and the attempt genuinely did not land, which is the only state
 * in which trying again cannot write the annotation twice.
 *
 * Giving up is what a read that fails means. Not knowing whether the item is
 * there is exactly the case this exists to avoid guessing in, so the original
 * error stands and the note stays pending for the next press, which starts by
 * reading the same list.
 *
 * `seen` is refreshed by the asking, so the rest of the batch gets it free.
 */
async function createOnce(ctx, parent, n, body, seen) {
  for (let attempt = 0; ; attempt++) {
    try {
      return await ctx.adapter.createItem(ctx, { parent, title: n.title, body, ref: n.id });
    } catch (e) {
      let landed;
      try {
        for (const item of await ctx.adapter.listItems(ctx, parent.id)) {
          const ref = refOf(item.body);
          if (ref) seen.set(ref, item);
        }
        landed = seen.get(n.id);
      } catch {
        throw e; // cannot tell, so do not guess
      }
      if (landed) return landed;
      // Only the ambiguous kind is worth another attempt. A 4xx is the
      // destination refusing — it will refuse the same thing again — and a
      // credential that has gone stale is the core's to renew, not this
      // loop's to hammer.
      const ambiguous = e.unreachable || e.status >= 500;
      if (!ambiguous || e.code === "auth" || attempt >= CONFIG.retries) throw e;
      await sleep(backoff(attempt));
    }
  }
}

async function sendBatch({ notes, host, origin }, report) {
  const ctx = await current({ needContainer: true });
  const adapter = ctx.adapter;
  const prefs = await readPrefs();
  const fields = prefs.fields;
  // The same three words the overlay reads, which are messages like every
  // other word a reviewer sees. This used to read `prefs.priorities` — the
  // renaming that was offered for one build and taken out again — so a
  // reviewer who had renamed them once got their old words in the tracker
  // while seeing the shipped ones everywhere else, and a review written in
  // Bengali said "অবশ্যই" on screen and "Must" in the subtask.
  const named = (id) => ({ must: t("priorityMust"), should: t("priorityShould"), nice: t("priorityNice") })[id] || id;

  notes.forEach((n) => report({ id: n.id, status: "queued" }));
  const parent = await adapter.findOrCreateParent(ctx, { host, origin, reporter: ctx.identity?.name || "" });
  // From here on every call is about that parent, and an adapter that has to
  // know which one — a document rather than a task list — can ask.
  ctx.parent = parent;
  const seen = await alreadySent(ctx, parent.id);

  const results = [];
  let sent = 0;
  let failed = 0;

  for (let i = 0; i < notes.length; i++) {
    const n = notes[i];
    report({ id: n.id, status: "sending", text: t("bgSending", i + 1, notes.length) });
    try {
      const item = seen.get(n.id) || (await createOnce(ctx, parent, n, bodyFor(n, fields, named), seen));

      // The item exists, so the note counts as sent right now. Anything that
      // fails after this point is a warning on a sent note, not a lost note.
      const result = { id: n.id, gid: item.id, url: item.url };
      results.push(result);
      sent += 1;

      const warnings = [];
      for (const label of (fields.labels && n.labels) || []) {
        try {
          await adapter.tag(ctx, { itemId: item.id, label });
        } catch (e) {
          warnings.push(`tag “${label}” (${e.message})`);
        }
      }
      if (fields.screenshot && n.screenshot) {
        try {
          await adapter.attach(ctx, {
            itemId: item.id,
            blob: await dataUrlToBlob(n.screenshot),
            filename: `note-${i + 1}.jpg`,
          });
        } catch (e) {
          warnings.push(`screenshot (${e.message})`);
        }
      }
      result.warning = warnings.length ? t("bgAttachFailed", adapter.name, warnings.join(" and ")) : null;
      report({ ...result, status: "sent", at: Date.now() });
    } catch (e) {
      failed += 1;
      report({ id: n.id, status: "failed", error: e.message, code: e.code || null });
      // Keep going: one bad note should not strand the rest of the batch.
    }
  }

  return { parent, destination: adapter.name, results, sent, failed };
}

// ---- messages -------------------------------------------------------------
chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  // Only Annot's own pages and its content scripts. There is no
  // `externally_connectable`, so nothing else can reach this listener today —
  // this is what keeps that true if one is ever added, and it is the first
  // thing a store review looks for on a worker that holds a credential.
  if (sender.id !== chrome.runtime.id) return;
  (async () => {
    switch (msg.type) {
      case "settings":
        return sendResponse({ ok: true, ...(await settings()) });
      case "choose": {
        await chooseDestination(msg.kind);
        // The settings come back with it. The overlay asked for them straight
        // afterwards, which is a second wake-up of a worker that had only just
        // got up, with the card empty for the length of both.
        return sendResponse({ ok: true, settings: await settings() });
      }
      case "connect":
        return sendResponse({ ok: true, me: await connect(msg) });
      case "disconnect": {
        await disconnect();
        return sendResponse({ ok: true });
      }
      case "containers":
        return sendResponse({ ok: true, containers: await listContainers() });
      case "set-reviewer":
        return sendResponse({ ok: true, me: await setReviewer(msg.name) });
      case "pick-container": {
        await pickContainer(msg.container);
        return sendResponse({ ok: true });
      }
      // The one way the key comes back out, and only to Annot's own overlay:
      // `settings()` swaps it for `hasKey` and never returns it, which is
      // right for something asked for on every repaint — and left the
      // reviewer with no way to check what they had pasted. A page cannot
      // reach this: every message here is refused unless it is ours, and the
      // overlay lives in an isolated world the page cannot read.
      case "key-peek": {
        const prefs = await readPrefs();
        return sendResponse({ ok: true, key: prefs.writing.key || "" });
      }
      case "prefs-set": {
        // A key, a provider or a model that changed has not been checked, so
        // whatever the last check said is about something else now.
        const w = msg.patch?.writing || {};
        const stale = "key" in w || "provider" in w;
        const patch = stale ? mergePrefs(msg.patch, { writing: { checked: null } }) : msg.patch;
        return sendResponse({ ok: true, prefs: publicPrefs(await writePrefs(patch)) });
      }
      case "avatar-set":
        return sendResponse({ ok: true, me: await setAvatar(msg.dataUrl) });
      case "ai-rewrite": {
        const prefs = await readPrefs();
        return sendResponse({ ok: true, text: await rewrite(prefs.writing, CONFIG.writing, msg.kind, msg.text) });
      }
      case "ai-test": {
        const prefs = await readPrefs();
        const writing = mergePrefs(prefs.writing, msg.writing || {});
        // The verdict is kept, not just printed: the three things this key
        // buys are locked while the last word from the provider was a
        // refusal, and a refusal the reviewer has walked away from is one
        // they should still meet when they come back.
        try {
          await rewrite(writing, CONFIG.writing, "tidy", "the button is to small");
        } catch (err) {
          await writePrefs({ writing: { checked: { ok: false, said: err.message, at: Date.now() } } });
          throw err;
        }
        await writePrefs({ writing: { checked: { ok: true, said: "", at: Date.now() } } });
        return sendResponse({ ok: true });
      }
      // Everything Annot has put in this browser, gone. The privacy note
      // promises the data is the reviewer's to remove; this is that button.
      case "forget-everything": {
        await chrome.storage.local.clear();
        await chrome.storage.sync.clear();
        return sendResponse({ ok: true });
      }
      // The bar's own ✕: the same switch the toolbar icon throws.
      case "stop-review": {
        if (!sender.tab) return sendResponse({ ok: false, error: "no tab" });
        await toggleReview(sender.tab);
        return sendResponse({ ok: true });
      }
      // Asked for when Dictation is switched on, rather than the first time
      // the reviewer is mid-note and reaching for the mic: a permission tab
      // opening over a half-written annotation is a interruption nobody asked
      // for at a moment they did not choose. Nothing is recorded here — the
      // document is made, asked whether it has the microphone, and left.
      case "voice-permission": {
        const state = await toOffscreen({ type: "voice-state" });
        if (state?.mic === "prompt") {
          await askForMic();
          return sendResponse({ ok: true, asked: true });
        }
        return sendResponse({ ok: true, asked: false, mic: state?.mic || "" });
      }
      // The mic records only where a key can turn the recording into words.
      case "voice-start": {
        const started = await toOffscreen({ type: "voice-start" });
        if (started?.code === "need-permission") await askForMic();
        // One microphone, one recording. The tab is remembered so the ceiling
        // is reported to the note being spoken into rather than to whichever
        // tab happens to be in front when it is reached.
        if (started?.ok) voiceTab = sender.tab?.id ?? null;
        return sendResponse(started);
      }
      case "voice-stop": {
        if (!(await hasOffscreen())) return sendResponse({ ok: false, code: "idle" });
        const said = await toOffscreen({ type: "voice-stop" });
        voiceTab = null;
        if (!said?.ok) return sendResponse(said);
        const prefs = await readPrefs();
        // The audio goes straight from here to the provider and is not kept:
        // the overlay never sees it, and neither does storage.
        return sendResponse({ ok: true, text: await transcribe(prefs.writing, CONFIG.writing, said) });
      }
      case "voice-cancel": {
        voiceTab = null;
        if (await hasOffscreen()) await toOffscreen({ type: "voice-cancel" });
        return sendResponse({ ok: true });
      }
      // The recording hit its ceiling and was closed off. The note it belongs
      // to is told, so it can ask for what was said rather than going on
      // looking like it is still listening.
      case "voice-capped": {
        keepOffscreen();
        if (voiceTab !== null) chrome.tabs.sendMessage(voiceTab, { type: "voice-capped" }).catch(() => {});
        return sendResponse({ ok: true });
      }
      // How loud it is, on its way from the offscreen document to the note
      // that is recording. Twenty a second, so it does not keep the worker
      // awake on its own — `keepOffscreen` is deliberately not called here.
      case "voice-level": {
        if (voiceTab !== null)
          chrome.tabs.sendMessage(voiceTab, { type: "voice-level", level: msg.level }).catch(() => {});
        return sendResponse({ ok: true });
      }
      case "capture": {
        const dataUrl = await chrome.tabs.captureVisibleTab(sender.tab.windowId, { format: "png" });
        return sendResponse({ ok: true, dataUrl });
      }
      case "send": {
        const tabId = sender.tab.id;
        // Streamed one note at a time so the panel can persist each result the
        // moment it lands, instead of only when the whole batch finishes.
        const progress = (update) => chrome.tabs.sendMessage(tabId, { type: "note-status", ...update }).catch(() => {});
        return sendResponse({ ok: true, ...(await sendBatch(msg, progress)) });
      }
      case "report": {
        await chrome.storage.local.set({ pendingReport: msg.html });
        await chrome.tabs.create({ url: chrome.runtime.getURL("report.html") });
        return sendResponse({ ok: true });
      }
      default:
        return sendResponse({
          ok: false,
          error: t("bgUnknownMessage", msg.type),
        });
    }
  })().catch((err) => sendResponse({ ok: false, error: err.message, code: err.code || null }));
  return true;
});

// The seam the adapter contract tests drive. Inert at runtime: nothing outside
// the extension's own service worker can reach it.
self.Annot = { CONFIG, ADAPTERS, CATALOG, makeCtx, current, refOf, toggleReview };
