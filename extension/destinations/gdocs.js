// The Google Docs destination adapter.
//
// A review lands as one Google Doc per prototype, in a Drive folder the
// reviewer picks: a heading per annotation, what was written under it, and a
// link to the picture beside it. It knows the Docs and Drive REST shapes and
// nothing else — no retries, no pacing, no resumability. Those live in
// background.js and work the same whatever the destination is.
//
// Two things a doc does that a task tracker does not:
//
//   * There is nowhere to put an id. A task has a body field of its own per
//     item; a document is one stream of paragraphs, so each annotation is
//     found again by its own heading, and the `Annot ref:` line inside it is
//     what a half-sent batch reads to know it is already there.
//   * The core creates an item and then tags and attaches to it. In a
//     document those are appends, and the annotation just created is the last
//     thing in the file — so the end of the document *is* the end of that
//     annotation, for as long as the batch is running.
//
// The picture is not inlined. Google's API can only place an image from a URL
// it can fetch itself, which would mean publishing the screenshot somewhere
// public. It goes to the reviewer's own Drive instead, in the same folder as
// the doc, and the doc links to it.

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

function coded(message, code) {
  const err = new Error(message);
  err.code = code;
  return err;
}

/** OAuth token endpoint. Not routed through ctx.http: it is not an API call. */
async function exchange(config, params) {
  const body = new URLSearchParams({ client_id: config.oauthClientId, ...params });
  // Google's installed-app clients are issued a "secret" that is explicitly
  // not one — it ships inside the app, and PKCE is what actually protects the
  // exchange. It is a config field rather than a constant so the repo can ship
  // without it, and so this file never has a credential in it.
  if (config.oauthClientSecret) body.set("client_secret", config.oauthClientSecret);
  const res = await fetch(config.oauthTokenUrl, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded", Accept: "application/json" },
    body,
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
  if (!config.oauthClientId) throw new Error(t("googleNoApp"));
  const redirect_uri = chrome.identity.getRedirectURL();
  const { verifier, challenge } = await pkcePair();
  const state = randomString();
  const url = `${config.oauthAuthorizeUrl}?${new URLSearchParams({
    client_id: config.oauthClientId,
    redirect_uri,
    response_type: "code",
    scope: config.scopes,
    state,
    code_challenge: challenge,
    code_challenge_method: "S256",
    // Without both of these Google issues no refresh token, and the
    // connection quietly dies an hour later.
    access_type: "offline",
    prompt: "consent",
  })}`;

  const cancelled = () => coded("Google sign-in was closed before it finished.", "cancelled");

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
    if (/denied|cancel/i.test(error)) throw cancelled();
    throw new Error(t("destSaid", "Google", detail));
  }
  if (params.get("state") !== state) throw new Error(t("oauthCameBackWrong"));
  const code = params.get("code");
  if (!code) throw new Error(t("googleNoCode"));

  return fromTokens(
    await exchange(config, { grant_type: "authorization_code", code, redirect_uri, code_verifier: verifier }),
  );
}

// ---- reading a document ---------------------------------------------------

/** Every paragraph of a document, as { text, heading, endIndex }. */
function paragraphs(doc) {
  return (doc.body?.content || [])
    .filter((el) => el.paragraph)
    .map((el) => ({
      text: (el.paragraph.elements || [])
        .map((e) => e.textRun?.content || "")
        .join("")
        .replace(/\n$/, ""),
      heading: /^HEADING_/.test(el.paragraph.paragraphStyle?.namedStyleType || ""),
      endIndex: el.endIndex,
    }));
}

/** Where the end of the body is, which is where everything is appended. */
const endOfBody = (doc) => {
  const content = doc.body?.content || [];
  return Math.max(1, (content[content.length - 1]?.endIndex ?? 2) - 1);
};

const TITLE_KEYS = { "{site}": "host", "{date}": "date" };

/** The reviewer's own name for the document, with the two stand-ins filled. */
function docTitle(template, host) {
  const date = new Date().toISOString().slice(0, 10);
  const values = { host, date };
  return (template || "Prototype review: {site}")
    .replace(/\{site\}|\{date\}/g, (k) => values[TITLE_KEYS[k]])
    .trim()
    .slice(0, 200);
}

const HEADINGS = ["HEADING_1", "HEADING_2", "HEADING_3"];
const headingStyle = (options) => (HEADINGS.includes(options?.heading) ? options.heading : "HEADING_2");

