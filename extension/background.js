// BMQ background: talks to Asana with the reviewer's own token, takes screenshots, opens reports.

// --- bmq:config --- (test builds append an Object.assign here; see test/build.mjs)
const CONFIG = {
  apiBase: "https://app.asana.com/api/1.0",
  oauthAuthorizeUrl: "https://app.asana.com/-/oauth_authorize",
  oauthTokenUrl: "https://app.asana.com/-/oauth_token",
  oauthRevokeUrl: "https://app.asana.com/-/oauth_revoke",
  // Client id of the Asana app for this listing. Empty in the repo: fill it in
  // before publishing, or the popup offers the token path only. PKCE is used,
  // so there is no client secret to ship.
  oauthClientId: "",
  // Asana allows 150 requests/minute per user. Stay under it, and never fire
  // attachments back to back.
  perMinute: 140,
  attachmentGapMs: 350,
  retries: 4,
  backoffMs: 500,
  maxBackoffMs: 8000,
};
// --- bmq:config:end ---

const API = CONFIG.apiBase;

// ---- credentials ---------------------------------------------------------
// Two ways in. OAuth is the default and the only sane one for a public
// listing; a personal access token is faster for an internal team. Either way
// the credential lives in chrome.storage.sync, is never logged, never put in a
// URL, and is sent to nowhere but Asana.

const AUTH_KEY = "auth";
const IDENTITY_KEYS = ["me", "workspaces", "workspace", "project", "projectName"];
const NOT_CONNECTED = "Connect Asana first (open the BMQ popup).";
const SIGN_IN_AGAIN = "Your Asana sign-in expired. Open the BMQ popup and connect again.";
const TOKEN_REJECTED = "Asana rejected your credential. Open the BMQ popup and connect again.";

async function readAuth() {
  const { [AUTH_KEY]: auth, token } = await chrome.storage.sync.get([AUTH_KEY, "token"]);
  if (auth) return auth;
  // 0.1.0 kept a bare personal access token under "token".
  if (token) {
    const migrated = { kind: "pat", token };
    await chrome.storage.sync.set({ [AUTH_KEY]: migrated });
    await chrome.storage.sync.remove("token");
    return migrated;
  }
  return null;
}

const writeAuth = (auth) => chrome.storage.sync.set({ [AUTH_KEY]: auth });

async function forgetAuth() {
  await chrome.storage.sync.remove([AUTH_KEY, "token", ...IDENTITY_KEYS]);
}

// One refresh at a time, however many calls hit a stale token at once.
let refreshing = null;

async function exchange(params) {
  const res = await fetch(CONFIG.oauthTokenUrl, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded", Accept: "application/json" },
    body: new URLSearchParams({ client_id: CONFIG.oauthClientId, ...params }),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    const detail = json.error_description || json.error || `${res.status} ${res.statusText}`;
    const err = new Error(detail);
    err.status = res.status;
    throw err;
  }
  return json;
}

function storeOAuth(tokens, previous) {
  return {
    kind: "oauth",
    token: tokens.access_token,
    refresh_token: tokens.refresh_token || previous?.refresh_token || null,
    expires_at: Date.now() + (Number(tokens.expires_in) || 3600) * 1000,
  };
}

async function refreshAccessToken(auth) {
  if (auth?.kind !== "oauth" || !auth.refresh_token) {
    await forgetAuth();
    throw new Error(SIGN_IN_AGAIN);
  }
  const run = async () => {
    let tokens;
    try {
      tokens = await exchange({ grant_type: "refresh_token", refresh_token: auth.refresh_token });
    } catch (e) {
      // 4xx means the refresh token is dead; anything else may be transient.
      if (!e.status || (e.status >= 400 && e.status < 500)) {
        await forgetAuth();
        throw new Error(SIGN_IN_AGAIN);
      }
      throw e;
    }
    const next = storeOAuth(tokens, auth);
    await writeAuth(next);
    return next;
  };
  return (refreshing ||= run().finally(() => { refreshing = null; }));
}

