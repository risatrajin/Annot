// The ClickUp destination adapter.
//
// It maps onto the same shape Asana does: a list is the container, one task
// per prototype is the parent, and each annotation is a subtask of it with its
// labels as ClickUp tags and its screenshot attached. It knows ClickUp's REST
// shape and nothing else — no retries, no pacing, no resumability.
//
// Personal API token only. ClickUp has OAuth, but the token exchange needs a
// client secret that would have to ship inside the extension, and a token the
// reviewer pastes from their own settings costs them one visit and keeps a
// credential out of this repo.

/** Every word a reviewer reads out of this file. See `t` in content.js. */
const t = (key, ...subs) => chrome.i18n.getMessage(key, subs.length ? subs.map(String) : undefined) || key;

const nameOf = (row) => row?.name || "";

/** Every list under a team, with the space it lives in as its group. */
/**
 * Every page of a list's tasks, not the first hundred.
 *
 * ClickUp pages `/list/{id}/task` at 100 and says `last_page` when there are
 * no more. Reading one page is enough against a fake and wrong against a real
 * list: `findOrCreateParent` looks through these for the prototype's own task
 * and makes a second one when it cannot see it, and `listItems` reads the
 * `Annot ref:` out of them to know what a half-sent batch already sent — so an
 * annotation past the first page looks unsent and is written again.
 */
async function everyTask(ctx, listId, query) {
  const all = [];
  for (let page = 0; page < 50; page++) {
    const r = await ctx.http({ method: "GET", path: `/list/${listId}/task?${query}&page=${page}` });
    all.push(...(r.tasks || []));
    if (r.last_page !== false) break;
  }
  return all;
}

async function listsIn(ctx, team) {
  const out = [];
  const { spaces = [] } = await ctx.http({ method: "GET", path: `/team/${team.id}/space?archived=false` });
  for (const space of spaces) {
    const group = { id: space.id, name: `${team.name} · ${space.name}` };
    // A list either sits straight in the space or inside one of its folders.
    const loose = await ctx.http({ method: "GET", path: `/space/${space.id}/list?archived=false` });
    out.push(...(loose.lists || []).map((l) => ({ id: l.id, name: l.name, group })));
    const { folders = [] } = await ctx.http({ method: "GET", path: `/space/${space.id}/folder?archived=false` });
    for (const folder of folders) {
      out.push(...(folder.lists || []).map((l) => ({ id: l.id, name: `${folder.name} / ${l.name}`, group })));
    }
  }
  return out;
}

export const clickup = {
  id: "clickup",
  name: "ClickUp",
  words: { container: "list", parent: "task", item: "subtask" },
  // ClickUp's published ceiling is 100 requests a minute per token.
  limits: { perMinute: 90, uploadGapMs: 350 },
  help: {
    noContainers: {
      text: "This ClickUp account has no lists Annot can see. Make one, then come back and press Refresh.",
      linkLabel: "Open ClickUp",
      url: "https://app.clickup.com/",
    },
    appName: "Annot",
  },

  authMethods() {
    return [
      {
        id: "pat",
        label: "Connect with token",
        field: "ClickUp API token",
        placeholder: "pk_12345678_ABCDEF…",
        where: { label: "Open ClickUp settings", url: "https://app.clickup.com/settings/apps" },
        steps: [
          "In ClickUp, press your avatar at the bottom left and choose Settings.",
          "Open Apps, and under API Token press Generate.",
          "Copy the token and paste it below.",
        ],
        help: "The token stays in your own browser and is sent only to ClickUp.",
      },
    ];
  },

  // ClickUp wants the token on its own, with no scheme in front of it.
  authorize({ auth }) {
    return { Authorization: auth.token, Accept: "application/json" };
  },

  errorText(status, json) {
    return json?.err || json?.error || null;
  },

  async connect(ctx, { token }) {
    const auth = { method: "pat", token };
    const mine = ctx.with({ auth });
    const { user } = await mine.http({ method: "GET", path: "/user" });
    const { teams = [] } = await mine.http({ method: "GET", path: "/team" });
    return {
      auth,
      identity: {
        id: String(user.id),
        name: user.username || user.email || "You",
        email: user.email || "",
        groups: teams.map((team) => ({ id: String(team.id), name: team.name })),
      },
    };
  },

  // A pasted token is not renewable: a rejected one is simply rejected.
  async refresh() {
    return null;
  },

  async listContainers(ctx) {
    const out = [];
    for (const team of ctx.identity?.groups || []) out.push(...(await listsIn(ctx, team)));
    return out;
  },

  async findOrCreateParent(ctx, { host, origin, reporter }) {
    const name = `Prototype review: ${host}`;
    const tasks = await everyTask(ctx, ctx.container.id, "subtasks=false&include_closed=false");
    const found = tasks.find((task) => nameOf(task) === name && !task.parent);
    if (found) return { id: found.id, url: found.url, name: nameOf(found) };

    const task = await ctx.http({
      method: "POST",
      path: `/list/${ctx.container.id}/task`,
      creates: true,
      // Not retried on a guess: `findOrCreateParent` looks before it makes one,
      // so a create whose answer was lost is found by the next press rather
      // than made twice. See `req.creates`.
      body: {
        name,
        description: `${t("parentLive", origin)}\n${t("parentOpenedBy", reporter)}\n\n${t("parentWhat", clickup.words.item)}`,
      },
    });
    return { id: task.id, url: task.url, name };
  },

  /** The subtasks already under the parent, so a half-sent batch can resume. */
  async listItems(ctx, parentId) {
    const tasks = await everyTask(ctx, ctx.container.id, "subtasks=true&include_closed=true");
    return tasks
      .filter((task) => task.parent === parentId)
      .map((task) => ({ id: task.id, url: task.url, body: task.description || task.text_content || "" }));
  },

  async createItem(ctx, { parent, title, body }) {
    const task = await ctx.http({
      method: "POST",
      path: `/list/${ctx.container.id}/task`,
      creates: true,
      // One annotation, written once: see `createOnce` and `req.creates`.
      body: { name: title, description: body, parent: parent.id },
    });
    return { id: task.id, url: task.url };
  },

  /**
   * A tag has to exist in the space before a task can wear it, and which of
   * those two is missing is not something the reviewer should have to know:
   * the second try makes it and puts it on.
   */
  async tag(ctx, { itemId, label }) {
    const put = () => ctx.http({ method: "POST", path: `/task/${itemId}/tag/${encodeURIComponent(label)}`, body: {} });
    try {
      await put();
    } catch {
      await ctx.http({
        method: "POST",
        path: `/space/${ctx.container.group.id}/tag`,
        body: { tag: { name: label } },
      });
      await put();
    }
  },

  async attach(ctx, { itemId, blob, filename }) {
    const form = new FormData();
    form.append("attachment", blob, filename);
    form.append("filename", filename);
    await ctx.http({ method: "POST", path: `/task/${itemId}/attachment`, form, upload: true });
  },
};
