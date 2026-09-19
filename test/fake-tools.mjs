// Fake Notion and ClickUp for Annot's end-to-end tests. No real account is
// ever touched.
//
// Both are modelled the way their real APIs are shaped rather than the way
// that would be convenient: Notion as a tree of blocks addressed by id, with
// its own rich_text envelope, and ClickUp as lists holding tasks that carry a
// `parent`. An adapter that guessed at either shape would pass against a fake
// that guessed the same way, so the fakes hold the envelope the adapter has to
// unwrap.

export const NOTION_SECRET = "ntn_test-integration-secret";
export const CLICKUP_TOKEN = "pk_1234_TESTTOKEN";

export function toolsState() {
  return {
    notion: {
      // id -> { id, type, parent, title, rich, children: [] }
      blocks: new Map(),
      pages: new Map(),
      uploads: new Map(),
      next: 0,
      // Both of these page at 100 for real. A test that wants to show what an
      // adapter does at the edge of a page turns it down rather than writing
      // a hundred and one of anything.
      pageSize: 100,
    },
    clickup: {
      tasks: new Map(), // id -> { id, name, description, parent, list, tags: [] }
      tags: new Map(), // space id -> Set of names
      attachments: [],
      next: 0,
      pageSize: 100,
    },
  };
}

/**
 * One page of rows, the way Notion hands them over: a slice, whether there is
 * more, and the cursor to ask for the next. The cursor is the index, because
 * what is being tested is the adapter following one rather than Notion's own
 * opaque token format.
 */
function cursored(all, start, size) {
  const from = Number(start || 0);
  const slice = all.slice(from, from + size);
  const more = from + size < all.length;
  return { results: slice, has_more: more, next_cursor: more ? String(from + size) : null };
}

const rich = (content) => [{ type: "text", text: { content }, plain_text: content }];
/** What Notion gives back: every run carries the plain words it was written
 *  with, whether or not the writer sent them. */
const asRich = (runs) => (runs || []).map((r) => ({ ...r, plain_text: r.plain_text ?? r.text?.content ?? "" }));

/** One page that the integration has been "given", so there is one to pick. */
export function seedTools(t) {
  const page = { id: "page-home", title: "Team wiki", children: [], archived: false };
  t.notion.pages.set(page.id, page);

  const list = { id: "list-1", name: "Prototype feedback", space: "space-1", folder: null };
  t.clickup.lists = new Map([[list.id, list]]);
  t.clickup.spaces = [{ id: "space-1", name: "Design" }];
  t.clickup.teams = [{ id: "team-1", name: "Acme" }];
}

/**
 * Handles one request, or returns false when the path is neither tool's.
 * `reply(status, json)` and `readBody()` come from the host server so the call
 * log stays in one place.
 */