/** A usable access token, refreshed first if it is about to expire. */
async function accessToken() {
  let auth = await readAuth();
  if (!auth) throw new Error(NOT_CONNECTED);
  if (auth.kind === "oauth" && auth.expires_at && auth.expires_at - Date.now() < 60_000) auth = await refreshAccessToken(auth);
  return auth;
}

async function settings() {
  const s = await chrome.storage.sync.get(IDENTITY_KEYS);
  const auth = await readAuth();
  // Deliberately no token: nothing outside this file needs to see it.
  return { ...s, connected: !!auth, authKind: auth?.kind || null, oauthAvailable: !!CONFIG.oauthClientId };
}

function request(method, path, body, form, token) {
  const headers = { Authorization: `Bearer ${token}`, Accept: "application/json" };
  if (!form) headers["Content-Type"] = "application/json";
  return fetch(API + path, { method, headers, body: form ? form : body ? JSON.stringify({ data: body }) : undefined });
}

// ---- pacing and retries --------------------------------------------------
// Asana answers 429 when a user goes over 150 requests a minute, and 5xx when
// it is having a bad day. Both are worth waiting out rather than failing a
// reviewer's batch.

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const isRetryable = (status) => status === 408 || status === 429 || (status >= 500 && status < 600);

const rate = { hits: [], lastAttachment: 0 };

/** Blocks until sending one more request keeps us inside Asana's limits. */
async function pace(isAttachment) {
  const now = Date.now();
  rate.hits = rate.hits.filter((t) => now - t < 60_000);
  if (rate.hits.length >= CONFIG.perMinute) {
    await sleep(60_000 - (now - rate.hits[0]) + 50);
    return pace(isAttachment);
  }
  if (isAttachment) {
    const wait = CONFIG.attachmentGapMs - (now - rate.lastAttachment);
    if (wait > 0) await sleep(wait);
    rate.lastAttachment = Date.now();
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

const backoff = (attempt) => Math.min(CONFIG.maxBackoffMs, CONFIG.backoffMs * 2 ** attempt) * (0.75 + Math.random() / 2);

function httpError(status, json) {
  const detail = json?.errors?.map((e) => e.message).join("; ");
  if (status === 429) return new Error("Asana is rate limiting this account. Wait a minute and press Send again.");
  if (status >= 500) return new Error(`Asana had a server error (${status}). Nothing was lost — press Send again.`);
  return new Error(detail || `${status}`);
}

async function asana(method, path, body, form) {
  let attempt = 0;
  for (;;) {
    await pace(!!form);
    const auth = await accessToken();

    let res;
    try {
      res = await request(method, path, body, form, auth.token);
      if (res.status === 401 && auth.kind === "oauth" && auth.refresh_token) {
        const next = await refreshAccessToken(auth);
        res = await request(method, path, body, form, next.token);
      }
    } catch (networkError) {
      // Offline, DNS, a dropped connection: worth another try, then give up.
      if (attempt >= CONFIG.retries) throw new Error("Could not reach Asana. Check your connection and press Send again.");
      await sleep(backoff(attempt++));
      continue;
    }

    if (res.status === 401) {
      await forgetAuth();
      throw new Error(TOKEN_REJECTED);
    }
    if (isRetryable(res.status) && attempt < CONFIG.retries) {
      const wait = retryAfterMs(res) ?? backoff(attempt);
      attempt += 1; // Retry-After must still count against the attempt budget
      await sleep(wait);
      continue;
    }

    const json = await res.json().catch(() => ({}));
    if (!res.ok) throw httpError(res.status, json);
    return json;
  }
}

// ---- setup calls used by the popup ----
async function loadIdentity() {
  const { data: me } = await asana("GET", "/users/me?opt_fields=name,email,workspaces.name");
  await chrome.storage.sync.set({ me: { name: me.name, email: me.email, gid: me.gid }, workspaces: me.workspaces });
  return me;
}

// While connecting, "reconnect from the popup" is useless advice: say what to fix.
const connectError = (e, what) => new Error(e.message === TOKEN_REJECTED || e.message === SIGN_IN_AGAIN ? what : e.message);

async function connectPat(token) {
  await writeAuth({ kind: "pat", token });
  try {
    return await loadIdentity();
  } catch (e) {
    await forgetAuth();
    throw connectError(e, "Asana did not accept that token. Check you copied the whole thing, and that it has not been revoked.");
  }
}

// ---- OAuth (PKCE, no client secret in the package) ----
const b64url = (bytes) => btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const randomString = () => b64url(crypto.getRandomValues(new Uint8Array(32)));

async function pkcePair() {
  const verifier = randomString();
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier));
  return { verifier, challenge: b64url(digest) };
}

