// Fake Asana API for Annot's end-to-end tests. No real Asana account is ever touched.
//
// Serves four things on one origin:
//   /api/1.0/*   the Asana REST endpoints background.js calls
//   /-/oauth_*   the OAuth authorize + token endpoints
//   /demo/*      a static prototype page to leave notes on
//   /__test/*    control plane for the tests (call log, scripted failures)
//
// Every request is recorded so a test can assert the exact order of calls
// (parent task -> subtask -> tag -> attachment) and how many retries happened.

import { createServer } from "node:http";
import { googleState, handleGoogle, seedGoogle } from "./fake-google.mjs";
import { toolsState, handleTools, seedTools } from "./fake-tools.mjs";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { dirname, join, normalize } from "node:path";

const HERE = dirname(fileURLToPath(import.meta.url));

export const PAT = "1/test-personal-access-token";
export const SHIM_KEY = "shim-test-key";
// What the fake answers with when it is handed a real recording.
/**
 * Audio, read as text: control bytes or the replacement character a decoder
 * leaves behind. Written as a scan rather than a regex — a character class of
 * control codes is a lint error in every codebase that has the rule on.
 */
const binaryish = (head) =>
  [...head].some((ch) => {
    const c = ch.charCodeAt(0);
    return c === 0xfffd || (c < 32 && c !== 9 && c !== 10 && c !== 13);
  });

export const HEARD = "This is what the microphone picked up.";
export const AI_KEY = "sk-ant-test-key";
// A key the fake provider quotes back in its refusal, the way some real ones
// do: the one thing that must never reach the screen or the stored verdict.
export const ECHO_KEY = "sk-ant-echo-me-back";
export const OAUTH_CLIENT_ID = "1234567890";
const OAUTH_CODE = "test-auth-code";

const json = (res, status, body, headers = {}) => {
  const text = JSON.stringify(body);
  res.writeHead(status, { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*", ...headers });
  res.end(text);
};

function parseMultipart(buf, contentType) {
  const m = /boundary=(?:"([^"]+)"|([^;]+))/i.exec(contentType || "");
  if (!m) return [];
  const boundary = `--${m[1] || m[2]}`;
  const parts = [];
  let start = buf.indexOf(boundary);
  while (start !== -1) {
    const bodyStart = buf.indexOf("\r\n\r\n", start);
    if (bodyStart === -1) break;
    const next = buf.indexOf(boundary, bodyStart);
    if (next === -1) break;
    const rawHeaders = buf.slice(start + boundary.length, bodyStart).toString("utf8");
    const body = buf.slice(bodyStart + 4, next - 2); // strip the trailing CRLF
    const name = /name="([^"]*)"/.exec(rawHeaders)?.[1];
    if (name) {
      parts.push({
        name,
        filename: /filename="([^"]*)"/.exec(rawHeaders)?.[1] || null,
        contentType: /content-type:\s*([^\r\n]+)/i.exec(rawHeaders)?.[1] || null,
        size: body.length,
        text: body.length < 4096 ? body.toString("utf8") : null,
      });
    }
    start = buf.slice(next, next + boundary.length + 2).toString() === `${boundary}--` ? -1 : next;
  }
  return parts;
}

const readBody = (req) =>
  new Promise((resolve, reject) => {
    const chunks = [];
    req.on("data", (c) => chunks.push(c));
    req.on("end", () => resolve(Buffer.concat(chunks)));
    req.on("error", reject);
  });