export const gdocs = {
  id: "gdocs",
  name: "Google Docs",
  // A document has no tasks in it: what a review becomes here is a file in a
  // folder, and one entry per annotation down it.
  words: { container: "folder", parent: "document", item: "entry" },
  // Docs and Drive are generous; the ceiling that matters is per-user writes.
  limits: { perMinute: 100, uploadGapMs: 350 },
  help: {
    noContainers: {
      text: "Annot can only see folders you have made in Google Drive. Make one, then come back and press Refresh.",
      linkLabel: "Open Drive",
      url: "https://drive.google.com/",
    },
    appName: "Annot",
  },

  // There is no such thing as a Google personal access token, so this is the
  // one way in. A build without a client id says so rather than showing a
  // button that cannot work.
  authMethods(config) {
    if (config.oauthClientId) return [{ id: "oauth", label: "Connect with Google" }];
    // There is no such thing as a Google personal access token, so with no
    // client id there is no way in at all. `ready: false` is how the connect
    // step knows to say so rather than offer a button that signs in to
    // nothing: it was live, and pressing it took the reviewer to Google with
    // an empty client id and back with an error nobody could act on.
    return [
      {
        id: "oauth",
        label: "Connect with Google",
        ready: false,
        note: "This build has no Google app registered yet, and Google has no token to paste instead. Nothing to do here until it does.",
      },
    ];
  },

  authorize({ auth }) {
    return { Authorization: `Bearer ${auth.token}`, Accept: "application/json" };
  },

  errorText(status, json) {
    return json?.error?.message || json?.error_description || null;
  },

  async connect(ctx) {
    const auth = await oauthConnect(ctx);
    const me = await ctx.with({ auth }).http({ method: "GET", url: ctx.config.userinfoUrl });
    return {
      auth,
      identity: {
        id: me.sub || me.id || "me",
        name: me.name || me.email || "You",
        email: me.email || "",
        // Drive has no workspaces. One group, so the picker reads the same
        // way it does for a tool that has them.
        groups: [{ id: "drive", name: "Google Drive" }],
      },
    };
  },

  async refresh(ctx) {
    const auth = ctx.auth;
    if (auth?.method !== "oauth" || !auth.refresh_token) return null;
    try {
      return fromTokens(
        await exchange(ctx.config, { grant_type: "refresh_token", refresh_token: auth.refresh_token }),
        auth,
      );
    } catch (e) {
      if (!e.status || (e.status >= 400 && e.status < 500)) return null;
      throw e;
    }
  },

  async revoke(ctx) {
    if (!ctx.auth?.token) return;
    await fetch(ctx.config.oauthRevokeUrl, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ token: ctx.auth.refresh_token || ctx.auth.token }),
    });
  },

  /** The reviewer's own Drive folders, most recently touched first. */
  async listContainers(ctx) {
    const group = { id: "drive", name: "Google Drive" };
    const q = "mimeType = 'application/vnd.google-apps.folder' and trashed = false";
    // Every page. Drive hands back a hundred at a time with a `nextPageToken`,
    // and a Drive with more folders than that is an ordinary Drive — the one
    // the reviewer wants would simply not be in the list.
    const out = [];
    let token = null;
    do {
      const params = {
        q,
        orderBy: "modifiedTime desc",
        pageSize: "100",
        fields: "nextPageToken,files(id,name)",
      };
      if (token) params.pageToken = token;
      const r = await ctx.http({ method: "GET", url: `${ctx.config.driveBase}/files?${new URLSearchParams(params)}` });
      out.push(...(r.files || []).map((f) => ({ id: f.id, name: f.name, group })));
      token = r.nextPageToken || null;
    } while (token && out.length < 2000);
    return out;
  },

  async findOrCreateParent(ctx, { host, origin, reporter }) {
    const name = docTitle(ctx.options?.title, host);
    const found = await ctx.http({
      method: "GET",
      url: `${ctx.config.driveBase}/files?${new URLSearchParams({
        q: `name = '${name.replace(/'/g, "\\'")}' and '${ctx.container.id}' in parents and trashed = false`,
        pageSize: "10",
        fields: "files(id,name)",
      })}`,
    });
    const already = (found.files || [])[0];
    if (already) return { id: already.id, url: ctx.config.docUrl + already.id, name: already.name };

    const doc = await ctx.http({ method: "POST", url: `${ctx.config.docBase}/documents`, body: { title: name } });
    // A new document lands in the root of Drive; this is how it is filed.
    await ctx.http({
      method: "PATCH",
      url: `${ctx.config.driveBase}/files/${doc.documentId}?${new URLSearchParams({
        addParents: ctx.container.id,
        removeParents: "root",
        fields: "id",
      })}`,
      body: {},
    });
    await ctx.http({
      method: "POST",
      url: `${ctx.config.docBase}/documents/${doc.documentId}:batchUpdate`,
      body: {
        requests: [
          {
            insertText: {
              endOfSegmentLocation: { segmentId: "" },
              text: `${origin}\nOpened by ${reporter} via Annot.\n\n`,
            },
          },
        ],
      },
    });
    return { id: doc.documentId, url: ctx.config.docUrl + doc.documentId, name };
  },

  /**
   * What is already in the document, one entry per heading. The document's
   * own structure is what tells them apart: nothing has to be written down
   * twice for a half-sent batch to know where it got to.
   */
  async listItems(ctx, parentId) {
    const doc = await ctx.http({ method: "GET", url: `${ctx.config.docBase}/documents/${parentId}` });
    const url = ctx.config.docUrl + parentId;
    const items = [];
    let open = null;
    for (const p of paragraphs(doc)) {
      if (p.heading) {
        open = { id: "", url, body: "", title: p.text };
        items.push(open);
      } else if (open) {
        open.body += (open.body ? "\n" : "") + p.text;
      }
    }
    // The id the core matches on is the ref inside the entry, because a
    // paragraph has no id of its own.
    return items.map((i) => ({ ...i, id: /Annot ref:\s*(\S+)/.exec(i.body)?.[1] || i.title }));
  },

  /**
   * One entry, appended: the heading, then what was written. The ref line the
   * core put in the body comes with it, which is what `listItems` reads back.
   */
  async createItem(ctx, { parent, title, body, ref }) {
    const doc = await ctx.http({ method: "GET", url: `${ctx.config.docBase}/documents/${parent.id}` });
    const at = endOfBody(doc);
    const heading = `${title}\n`;
    await ctx.http({
      method: "POST",
      url: `${ctx.config.docBase}/documents/${parent.id}:batchUpdate`,
      body: {
        requests: [
          { insertText: { endOfSegmentLocation: { segmentId: "" }, text: heading } },
          {
            updateParagraphStyle: {
              range: { startIndex: at, endIndex: at + heading.length },
              paragraphStyle: { namedStyleType: headingStyle(ctx.options) },
              fields: "namedStyleType",
            },
          },
          { insertText: { endOfSegmentLocation: { segmentId: "" }, text: `${body}\n` } },
          {
            updateParagraphStyle: {
              range: { startIndex: at + heading.length, endIndex: at + heading.length + body.length + 1 },
              paragraphStyle: { namedStyleType: "NORMAL_TEXT" },
              fields: "namedStyleType",
            },
          },
        ],
      },
    });
    // The entry just written is the last thing in the document, which is what
    // makes appending to "the end" the same as appending to it. That is only
    // true of this one, so it is remembered: on a resumed batch the core tags
    // and attaches to entries that are already in the middle of the file, and
    // appending there would put them on whatever entry happens to be last.
    ctx.written = ref;
    return { id: ref, url: `${parent.url}#annot-${encodeURIComponent(ref)}` };
  },

  /** Onto the end of the entry that was just written, which is the end of it. */
  async tag(ctx, { itemId, label }) {
    if (ctx.written !== itemId) return; // already in the document, from the run that wrote it
    await ctx.http({
      method: "POST",
      url: `${ctx.config.docBase}/documents/${ctx.parent.id}:batchUpdate`,
      body: { requests: [{ insertText: { endOfSegmentLocation: { segmentId: "" }, text: `#${label} ` } }] },
    });
  },

  /**
   * The picture goes to the reviewer's own Drive, beside the document, and the
   * document links to it. Google can only place an image from a URL it can
   * fetch itself, and publishing a screenshot of someone's prototype to get
   * one is not a trade Annot makes on anybody's behalf.
   */
  async attach(ctx, { itemId, blob, filename }) {
    if (ctx.written !== itemId) return; // the picture is already linked from it
    const made = await ctx.http({
      method: "POST",
      url: `${ctx.config.driveBase}/files?fields=id`,
      body: { name: filename, parents: [ctx.container.id], mimeType: blob.type || "image/jpeg" },
      upload: true,
    });
    await ctx.http({
      method: "PATCH",
      url: `${ctx.config.uploadBase}/files/${made.id}?uploadType=media&fields=id`,
      raw: blob,
      upload: true,
    });
    await ctx.http({
      method: "POST",
      url: `${ctx.config.docBase}/documents/${ctx.parent.id}:batchUpdate`,
      body: {
        requests: [
          {
            insertText: {
              endOfSegmentLocation: { segmentId: "" },
              text: `\nPicture: ${ctx.config.fileUrl}${made.id}\n`,
            },
          },
        ],
      },
    });
  },
};