async function connectOAuth() {
  if (!CONFIG.oauthClientId) throw new Error("This build has no Asana app configured. Use a personal access token instead.");
  const redirect_uri = chrome.identity.getRedirectURL();
  const { verifier, challenge } = await pkcePair();
  const state = randomString();
  const url = `${CONFIG.oauthAuthorizeUrl}?${new URLSearchParams({
    client_id: CONFIG.oauthClientId,
    redirect_uri,
    response_type: "code",
    state,
    code_challenge: challenge,
    code_challenge_method: "S256",
  })}`;

  let landed;
  try {
    landed = await chrome.identity.launchWebAuthFlow({ url, interactive: true });
  } catch (e) {
    throw new Error(/closed|cancel/i.test(e?.message || "") ? "Asana sign-in was closed before it finished." : e.message);
  }
  if (!landed) throw new Error("Asana sign-in was closed before it finished.");

  const params = new URL(landed).searchParams;
  if (params.get("error")) throw new Error(`Asana said: ${params.get("error_description") || params.get("error")}`);
  if (params.get("state") !== state) throw new Error("That sign-in did not come back the way it went out. Try again.");
  const code = params.get("code");
  if (!code) throw new Error("Asana did not return an authorization code. Try again.");

  const tokens = await exchange({ grant_type: "authorization_code", code, redirect_uri, code_verifier: verifier });
  await writeAuth(storeOAuth(tokens));
  try {
    return await loadIdentity();
  } catch (e) {
    await forgetAuth();
    throw connectError(e, "Asana signed you in but would not accept the result. Try again.");
  }
}

async function disconnect() {
  const auth = await readAuth();
  // Best effort: if Asana never hears about it the local copy is gone anyway.
  if (auth?.kind === "oauth" && auth.token) {
    try {
      await fetch(CONFIG.oauthRevokeUrl, {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({ client_id: CONFIG.oauthClientId, token: auth.token }),
      });
    } catch { /* offline, or Asana is down; the local credential still goes */ }
  }
  await forgetAuth();
}
async function listProjects(workspace) {
  const all = [];
  let path = `/workspaces/${workspace}/projects?archived=false&limit=100&opt_fields=name,team.name`;
  while (path) {
    const r = await asana("GET", path);
    all.push(...r.data);
    path = r.next_page?.path || null;
  }
  return all.sort((a, b) => a.name.localeCompare(b.name));
}

// ---- sending a batch ----
const dataUrlToBlob = async (dataUrl) => (await fetch(dataUrl)).blob();

async function pagedGet(path) {
  const all = [];
  let next = path;
  while (next) {
    const r = await asana("GET", next);
    all.push(...r.data);
    next = r.next_page?.path || null;
  }
  return all;
}

async function findOrCreateParent(project, host, origin, reporter) {
  const name = `Prototype review: ${host}`;
  const tasks = await pagedGet(`/tasks?project=${project}&opt_fields=name,completed,permalink_url&limit=100`);
  const found = tasks.find((t) => t.name === name && !t.completed);
  if (found) return found;
  const { data } = await asana("POST", "/tasks", {
    name,
    notes: `Live prototype: ${origin}\nOpened by ${reporter} via BMQ.\n\nEvery note from the team lands here as a subtask with a screenshot.`,
    projects: [project],
  });
  return data;
}

const tagCache = {};
async function tagGid(workspace, name) {
  if (tagCache[name]) return tagCache[name];
  const r = await asana("GET", `/workspaces/${workspace}/tags?opt_fields=name&limit=100`);
  let tag = r.data.find((t) => t.name.toLowerCase() === name.toLowerCase());
  if (!tag) tag = (await asana("POST", "/tags", { name, workspace })).data;
  tagCache[name] = tag.gid;
  return tag.gid;
}