export async function handleTools({ state, path, method, url, req, reply, readBody }) {
  const bearer = (req.headers.authorization || "").replace(/^Bearer /, "");
  const raw = req.headers.authorization || "";

  // ---- Notion -------------------------------------------------------------
  if (path.startsWith("/notion/v1/")) {
    const n = state.tools.notion;
    const api = path.slice("/notion/v1".length);
    state.calls.push({ method, path: api, tool: "notion", token: bearer });
    if (bearer !== NOTION_SECRET) return reply(401, { message: "API token is invalid." });
    if (req.headers["notion-version"] !== "2022-06-28")
      return reply(400, { message: "Notion-Version header is required." });
    const id = () => `n${++n.next}`;
    const body = ["POST", "PATCH"].includes(method) ? JSON.parse((await readBody(req)).toString("utf8") || "{}") : null;

    if (api === "/users/me") {
      return reply(200, {
        object: "user",
        id: "bot-1",
        name: "Annot",
        bot: { workspace_name: "Acme", owner: { type: "user", user: { name: "Test Reviewer" } } },
      });
    }

    if (api === "/search" && method === "POST") {
      const all = [...n.pages.values()].map((p) => ({
        object: "page",
        id: p.id,
        archived: p.archived,
        properties: { title: { type: "title", title: rich(p.title) } },
      }));
      return reply(200, cursored(all, body.start_cursor, n.pageSize));
    }

    if (api === "/pages" && method === "POST") {
      const parent = n.pages.get(body.parent?.page_id);
      if (!parent) return reply(404, { message: "Could not find page." });
      const page = {
        id: id(),
        title: (body.properties?.title?.title || []).map((r) => r.text.content).join(""),
        children: [],
        archived: false,
      };
      n.pages.set(page.id, page);
      // A page inside a page is a child_page block on the one above it.
      const block = { id: page.id, type: "child_page", title: page.title };
      parent.children.push(block);
      for (const child of body.children || []) {
        page.children.push({ id: id(), type: child.type, rich: asRich(child[child.type]?.rich_text) });
      }
      return reply(200, { object: "page", id: page.id, url: `https://notion.test/${page.id}` });
    }

    const children = /^\/blocks\/([^/?]+)\/children/.exec(api);
    if (children && method === "GET") {
      const page = n.pages.get(children[1]);
      if (!page) return reply(404, { message: "Could not find block." });
      const all = page.children.map((b) =>
        b.type === "child_page"
          ? { object: "block", id: b.id, type: "child_page", child_page: { title: b.title } }
          : { object: "block", id: b.id, type: b.type, [b.type]: { rich_text: b.rich } },
      );
      return reply(200, cursored(all, new URL(url).searchParams.get("start_cursor"), n.pageSize));
    }
    if (children && method === "PATCH") {
      const page = n.pages.get(children[1]);
      if (!page) return reply(404, { message: "Could not find block." });
      const made = [];
      for (const child of body.children || []) {
        const block = { id: id(), type: child.type, rich: asRich(child[child.type]?.rich_text) };
        if (child.type === "image") block.image = child.image;
        page.children.push(block);
        n.blocks.set(block.id, { block, page });
        made.push({ object: "block", id: block.id, type: block.type });
      }
      return reply(200, { object: "list", results: made });
    }

    const one = /^\/blocks\/([^/?]+)$/.exec(api);
    if (one && method === "PATCH") {
      const held = n.blocks.get(one[1]);
      if (!held) return reply(404, { message: "Could not find block." });
      held.block.rich = asRich(body[held.block.type]?.rich_text) || held.block.rich;
      return reply(200, { object: "block", id: one[1] });
    }

    if (api === "/file_uploads" && method === "POST") {
      const up = { id: id(), filename: body.filename, bytes: 0 };
      n.uploads.set(up.id, up);
      return reply(200, { id: up.id, upload_url: `${state.origin}/notion/upload/${up.id}` });
    }

    return reply(404, { message: `unhandled ${method} ${api}` });
  }

  if (path.startsWith("/notion/upload/") && method === "POST") {
    const n = state.tools.notion;
    const up = n.uploads.get(path.slice("/notion/upload/".length));
    state.calls.push({ method, path: "/file_uploads/send", tool: "notion" });
    if (!up) return reply(404, { message: "Unknown upload." });
    // The file's own bytes, not the multipart envelope around them: a fake
    // that counted the envelope would pass on an upload that sent nothing.
    const whole = await readBody(req);
    const head = whole.indexOf("\r\n\r\n");
    const tail = whole.lastIndexOf("\r\n--");
    up.bytes = head === -1 || tail <= head ? whole.length : tail - (head + 4);
    up.filename = /filename="([^"]+)"/.exec(whole.toString("latin1"))?.[1] || up.filename;
    return reply(200, { id: up.id, status: "uploaded" });
  }

  // ---- ClickUp ------------------------------------------------------------
  if (path.startsWith("/clickup/v2/")) {
    const c = state.tools.clickup;
    const api = path.slice("/clickup/v2".length);
    state.calls.push({ method, path: api, tool: "clickup", token: raw });
    // ClickUp wants the token bare, with no scheme in front of it.
    if (raw !== CLICKUP_TOKEN) return reply(401, { err: "Token invalid", ECODE: "OAUTH_025" });
    const id = () => `c${++c.next}`;
    // An attachment is multipart, so only a JSON body is read as one.
    const json = (req.headers["content-type"] || "").includes("application/json");
    const body =
      json && ["POST", "PUT"].includes(method) ? JSON.parse((await readBody(req)).toString("utf8") || "{}") : null;

    if (api === "/user")
      return reply(200, { user: { id: 42, username: "Test Reviewer", email: "reviewer@example.com" } });
    if (api === "/team") return reply(200, { teams: c.teams });

    const spaces = /^\/team\/([^/?]+)\/space/.exec(api);
    if (spaces) return reply(200, { spaces: c.spaces });

    const lists = /^\/space\/([^/?]+)\/list/.exec(api);
    if (lists && method === "GET")
      return reply(200, { lists: [...c.lists.values()].filter((l) => l.space === lists[1] && !l.folder) });

    const folders = /^\/space\/([^/?]+)\/folder/.exec(api);
    if (folders && method === "GET") return reply(200, { folders: [] });

    const tagged = /^\/space\/([^/?]+)\/tag$/.exec(api);
    if (tagged && method === "POST") {
      const set = c.tags.get(tagged[1]) || new Set();
      set.add(body.tag?.name);
      c.tags.set(tagged[1], set);
      return reply(200, {});
    }

    const listTasks = /^\/list\/([^/?]+)\/task$/.exec(api);
    if (listTasks && method === "GET") {
      const q = new URL(url).searchParams;
      const want = q.get("subtasks") === "true";
      const all = [...c.tasks.values()].filter((t) => t.list === listTasks[1]);
      const rows = want ? all : all.filter((t) => !t.parent);
      // ClickUp hands back a page at a time and says `last_page: false` while
      // there is more. A fake that answers in one page cannot show an adapter
      // that only ever read the first.
      const page = Number(q.get("page") || 0);
      const size = c.pageSize;
      const slice = rows.slice(page * size, page * size + size);
      return reply(200, { tasks: slice, last_page: (page + 1) * size >= rows.length });
    }
    if (listTasks && method === "POST") {
      const task = {
        id: id(),
        name: body.name,
        description: body.description || "",
        text_content: body.description || "",
        parent: body.parent || null,
        list: listTasks[1],
        tags: [],
      };
      task.url = `https://clickup.test/t/${task.id}`;
      c.tasks.set(task.id, task);
      return reply(200, task);
    }

    const taskTag = /^\/task\/([^/?]+)\/tag\/([^/?]+)$/.exec(api);
    if (taskTag && method === "POST") {
      const task = c.tasks.get(taskTag[1]);
      if (!task) return reply(404, { err: "Task not found" });
      const name = decodeURIComponent(taskTag[2]);
      const known = c.tags.get(c.lists.get(task.list)?.space);
      // A tag has to exist in the space before a task can wear it.
      if (!known?.has(name)) return reply(400, { err: "Tag not found", ECODE: "CRTTAG_001" });
      task.tags.push(name);
      return reply(200, {});
    }

    const attach = /^\/task\/([^/?]+)\/attachment$/.exec(api);
    if (attach && method === "POST") {
      const bytes = await readBody(req);
      const name = /filename="([^"]+)"/.exec(bytes.toString("latin1"))?.[1] || "";
      c.attachments.push({ task: attach[1], filename: name, size: bytes.length });
      return reply(200, { id: id(), title: name });
    }

    return reply(404, { err: `unhandled ${method} ${api}` });
  }

  return false;
}