export function createFakeAsana() {
  const state = {
    gid: 1000,
    calls: [],
    tasks: new Map(), // gid -> task
    tags: new Map(), // lowercased name -> tag
    attachments: [],
    tokens: new Map(), // access token -> { kind, expires_at }
    refreshTokens: new Map(), // refresh token -> access token issued last
    // Scripted failures: [{ method, path (suffix), status, times, retryAfter,
    // delayMs, drop }]. delayMs holds the request open without answering;
    // drop kills the socket, which is what a connection lost mid-batch looks
    // like from the extension's side.
    failures: [],
    accessTokenTtl: 3600,
    // Test knobs for paths that are otherwise hard to reach.
    emptyProjects: false,
    oauthOutcome: "code", // "code" | "denied" | "approval"
    // Google Docs and Drive, in a file of their own: a second destination
    // with a shape nothing like Asana's, served from the same origin.
    google: googleState(),
    // Notion and ClickUp, in a file of their own: two more shapes nothing
    // like Asana's, served from the same origin.
    tools: toolsState(),
  };
  seedGoogle(state.google);
  seedTools(state.tools);

  state.tokens.set(PAT, { kind: "pat" });

  const nextGid = () => String(++state.gid);
  const me = {
    gid: "42",
    name: "Test Reviewer",
    email: "reviewer@example.com",
    workspaces: [{ gid: "900", name: "Test Workspace" }],
  };
  const projects = [
    // Deliberately not in name order: the popup and onboarding must show the
    // most recently modified first.
    // Relative to now, so "today" and "3d ago" in the onboarding spec stay true.
    {
      gid: "701",
      name: "Website rebuild",
      team: { name: "Design" },
      modified_at: new Date(Date.now() - 3 * 864e5).toISOString(),
    },
    {
      gid: "700",
      name: "Prototype feedback",
      team: { name: "Design" },
      modified_at: new Date(Date.now() - 60e3).toISOString(),
    },
  ];

  /**
   * Carries out a scripted failure that is not just a status code: a hang, or
   * a connection dropped on the floor. Returns true when it has answered (or
   * deliberately not answered) the request, so the caller stops.
   */
  async function actOut(failure, res) {
    if (failure.delayMs) await new Promise((r) => setTimeout(r, failure.delayMs));
    if (failure.drop) {
      res.socket?.destroy();
      return true;
    }
    return false;
  }

  function takeFailure(method, path) {
    // endsWith, not includes: scripting "/items" must hit item creation without
    // also swallowing /items/<id>/tags.
    const i = state.failures.findIndex(
      (f) => (!f.method || f.method === method) && path.endsWith(f.path) && f.times > 0,
    );
    if (i === -1) return null;
    const f = state.failures[i];
    f.times -= 1;
    if (f.times <= 0) state.failures.splice(i, 1);
    return f;
  }

  const server = createServer(async (req, res) => {
    const url = new URL(req.url, "http://127.0.0.1");
    const path = url.pathname;
    const method = req.method;

    if (method === "OPTIONS") {
      res.writeHead(204, {
        "Access-Control-Allow-Origin": "*",
        "Access-Control-Allow-Headers": "authorization,content-type,accept",
        "Access-Control-Allow-Methods": "GET,POST,PUT,DELETE,OPTIONS",
      });
      return res.end();
    }

    // ---- control plane -------------------------------------------------
    if (path === "/__test/calls") {
      if (method === "DELETE") {
        state.calls = [];
        return json(res, 200, { ok: true });
      }
      return json(res, 200, { calls: state.calls });
    }
    if (path === "/__test/state") {
      return json(res, 200, {
        tasks: [...state.tasks.values()],
        tags: [...state.tags.values()],
        attachments: state.attachments,
      });
    }
    if (path === "/__test/fail" && method === "POST") {
      const body = JSON.parse((await readBody(req)).toString("utf8") || "{}");
      state.failures.push({
        method: body.method || null,
        path: body.path,
        status: body.status || 500,
        times: body.times ?? 1,
        retryAfter: body.retryAfter ?? null,
        delayMs: body.delayMs ?? 0,
        drop: !!body.drop,
        // What the service says back. Some real ones quote the credential they
        // refused, which is the thing `hideAuth` exists for.
        message: body.message ?? null,
        // The one failure a retry cannot tell from any other: the request was
        // carried out and only the answer was lost. Everything else about this
        // request happens as usual; what the client gets back is the error.
        lost: !!body.lost,
      });
      return json(res, 200, { ok: true, failures: state.failures });
    }
    if (path === "/__test/reset" && method === "POST") {
      state.calls = [];
      state.tasks.clear();
      state.tags.clear();
      state.attachments = [];
      state.failures = [];
      return json(res, 200, { ok: true });
    }
    if (path === "/__test/token-ttl" && method === "POST") {
      const body = JSON.parse((await readBody(req)).toString("utf8") || "{}");
      state.accessTokenTtl = body.ttl ?? 3600;
      return json(res, 200, { ok: true });
    }

    // ---- static demo page ----------------------------------------------
    // A deep link the server will not serve, the way an app that needs a
    // session or has retired a record answers one: a redirect, taken before a
    // single line of script has run anywhere.
    if (path.startsWith("/demo") && url.searchParams.has("redirected")) {
      res.writeHead(302, { Location: "/demo/brutal/settles.html?landed" });
      return res.end();
    }
    if (path === "/" || path.startsWith("/demo")) {
      const rel =
        path === "/" || path === "/demo" || path === "/demo/"
          ? "index.html"
          : normalize(path.replace(/^\/demo\/?/, ""));
      if (rel.includes("..")) return json(res, 400, { error: "no" });
      try {
        const file = await readFile(join(HERE, "demo", rel));
        const type = rel.endsWith(".css") ? "text/css" : rel.endsWith(".js") ? "text/javascript" : "text/html";
        // ?noframe=1 serves the page the way a site that refuses to be framed
        // does, which is what the device wall has to notice and say.
        const headers = { "Content-Type": `${type}; charset=utf-8` };
        if (url.searchParams.has("noframe")) headers["X-Frame-Options"] = "DENY";
        if (url.searchParams.has("csp")) {
          headers["Content-Security-Policy"] =
            "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; base-uri 'none'; form-action 'none'";
        }
        res.writeHead(200, headers);
        return res.end(file);
      } catch {
        res.writeHead(404, { "Content-Type": "text/html" });
        return res.end("<h1>404</h1>");
      }
    }

    // ---- OAuth ----------------------------------------------------------
    if (path === "/-/oauth_authorize") {
      const redirect = url.searchParams.get("redirect_uri");
      state.calls.push({ method, path, query: Object.fromEntries(url.searchParams) });
      const to = new URL(redirect);
      if (state.oauthOutcome === "denied") {
        to.searchParams.set("error", "access_denied");
        to.searchParams.set("error_description", "The user denied the request");
      } else if (state.oauthOutcome === "approval") {
        // What Asana sends back when a workspace gates new apps behind an admin.
        to.searchParams.set("error", "access_denied");
        to.searchParams.set(
          "error_description",
          "This app requires approval from a workspace admin before it can be used",
        );
      } else {
        to.searchParams.set("code", OAUTH_CODE);
      }
      to.searchParams.set("state", url.searchParams.get("state") || "");
      res.writeHead(302, { Location: to.toString() });
      return res.end();
    }
    if (path === "/-/oauth_token" && method === "POST") {
      const raw = (await readBody(req)).toString("utf8");
      const form = Object.fromEntries(new URLSearchParams(raw));
      state.calls.push({
        method,
        path,
        form: { ...form, code_verifier: form.code_verifier ? "<present>" : undefined },
      });
      const failure = takeFailure(method, path);
      if (failure && (await actOut(failure, res))) return;
      if (failure)
        return json(
          res,
          failure.status,
          { error: "scripted_failure" },
          failure.retryAfter ? { "Retry-After": String(failure.retryAfter) } : {},
        );

      if (form.grant_type === "authorization_code") {
        if (form.code !== OAUTH_CODE) return json(res, 400, { error: "invalid_grant" });
        if (!form.code_verifier)
          return json(res, 400, { error: "invalid_request", error_description: "PKCE code_verifier required" });
        const access = "oauth-access-" + nextGid();
        const refresh = "oauth-refresh-" + nextGid();
        state.tokens.set(access, { kind: "oauth" });
        state.refreshTokens.set(refresh, access);
        return json(res, 200, {
          access_token: access,
          refresh_token: refresh,
          token_type: "bearer",
          expires_in: state.accessTokenTtl,
          data: me,
        });
      }
      if (form.grant_type === "refresh_token") {
        const old = state.refreshTokens.get(form.refresh_token);
        if (!old) return json(res, 400, { error: "invalid_grant" });
        state.tokens.delete(old);
        const access = "oauth-access-" + nextGid();
        state.tokens.set(access, { kind: "oauth" });
        state.refreshTokens.set(form.refresh_token, access);
        return json(res, 200, {
          access_token: access,
          token_type: "bearer",
          expires_in: state.accessTokenTtl,
          data: me,
        });
      }
      return json(res, 400, { error: "unsupported_grant_type" });
    }

    if (path === "/-/oauth_revoke" && method === "POST") {
      const form = Object.fromEntries(new URLSearchParams((await readBody(req)).toString("utf8")));
      state.calls.push({ method, path, form });
      state.tokens.delete(form.token);
      return json(res, 200, {});
    }

    // ---- a stand-in writing-help provider ---------------------------------
    // Shaped like Anthropic's messages endpoint, so the key path can be
    // exercised without a real account or a real call to anyone.
    if (path === "/ai/v1/messages" && method === "POST") {
      const raw = (await readBody(req)).toString("utf8");
      const body = JSON.parse(raw || "{}");
      const key = req.headers["x-api-key"] || "";
      state.calls.push({ method, path, ai: true, key, model: body.model, system: body.system, at: Date.now() });
      // Some providers quote the credential they refused. 400, not 401, so
      // the adapter prints the provider's own words rather than its own
      // sentence about the key — which is where a key could get out.
      if (key === ECHO_KEY) return json(res, 400, { error: { message: `no such model, key was ${key}` } });
      if (key !== AI_KEY) return json(res, 401, { error: { message: "invalid x-api-key" } });
      const said = body.messages?.[0]?.content || "";
      return json(res, 200, { content: [{ type: "text", text: `Tidied: ${said}` }] });
    }

    // The shape every provider but Anthropic and Gemini speaks.
    if (path === "/ai/v1/chat/completions" && method === "POST") {
      const body = JSON.parse((await readBody(req)).toString("utf8") || "{}");
      const key = (req.headers.authorization || "").replace(/^Bearer /, "");
      state.calls.push({
        method,
        path,
        ai: true,
        key,
        model: body.model,
        system: body.messages?.[0]?.content,
        at: Date.now(),
      });
      if (key !== AI_KEY) return json(res, 401, { error: { message: "invalid api key" } });
      const said = body.messages?.[1]?.content || "";
      return json(res, 200, { choices: [{ message: { role: "assistant", content: `Tidied: ${said}` } }] });
    }

    // OpenAI's transcription endpoint. Multipart, like the real one, and it
    // answers with whatever the recording "said" — the shim in the offscreen
    // document encodes that into the audio it hands over.
    if (path === "/ai/v1/audio/transcriptions" && method === "POST") {
      const raw = await readBody(req);
      const key = (req.headers.authorization || "").replace(/^Bearer /, "");
      const parts = parseMultipart(raw, req.headers["content-type"] || "");
      state.calls.push({ method, path, ai: true, key, bytes: raw.length, at: Date.now() });
      if (key !== AI_KEY) return json(res, 401, { error: { message: "invalid api key" } });
      const file = parts.find((p) => p.name === "file");
      // The parser keeps small parts as text and leaves the big ones as size
      // alone, so a part with no text is already a recording too large to be
      // the stand-in's sentence.
      const bytes = file?.text ?? null;
      // Real audio, from a real MediaRecorder: a webm/matroska container, or a
      // wav. There is no speech model here, so the stand-in answers with a
      // fixed sentence — what is being checked is that a recording was made,
      // packaged and sent at all.
      // A container's magic, or simply bytes that are not text: the body is
      // read as a string here, so webm's 1A 45 DF A3 arrives with its high
      // bytes already mangled into replacement characters.
      const real =
        file &&
        (bytes === null ||
          bytes.startsWith("\x1aE") ||
          bytes.startsWith("RIFF") ||
          bytes.startsWith("OggS") ||
          (bytes.length > 512 && binaryish(bytes.slice(0, 64))));
      if (real) return json(res, 200, { text: HEARD, bytes: file.size });
      // The offscreen stand-in records the words as the audio's own bytes, so
      // that round trip is checkable without a microphone at all.
      return json(res, 200, { text: (bytes || "").trim() });
    }

    // ---- generic destination shim ----------------------------------------
    // A second, deliberately un-Asana-like API. The shim adapter in test/shim/
    // speaks it, which is how the adapter contract is tested without shipping a
    // second adapter in extension/. It writes into the same task/tag/attachment
    // state, so the same assertions work against either destination.
    if (path.startsWith("/shim/v1")) {
      const route = path.slice("/shim/v1".length);
      const raw = await readBody(req);
      const contentType = req.headers["content-type"] || "";
      const auth = req.headers.authorization || "";
      const key = auth.startsWith("Token ") ? auth.slice(6) : null;

      const call = {
        method,
        path: route,
        query: Object.fromEntries(url.searchParams),
        token: key,
        at: Date.now(),
        shim: true,
      };
      state.calls.push(call);

      if (key !== SHIM_KEY) {
        call.status = 401;
        return json(res, 401, { detail: "Unknown key" });
      }
      const failure = takeFailure(method, route);
      if (failure && (await actOut(failure, res))) {
        call.status = "dropped";
        return;
      }
      if (failure) {
        call.status = failure.status;
        call.scriptedFailure = true;
        return json(
          res,
          failure.status,
          { detail: "Server Error. Please retry." },
          failure.retryAfter != null ? { "Retry-After": String(failure.retryAfter) } : {},
        );
      }

      let body = null;
      if (contentType.includes("application/json")) {
        try {
          body = JSON.parse(raw.toString("utf8") || "{}");
        } catch {
          body = null;
        }
      } else if (contentType.includes("multipart/form-data")) {
        call.parts = parseMultipart(raw, contentType);
      }
      call.body = body;
      call.status = 200;

      const url_ = (gid) => `https://shim.example/${gid}`;

      if (route === "/me")
        return json(res, 200, {
          id: me.gid,
          name: me.name,
          email: me.email,
          groups: me.workspaces.map((w) => ({ id: w.gid, name: w.name })),
        });

      if (route === "/containers") {
        return json(res, 200, {
          containers: (state.emptyProjects ? [] : projects).map((p) => ({
            id: p.gid,
            name: p.name,
            group: { id: "900", name: "Test Workspace" },
            modified_at: p.modified_at,
          })),
        });
      }

      if (route === "/parents" && method === "GET") {
        const container = url.searchParams.get("container");
        const parents = [...state.tasks.values()]
          .filter((t) => !t.parent && t.projects?.includes(container))
          .map((t) => ({ id: t.gid, name: t.name, url: t.permalink_url }));
        return json(res, 200, { parents });
      }
      if (route === "/parents" && method === "POST") {
        const gid = nextGid();
        const task = {
          gid,
          name: body?.name || "",
          notes: body?.body || "",
          projects: [body?.container],
          completed: false,
          parent: null,
          permalink_url: url_(gid),
          tags: [],
        };
        state.tasks.set(gid, task);
        return json(res, 201, { parent: { id: gid, name: task.name, url: task.permalink_url } });
      }

      let sm = /^\/parents\/([^/]+)\/items$/.exec(route);
      if (sm) {
        const parent = state.tasks.get(sm[1]);
        if (!parent) return json(res, 404, { detail: "no such parent" });
        if (method === "GET") {
          const items = [...state.tasks.values()]
            .filter((t) => t.parent === parent.gid)
            .map((t) => ({ id: t.gid, url: t.permalink_url, body: t.notes }));
          return json(res, 200, { items });
        }
        const gid = nextGid();
        const task = {
          gid,
          name: body?.title || "",
          notes: body?.body || "",
          parent: parent.gid,
          completed: false,
          permalink_url: url_(gid),
          tags: [],
        };
        state.tasks.set(gid, task);
        return json(res, 201, { item: { id: gid, url: task.permalink_url } });
      }

      sm = /^\/items\/([^/]+)\/tags$/.exec(route);
      if (sm && method === "POST") {
        const task = state.tasks.get(sm[1]);
        if (!task) return json(res, 404, { detail: "no such item" });
        const name = body?.label || "";
        if (!state.tags.has(name.toLowerCase())) state.tags.set(name.toLowerCase(), { gid: nextGid(), name });
        task.tags.push(state.tags.get(name.toLowerCase()).gid);
        return json(res, 200, {});
      }

      sm = /^\/items\/([^/]+)\/attachments$/.exec(route);
      if (sm && method === "POST") {
        const file = call.parts?.find((p) => p.name === "file");
        if (!file) return json(res, 400, { detail: "file is required" });
        state.attachments.push({
          gid: nextGid(),
          parent: sm[1],
          filename: file.filename,
          size: file.size,
          contentType: file.contentType,
        });
        return json(res, 201, {});
      }

      call.status = 404;
      return json(res, 404, { detail: `unhandled ${method} ${route}` });
    }

    // ---- Notion and ClickUp ---------------------------------------------
    if (path.startsWith("/notion/") || path.startsWith("/clickup/")) {
      const handled = await handleTools({
        state,
        path,
        method,
        url,
        req,
        readBody,
        reply: (status, body) => json(res, status, body),
      });
      if (handled !== false) return;
    }

    // ---- Google Docs and Drive ------------------------------------------
    if (path.startsWith("/gapi/") || path.startsWith("/-/google_")) {
      const handled = await handleGoogle({
        state,
        path,
        method,
        url,
        req,
        readBody,
        reply: (status, body) => json(res, status, body),
        redirect: (to) => {
          res.writeHead(302, { Location: to });
          res.end();
        },
      });
      if (handled !== false) return;
    }

    // ---- Asana REST ------------------------------------------------------
    if (!path.startsWith("/api/1.0")) return json(res, 404, { errors: [{ message: "no such route" }] });
    const api = path.slice("/api/1.0".length);
    const bodyBuf = await readBody(req);
    const contentType = req.headers["content-type"] || "";
    const auth = req.headers.authorization || "";
    const bearer = auth.startsWith("Bearer ") ? auth.slice(7) : null;

    const call = { method, path: api, query: Object.fromEntries(url.searchParams), token: bearer, at: Date.now() };
    state.calls.push(call);

    if (!bearer || !state.tokens.has(bearer)) {
      call.status = 401;
      return json(res, 401, { errors: [{ message: "Not Authorized" }] });
    }

    const failure = takeFailure(method, api);
    if (failure && (await actOut(failure, res))) {
      call.status = "dropped";
      return;
    }
    if (failure?.lost) {
      // Let the request be carried out, and swap the answer for the error on
      // the way back out. A fake that only ever refuses before doing the work
      // cannot be used to prove a retry does not write the thing twice.
      const real = res;
      call.status = failure.status;
      call.lostAnswer = true;
      res = {
        writeHead() {},
        end() {
          json(real, failure.status, { errors: [{ message: failure.message ?? "Server Error. Please retry." }] });
        },
      };
    } else if (failure) {
      call.status = failure.status;
      call.scriptedFailure = true;
      return json(
        res,
        failure.status,
        { errors: [{ message: failure.message ?? "Server Error. Please retry." }] },
        failure.retryAfter != null ? { "Retry-After": String(failure.retryAfter) } : {},
      );
    }

    let body = null;
    if (contentType.includes("application/json")) {
      try {
        body = JSON.parse(bodyBuf.toString("utf8") || "{}").data ?? null;
      } catch {
        body = null;
      }
    } else if (contentType.includes("multipart/form-data")) {
      call.parts = parseMultipart(bodyBuf, contentType);
    }
    call.body = body;
    call.status = 200;

    const permalink = (gid) => `https://app.asana.com/0/0/${gid}`;

    if (api.startsWith("/users/me")) return json(res, 200, { data: me });
    if (/^\/workspaces\/[^/]+\/projects/.test(api))
      return json(res, 200, { data: state.emptyProjects ? [] : projects });
    if (/^\/workspaces\/[^/]+\/tags/.test(api)) return json(res, 200, { data: [...state.tags.values()] });

    if (api.startsWith("/tasks?") || api === "/tasks") {
      if (method === "GET") {
        const project = url.searchParams.get("project");
        const data = [...state.tasks.values()].filter((t) => !t.parent && (!project || t.projects?.includes(project)));
        return json(res, 200, { data });
      }
      if (method === "POST") {
        const gid = nextGid();
        const task = {
          gid,
          name: body?.name || "",
          notes: body?.notes || "",
          projects: body?.projects || [],
          completed: false,
          parent: null,
          permalink_url: permalink(gid),
          tags: [],
        };
        state.tasks.set(gid, task);
        return json(res, 201, { data: task });
      }
    }

    let m = /^\/tasks\/([^/?]+)\/subtasks/.exec(api);
    if (m) {
      const parent = state.tasks.get(m[1]);
      if (!parent) return json(res, 404, { errors: [{ message: "task not found" }] });
      if (method === "GET") {
        return json(res, 200, { data: [...state.tasks.values()].filter((t) => t.parent === parent.gid) });
      }
      const gid = nextGid();
      const task = {
        gid,
        name: body?.name || "",
        notes: body?.notes || "",
        parent: parent.gid,
        completed: false,
        permalink_url: permalink(gid),
        tags: [],
      };
      state.tasks.set(gid, task);
      return json(res, 201, { data: task });
    }

    m = /^\/tasks\/([^/?]+)\/addTag/.exec(api);
    if (m) {
      const task = state.tasks.get(m[1]);
      if (!task) return json(res, 404, { errors: [{ message: "task not found" }] });
      task.tags.push(body?.tag);
      return json(res, 200, { data: {} });
    }

    if (api === "/tags" && method === "POST") {
      const gid = nextGid();
      const tag = { gid, name: body?.name || "" };
      state.tags.set(tag.name.toLowerCase(), tag);
      return json(res, 201, { data: tag });
    }

    if (api.startsWith("/attachments") && method === "POST") {
      const parent = call.parts?.find((p) => p.name === "parent")?.text;
      const file = call.parts?.find((p) => p.name === "file");
      if (!parent || !file) return json(res, 400, { errors: [{ message: "parent and file are required" }] });
      const gid = nextGid();
      state.attachments.push({ gid, parent, filename: file.filename, size: file.size, contentType: file.contentType });
      return json(res, 201, { data: { gid, name: file.filename } });
    }

    m = /^\/tasks\/([^/?]+)/.exec(api);
    if (m && method === "GET") {
      const task = state.tasks.get(m[1]);
      if (!task) return json(res, 404, { errors: [{ message: "task not found" }] });
      return json(res, 200, { data: task });
    }

    call.status = 404;
    return json(res, 404, { errors: [{ message: `unhandled ${method} ${api}` }] });
  });

  return {
    server,
    state,
    listen: (port = 0) =>
      new Promise((resolve) => {
        server.listen(port, "127.0.0.1", () => {
          const { port: p } = server.address();
          // Notion hands back an upload URL of its own, so the fake has to
          // know the address it is answering on.
          state.origin = `http://127.0.0.1:${p}`;
          resolve({
            port: p,
            url: `http://127.0.0.1:${p}`,
            apiBase: `http://127.0.0.1:${p}/api/1.0`,
            demoUrl: `http://127.0.0.1:${p}/demo/index.html`,
          });
        });
      }),
    close: () => new Promise((resolve) => server.close(resolve)),
  };
}

// `node test/fake-asana.mjs --serve` for poking at it by hand.
if (process.argv.includes("--serve")) {
  const fake = createFakeAsana();
  const info = await fake.listen(Number(process.env.PORT) || 8787);
  console.log("fake Asana on", info.url, "\n  demo page:", info.demoUrl, "\n  PAT:", PAT, "\n  shim key:", SHIM_KEY);
}
