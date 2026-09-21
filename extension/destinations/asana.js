// The Asana destination adapter.
//
// It knows Asana's REST shape and nothing else: no retries, no pacing, no
// resumability, no panel state. Those live in background.js and work the same
// whatever the destination is. See "Adding a destination" in CLAUDE.md.

/** Every word a reviewer reads out of this file. See `t` in content.js. */
const t = (key, ...subs) => chrome.i18n.getMessage(key, subs.length ? subs.map(String) : undefined) || key;

const b64url = (bytes) =>
  btoa(String.fromCharCode(...new Uint8Array(bytes)))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
const randomString = () => b64url(crypto.getRandomValues(new Uint8Array(32)));

async function pkcePair() {
  const verifier = randomString();
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier));
  return { verifier, challenge: b64url(digest) };
}

/** An error the UI can branch on without matching prose. */
function coded(message, code) {
  const err = new Error(message);
  err.code = code;
  return err;
}

/** OAuth token endpoint. Not routed through ctx.http: it is not an API call. */
async function exchange(config, params) {
  const res = await fetch(config.oauthTokenUrl, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded", Accept: "application/json" },
    body: new URLSearchParams({ client_id: config.oauthClientId, ...params }),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(json.error_description || json.error || `${res.status} ${res.statusText}`);
    err.status = res.status;
    throw err;
  }
  return json;
}

const fromTokens = (tokens, previous) => ({
  method: "oauth",
  token: tokens.access_token,
  refresh_token: tokens.refresh_token || previous?.refresh_token || null,
  expires_at: Date.now() + (Number(tokens.expires_in) || 3600) * 1000,
});

async function oauthConnect(ctx) {
  const config = ctx.config;
  if (!config.oauthClientId) throw new Error(t("asanaNoApp"));
  const redirect_uri = chrome.identity.getRedirectURL();
  const { verifier, challenge } = await pkcePair();
  const state = randomString();
  const url = `${config.oauthAuthorizeUrl}?${new URLSearchParams({
    client_id: config.oauthClientId,
    redirect_uri,
    response_type: "code",
    state,
    code_challenge: challenge,
    code_challenge_method: "S256",
  })}`;

  const cancelled = () => coded("Asana sign-in was closed before it finished.", "cancelled");

  let landed;
  try {
    landed = await chrome.identity.launchWebAuthFlow({ url, interactive: true });
  } catch (e) {
    if (/closed|cancel/i.test(e?.message || "")) throw cancelled();
    throw new Error(e.message);
  }
  if (!landed) throw cancelled();

  const params = new URL(landed).searchParams;
  const error = params.get("error");
  if (error) {
    const detail = params.get("error_description") || error;
    // Enterprise workspaces can require an admin to approve the app first.
    // Asana signals that through the OAuth error rather than a status code.
    if (/approv|admin|not_authorized/i.test(`${error} ${detail}`)) throw coded(detail, "app_approval");
    if (/denied|cancel/i.test(error)) throw cancelled();
    throw new Error(t("destSaid", "Asana", detail));
  }
  if (params.get("state") !== state) throw new Error(t("oauthCameBackWrong"));
  const code = params.get("code");
  if (!code) throw new Error(t("asanaNoCode"));

  return fromTokens(
    await exchange(config, { grant_type: "authorization_code", code, redirect_uri, code_verifier: verifier }),
  );
}

/** Follows Asana's next_page links. */
async function paged(ctx, path) {
  const all = [];
  let next = path;
  while (next) {
    const r = await ctx.http({ method: "GET", path: next });
    all.push(...r.data);
    next = r.next_page?.path || null;
  }
  return all;
}

// workspace gid + lowercased label -> tag gid, for the life of the worker.
const tagCache = new Map();

async function tagGid(ctx, workspace, label) {
  const key = `${workspace}/${label.toLowerCase()}`;
  if (tagCache.has(key)) return tagCache.get(key);
  const r = await ctx.http({ method: "GET", path: `/workspaces/${workspace}/tags?opt_fields=name&limit=100` });
  let tag = r.data.find((row) => row.name.toLowerCase() === label.toLowerCase());
  if (!tag) tag = (await ctx.http({ method: "POST", path: "/tags", body: { data: { name: label, workspace } } })).data;
  tagCache.set(key, tag.gid);
  return tag.gid;
}