// Every subtask carries the note's local id, so a batch that died halfway
// through can be pressed again without creating the same subtask twice.
const REF = "BMQ ref:";
const refLine = (id) => `${REF} ${id}`;

function bodyFor(n) {
  return [
    n.desc || "",
    "",
    `On: ${n.element}`,
    `Page: ${n.page_url}`,
    `Element: ${n.selector}`,
    `Reported by: ${n.author_name}`,
    `Browser: ${n.meta?.browser} · Viewport: ${n.meta?.viewport}`,
    refLine(n.id),
  ].join("\n").trim();
}

/** note id -> subtask, for subtasks a previous run already created. */
async function alreadySent(parentGid) {
  const map = new Map();
  try {
    const subs = await pagedGet(`/tasks/${parentGid}/subtasks?opt_fields=name,notes,permalink_url&limit=100`);
    for (const sub of subs) {
      const id = new RegExp(`${REF}\\s*(\\S+)`).exec(sub.notes || "")?.[1];
      if (id) map.set(id, sub);
    }
  } catch {
    // Worst case we cannot dedupe; better to send than to refuse the batch.
  }
  return map;
}

async function sendBatch({ notes, host, origin }, report) {
  const { project, workspace, me } = await settings();
  if (!project) throw new Error("Pick a project in the BMQ popup first.");

  notes.forEach((n) => report({ id: n.id, status: "queued" }));
  const parent = await findOrCreateParent(project, host, origin, me?.name || "");
  const seen = await alreadySent(parent.gid);

  const results = [];
  let sent = 0;
  let failed = 0;

  for (let i = 0; i < notes.length; i++) {
    const n = notes[i];
    report({ id: n.id, status: "sending", text: `Sending ${i + 1} of ${notes.length}…` });
    try {
      const sub = seen.get(n.id) || (await asana("POST", `/tasks/${parent.gid}/subtasks`, { name: n.title, notes: bodyFor(n) })).data;

      // The subtask exists, so the note counts as sent right now. Anything that
      // fails after this point is a warning on a sent note, not a lost note.
      const result = { id: n.id, gid: sub.gid, url: sub.permalink_url };
      results.push(result);
      sent += 1;

      const warnings = [];
      for (const label of n.labels || []) {
        try {
          await asana("POST", `/tasks/${sub.gid}/addTag`, { tag: await tagGid(workspace, label) });
        } catch (e) {
          warnings.push(`tag “${label}” (${e.message})`);
        }
      }
      if (n.screenshot) {
        try {
          const form = new FormData();
          form.append("parent", sub.gid);
          form.append("file", await dataUrlToBlob(n.screenshot), `note-${i + 1}.jpg`);
          await asana("POST", "/attachments", null, form);
        } catch (e) {
          warnings.push(`screenshot (${e.message})`);
        }
      }
      result.warning = warnings.length ? `In Asana, but could not attach ${warnings.join(" and ")}.` : null;
      report({ ...result, status: "sent", at: Date.now() });
    } catch (e) {
      failed += 1;
      report({ id: n.id, status: "failed", error: e.message });
      // Keep going: one bad note should not strand the rest of the batch.
    }
  }

  return { parent: { gid: parent.gid, url: parent.permalink_url, name: parent.name }, results, sent, failed };
}

// ---- messages ----
chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  (async () => {
    switch (msg.type) {
      case "settings": return sendResponse({ ok: true, ...(await settings()) });
      case "connect-pat": return sendResponse({ ok: true, me: await connectPat(msg.token) });
      case "connect-oauth": return sendResponse({ ok: true, me: await connectOAuth() });
      case "disconnect": { await disconnect(); return sendResponse({ ok: true }); }
      case "projects": return sendResponse({ ok: true, projects: await listProjects(msg.workspace) });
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
      default: return sendResponse({ ok: false, error: "unknown message" });
    }
  })().catch((err) => sendResponse({ ok: false, error: err.message }));
  return true;
});
