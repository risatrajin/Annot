// Fake Google Docs + Drive for Annot's end-to-end tests. No real Google
// account is ever touched.
//
// It serves the three shapes the gdocs adapter speaks: the OAuth pair, the
// Drive file endpoints, and the Docs document endpoints. The document is
// modelled the way the real one is — a list of paragraphs, each with a named
// style, addressed by running character index — because that index arithmetic
// is the part of the adapter most likely to be wrong, and a fake that stores
// one flat string would not notice.

export const GOOGLE_CODE = "google-test-code";

export function googleState() {
  return {
    // Turned down by a test that wants to reach the edge of a page without
    // writing a hundred and one folders.
    pageSize: 100,
    files: new Map(), // id -> { id, name, mimeType, parents, size }
    docs: new Map(), // id -> { documentId, title, paras: [{ text, style }] }
    tokens: new Map(), // access token -> true
    refresh: new Map(), // refresh token -> true
    next: 0,
    outcome: "code", // "code" | "denied"
  };
}

/** Body indices start at 1, and every paragraph ends in a newline of its own. */
function indexed(doc) {
  let at = 1;
  return doc.paras.map((p) => {
    const startIndex = at;
    at += p.text.length + 1;
    return { ...p, startIndex, endIndex: at };
  });
}

function asDocument(doc) {
  const content = [{ startIndex: 0, endIndex: 1, sectionBreak: {} }];
  for (const p of indexed(doc)) {
    content.push({
      startIndex: p.startIndex,
      endIndex: p.endIndex,
      paragraph: {
        elements: [{ startIndex: p.startIndex, endIndex: p.endIndex, textRun: { content: `${p.text}\n` } }],
        paragraphStyle: { namedStyleType: p.style },
      },
    });
  }
  return { documentId: doc.documentId, title: doc.title, body: { content } };
}

/** Appends at the end of the body, splitting on newlines the way Docs does. */
function insertAtEnd(doc, text) {
  const lines = String(text).split("\n");
  const last = doc.paras[doc.paras.length - 1];
  last.text += lines[0];
  for (const line of lines.slice(1)) doc.paras.push({ text: line, style: "NORMAL_TEXT" });
}

/** Every paragraph the range touches takes the style, as Docs does. */
function restyle(doc, range, style) {
  indexed(doc).forEach((p, i) => {
    if (p.startIndex < range.endIndex && p.endIndex > range.startIndex) doc.paras[i].style = style;
  });
}

/**
 * Handles one request, or returns false when the path is not Google's.
 * `reply(status, json)` and `readBody()` come from the host server so the call
 * log and the scripted-failure machinery stay in one place.
 */