export const asana = {
  id: "asana",
  name: "Asana",
  // Nouns the overlay borrows, so copy reads native to the destination.
  words: { container: "project", parent: "task", item: "subtask" },
  // Asana allows 150 requests a minute per user. background.js does the waiting.
  limits: { perMinute: 140, uploadGapMs: 350 },
  // Shown when the reviewer has no projects to send to yet.
  help: {
    noContainers: {
      text: "This Asana account has no projects yet. Make one in Asana, then come back and press Refresh.",
      linkLabel: "Open Asana",
      url: "https://app.asana.com/",
    },
    // Pasted by "Copy a note for your admin" when a workspace gates new apps.
    appName: "Annot",
  },

  authMethods(config) {
    const methods = [];
    if (config.oauthClientId) methods.push({ id: "oauth", label: "Connect with Asana" });
    methods.push({
      id: "pat",
      label: "Connect with token",
      link: "Use a personal access token instead",
      field: "Asana personal access token",
      placeholder: "1/1234567890:abcdef…",
      where: { label: "Open Asana developer apps", url: "https://app.asana.com/0/my-apps" },
      steps: [
        "In Asana, press your avatar at the top right and choose My Settings.",
        "Open the Apps tab, then Developer apps, and press Create new token.",
        "Copy the token and paste it below — Asana shows it once.",
      ],
      help: "The token stays in your own browser and is sent only to Asana.",
      // Said out loud rather than left to be guessed. With no client id there
      // is no "Connect with Asana" button at all, and a reviewer who was told
      // to expect one is owed the reason it is missing.
      note: config.oauthClientId ? "" : "OAuth is not configured yet — use a token.",
    });
    return methods;
  },

  authorize({ auth }) {
    return { Authorization: `Bearer ${auth.token}`, Accept: "application/json" };
  },

  /** The human part of an Asana error body, if there is one. */
  errorText(status, json) {
    return json?.errors?.map((e) => e.message).join("; ") || null;
  },

  async connect(ctx, { method, token }) {
    const auth = method === "oauth" ? await oauthConnect(ctx) : { method: "pat", token };
    const { data } = await ctx
      .with({ auth })
      .http({ method: "GET", path: "/users/me?opt_fields=name,email,workspaces.name" });
    return {
      auth,
      identity: {
        id: data.gid,
        name: data.name,
        email: data.email,
        groups: (data.workspaces || []).map((w) => ({ id: w.gid, name: w.name })),
      },
    };
  },

  /** A fresh credential, or null when this one cannot be renewed. */
  async refresh(ctx) {
    const auth = ctx.auth;
    if (auth?.method !== "oauth" || !auth.refresh_token) return null;
    try {
      return fromTokens(
        await exchange(ctx.config, { grant_type: "refresh_token", refresh_token: auth.refresh_token }),
        auth,
      );
    } catch (e) {
      // 4xx means the refresh token is dead. Anything else may be transient.
      if (!e.status || (e.status >= 400 && e.status < 500)) return null;
      throw e;
    }
  },

  async revoke(ctx) {
    if (ctx.auth?.method !== "oauth" || !ctx.auth.token) return;
    await fetch(ctx.config.oauthRevokeUrl, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ client_id: ctx.config.oauthClientId, token: ctx.auth.token }),
    });
  },

  // Most recently modified first: the project someone is working in today is
  // the one they are almost always looking for.
  async listContainers(ctx) {
    const out = [];
    for (const group of ctx.identity?.groups || []) {
      const projects = await paged(
        ctx,
        `/workspaces/${group.id}/projects?archived=false&limit=100&opt_fields=name,modified_at`,
      );
      out.push(...projects.map((p) => ({ id: p.gid, name: p.name, group, modified_at: p.modified_at || null })));
    }
    return out.sort((a, b) => (b.modified_at || "").localeCompare(a.modified_at || "") || a.name.localeCompare(b.name));
  },

  async findOrCreateParent(ctx, { host, origin, reporter }) {
    const name = `Prototype review: ${host}`;
    const tasks = await paged(
      ctx,
      `/tasks?project=${ctx.container.id}&opt_fields=name,completed,permalink_url&limit=100`,
    );
    const found = tasks.find((task) => task.name === name && !task.completed);
    if (found) return { id: found.gid, url: found.permalink_url, name: found.name };

    const { data } = await ctx.http({
      method: "POST",
      path: "/tasks",
      body: {
        data: {
          name,
          notes: `${t("parentLive", origin)}\n${t("parentOpenedBy", reporter)}\n\n${t("parentWhat", asana.words.item)}`,
          projects: [ctx.container.id],
        },
      },
    });
    return { id: data.gid, url: data.permalink_url, name: data.name };
  },

  /** Items already under the parent, so a half-sent batch can resume. */
  async listItems(ctx, parentId) {
    const subs = await paged(ctx, `/tasks/${parentId}/subtasks?opt_fields=name,notes,permalink_url&limit=100`);
    return subs.map((s) => ({ id: s.gid, url: s.permalink_url, body: s.notes || "" }));
  },

  async createItem(ctx, { parent, title, body }) {
    const { data } = await ctx.http({
      method: "POST",
      path: `/tasks/${parent.id}/subtasks`,
      body: { data: { name: title, notes: body } },
    });
    return { id: data.gid, url: data.permalink_url };
  },

  async tag(ctx, { itemId, label }) {
    const tag = await tagGid(ctx, ctx.container.group.id, label);
    await ctx.http({ method: "POST", path: `/tasks/${itemId}/addTag`, body: { data: { tag } } });
  },

  async attach(ctx, { itemId, blob, filename }) {
    const form = new FormData();
    form.append("parent", itemId);
    form.append("file", blob, filename);
    await ctx.http({ method: "POST", path: "/attachments", form, upload: true });
  },
};