export async function handleGoogle({ state, path, method, url, req, reply, readBody, redirect }) {
  const g = state.google;
  const id = () => `g${++g.next}`;
  const bearer = (req.headers.authorization || "").replace(/^Bearer /, "");
  const needsToken = () => {
    if (g.tokens.has(bearer)) return false;
    reply(401, { error: { code: 401, message: "Invalid Credentials" } });
    return true;
  };

  // ---- OAuth --------------------------------------------------------------
  if (path === "/-/google_authorize") {
    const to = new URL(url.searchParams.get("redirect_uri"));
    state.calls.push({ method, path, query: Object.fromEntries(url.searchParams) });
    if (g.outcome === "denied") {
      to.searchParams.set("error", "access_denied");
      to.searchParams.set("error_description", "The user denied the request");
    } else {
      to.searchParams.set("code", GOOGLE_CODE);
    }
    to.searchParams.set("state", url.searchParams.get("state") || "");
    return redirect(to.toString());
  }

  if (path === "/-/google_token" && method === "POST") {
    const form = Object.fromEntries(new URLSearchParams((await readBody(req)).toString("utf8")));
    state.calls.push({ method, path, grant: form.grant_type });
    if (form.grant_type === "refresh_token") {
      if (!g.refresh.has(form.refresh_token)) return reply(400, { error: "invalid_grant" });
    } else {
      if (form.code !== GOOGLE_CODE) return reply(400, { error: "invalid_grant" });
      // PKCE, not a secret, is what makes this exchange safe.
      if (!form.code_verifier) return reply(400, { error: "invalid_request" });
    }
    const access = `google-access-${id()}`;
    g.tokens.set(access, true);
    const out = { access_token: access, expires_in: 3600, token_type: "Bearer" };
    if (form.grant_type !== "refresh_token") {
      const refresh = `google-refresh-${id()}`;
      g.refresh.set(refresh, true);
      out.refresh_token = refresh;
    }
    return reply(200, out);
  }

  if (path === "/-/google_revoke" && method === "POST") {
    const form = Object.fromEntries(new URLSearchParams((await readBody(req)).toString("utf8")));
    state.calls.push({ method, path });
    g.tokens.delete(form.token);
    g.refresh.delete(form.token);
    return reply(200, {});
  }

  if (!path.startsWith("/gapi/")) return false;
  const api = path.slice("/gapi".length);
  state.calls.push({ method, path: api, query: Object.fromEntries(url.searchParams), token: bearer });
  if (needsToken()) return true;

  if (api === "/userinfo") {
    return reply(200, { sub: "g-42", name: "Test Reviewer", email: "reviewer@example.com" });
  }

  // ---- Drive --------------------------------------------------------------
  if (api === "/drive/v3/files" && method === "GET") {
    const q = url.searchParams.get("q") || "";
    const folder = /application\/vnd\.google-apps\.folder/.test(q);
    const named = /name = '([^']*)'/.exec(q)?.[1] || null;
    const inParent = /'([^']*)' in parents/.exec(q)?.[1] || null;
    const files = [...g.files.values()].filter((f) => {
      if (folder) return f.mimeType === "application/vnd.google-apps.folder";
      if (named && f.name !== named) return false;
      if (inParent && !(f.parents || []).includes(inParent)) return false;
      return f.mimeType !== "application/vnd.google-apps.folder";
    });
    // Drive hands back a page at a time with a `nextPageToken`, and a Drive
    // with more folders than one page is an ordinary Drive. A fake that
    // answers in one page cannot show an adapter that never asks for page two
    // — the folder the reviewer wants is simply not in the list.
    const size = g.pageSize || 100;
    const from = Number(url.searchParams.get("pageToken") || 0);
    const slice = files.slice(from, from + size);
    const more = from + size < files.length;
    return reply(200, {
      files: slice.map((f) => ({ id: f.id, name: f.name })),
      ...(more ? { nextPageToken: String(from + size) } : {}),
    });
  }

  if (api === "/drive/v3/files" && method === "POST") {
    const body = JSON.parse((await readBody(req)).toString("utf8") || "{}");
    const file = { id: id(), name: body.name, mimeType: body.mimeType, parents: body.parents || [], size: 0 };
    g.files.set(file.id, file);
    return reply(200, { id: file.id });
  }

  const driveFile = /^\/drive\/v3\/files\/([^/?]+)$/.exec(api);
  if (driveFile && method === "PATCH") {
    const file = g.files.get(driveFile[1]);
    if (!file) return reply(404, { error: { message: "File not found" } });
    const add = url.searchParams.get("addParents");
    if (add) file.parents = [add];
    return reply(200, { id: file.id });
  }

  const upload = /^\/upload\/drive\/v3\/files\/([^/?]+)$/.exec(api);
  if (upload && method === "PATCH") {
    const file = g.files.get(upload[1]);
    if (!file) return reply(404, { error: { message: "File not found" } });
    file.size = (await readBody(req)).length;
    file.uploaded = true;
    return reply(200, { id: file.id });
  }

  // ---- Docs ---------------------------------------------------------------
  if (api === "/docs/v1/documents" && method === "POST") {
    const body = JSON.parse((await readBody(req)).toString("utf8") || "{}");
    const doc = { documentId: id(), title: body.title || "Untitled", paras: [{ text: "", style: "NORMAL_TEXT" }] };
    g.docs.set(doc.documentId, doc);
    // A document made through the Docs API lands in the root of Drive, which
    // is why the adapter has to file it afterwards.
    g.files.set(doc.documentId, {
      id: doc.documentId,
      name: doc.title,
      mimeType: "application/vnd.google-apps.document",
      parents: ["root"],
    });
    return reply(200, asDocument(doc));
  }

  const batch = /^\/docs\/v1\/documents\/([^/:?]+):batchUpdate$/.exec(api);
  if (batch && method === "POST") {
    const doc = g.docs.get(batch[1]);
    if (!doc) return reply(404, { error: { message: "Requested entity was not found." } });
    const body = JSON.parse((await readBody(req)).toString("utf8") || "{}");
    for (const r of body.requests || []) {
      if (r.insertText) {
        if (!r.insertText.endOfSegmentLocation)
          return reply(400, { error: { message: "Only endOfSegmentLocation is faked" } });
        insertAtEnd(doc, r.insertText.text);
      } else if (r.updateParagraphStyle) {
        const { range, paragraphStyle } = r.updateParagraphStyle;
        const end = indexed(doc).at(-1)?.endIndex ?? 1;
        if (range.startIndex < 1 || range.endIndex > end)
          return reply(400, { error: { message: `Invalid range ${range.startIndex}-${range.endIndex}` } });
        restyle(doc, range, paragraphStyle.namedStyleType);
      } else {
        return reply(400, { error: { message: "Unknown request" } });
      }
    }
    return reply(200, { documentId: doc.documentId, replies: [] });
  }

  const one = /^\/docs\/v1\/documents\/([^/:?]+)$/.exec(api);
  if (one && method === "GET") {
    const doc = g.docs.get(one[1]);
    if (!doc) return reply(404, { error: { message: "Requested entity was not found." } });
    return reply(200, asDocument(doc));
  }

  return reply(404, { error: { code: 404, message: `unhandled ${method} ${api}` } });
}

/** The one folder a fresh fake has, so there is something to pick. */
export function seedGoogle(g) {
  g.files.set("folder-1", {
    id: "folder-1",
    name: "Prototype reviews",
    mimeType: "application/vnd.google-apps.folder",
    parents: ["root"],
  });
}
