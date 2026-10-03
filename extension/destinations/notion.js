// The Notion destination adapter.
//
// A review lands as one Notion page per prototype, inside a page the reviewer
// picks: a heading per annotation, what was written under it, and a trailer
// line carrying the labels. It is the Google Docs shape rather than the Asana
// one — a Notion page is a stream of blocks, not a list of records — so the
// same two things are true of it:
//
//   * There is nowhere to put an id, so an entry is found again by its own
//     heading and the `Annot ref:` line inside it.
//   * The core creates an item and then tags and attaches to it. Appending to
//     the page is appending to the entry just written, for as long as the
//     batch is running — `ctx.written` is how tag and attach know that is
//     still true, and `ctx.trailer` is the one block they edit rather than
//     leaving a paragraph behind per label.
//
// Internal integration secret only. Notion's OAuth token exchange needs a
// client secret that would have to ship inside the extension; a secret the
// reviewer makes at notion.so/my-integrations costs them one visit and keeps a
// credential out of this repo. The page they want to send to has to be shared
// with that integration, which is Notion's own permission model and is what
// the connect step says.

/** Every word a reviewer reads out of this file. See `t` in content.js. */
const t = (key, ...subs) => chrome.i18n.getMessage(key, subs.length ? subs.map(String) : undefined) || key;

const VERSION = "2022-06-28";
const text = (content) => [{ type: "text", text: { content: String(content).slice(0, 2000) } }];
const paragraph = (content) => ({ object: "block", type: "paragraph", paragraph: { rich_text: text(content) } });

/** The plain words of a block, whatever kind of block it is. */
function wordsOf(block) {
  const body = block?.[block?.type];
  const rich = body?.rich_text;
  if (!Array.isArray(rich)) return "";
  return rich.map((r) => r.plain_text ?? r.text?.content ?? "").join("");
}

/** A page's own title, out of whichever property holds it. */
function titleOf(page) {
  const props = Object.values(page?.properties || {});
  const titleProp = props.find((p) => p?.type === "title");
  return (titleProp?.title || []).map((r) => r.plain_text ?? r.text?.content ?? "").join("") || t("notionUntitled");
}

const HEADINGS = ["heading_1", "heading_2", "heading_3"];
const headingKind = (options) => (HEADINGS.includes(options?.heading) ? options.heading : "heading_2");

/**
 * Every page of a Notion list, not the first hundred.
 *
 * Notion pages everything at 100 and hands back a `next_cursor`. A fake that
 * answers in one page cannot show what that costs, and the cost is not a
 * missing row: `listItems` reads the `Annot ref:` out of the blocks to know
 * what a half-sent batch already sent, and an annotation is a heading plus its
 * paragraphs — so a hundred blocks is about thirty annotations. Stopping there
 * means the thirty-first looks unsent, and pressing Send again writes it into
 * the reviewer's page a second time. `findOrCreateParent` reads the same
 * children to find the prototype's own page, and stopping there makes a second
 * one beside it.
 */
async function everyChild(ctx, id) {
  const all = [];
  let cursor = null;
  do {
    const q = new URLSearchParams({ page_size: "100" });
    if (cursor) q.set("start_cursor", cursor);
    const r = await ctx.http({ method: "GET", path: `/blocks/${id}/children?${q}` });
    all.push(...(r.results || []));
    cursor = r.has_more ? r.next_cursor : null;
  } while (cursor);
  return all;
}

/** The same, for the pages this integration has been given. */
async function everyPage(ctx) {
  const all = [];
  let cursor = null;
  do {
    const body = {
      filter: { value: "page", property: "object" },
      sort: { direction: "descending", timestamp: "last_edited_time" },
      page_size: 100,
    };
    if (cursor) body.start_cursor = cursor;
    const r = await ctx.http({ method: "POST", path: "/search", body });
    all.push(...(r.results || []));
    cursor = r.has_more ? r.next_cursor : null;
  } while (cursor);
  return all;
}

export const notion = {
  id: "notion",
  name: "Notion",
  // A Notion page is not a task list: what a review becomes here is a page
  // inside a page, and one entry per annotation down it.
  words: { container: "page", parent: "page", item: "entry" },
  // Notion's published ceiling is roughly three requests a second.
  limits: { perMinute: 150, uploadGapMs: 400 },
  help: {
    noContainers: {
      text: "Annot can only see pages you have shared with your integration. Open a page in Notion, press ⋯ → Connections → and add it, then come back and press Refresh.",
      linkLabel: "Open Notion",
      url: "https://www.notion.so/",
    },
    appName: "Annot",
  },

  authMethods() {
    return [
      {
        id: "pat",
        label: "Connect with secret",
        field: "Notion internal integration secret",
        placeholder: "ntn_…",
        // Steps rather than a paragraph: this is a thing to do in another tab
        // while reading, and the second half of it — sharing the page with
        // the integration — is the one everybody misses, because nothing in
        // Notion asks for it and the list here just comes back empty.
        where: { label: "Open Notion integrations", url: "https://www.notion.so/my-integrations" },
        steps: [
          "In Notion, open Settings → Connections → Develop or manage integrations, and press New integration.",
          "Name it Annot, pick your workspace, and create it.",
          "Copy the Internal Integration Secret and paste it below.",
          "Open the page you want annotations to land in, press ⋯ → Connections, and add Annot. Notion shows an integration only the pages it has been given — without this the list of pages comes back empty.",
        ],
        help: "The secret stays in your own browser and is sent only to Notion.",
      },
    ];
  },

  authorize({ auth }) {
    return {
      Authorization: `Bearer ${auth.token}`,
      "Notion-Version": VERSION,
      Accept: "application/json",
    };
  },

  errorText(status, json) {
    return json?.message || null;
  },

  async connect(ctx, { token }) {
    const auth = { method: "pat", token };
    const me = await ctx.with({ auth }).http({ method: "GET", path: "/users/me" });
    const owner = me?.bot?.owner?.user;
    return {
      auth,
      identity: {
        id: me.id,
        name: owner?.name || me.name || "You",
        email: owner?.person?.email || "",
        // Notion has no workspaces to choose between here: an integration
        // belongs to one, and the pages it can see are that one's.
        groups: [{ id: "notion", name: me?.bot?.workspace_name || "Notion" }],
      },
    };
  },

  async refresh() {
    return null;
  },

  /** The pages the integration has been given, most recently edited first. */
  async listContainers(ctx) {
    const group = ctx.identity?.groups?.[0] || { id: "notion", name: "Notion" };
    return (await everyPage(ctx))
      .filter((p) => p.object === "page" && !p.archived)
      .map((p) => ({ id: p.id, name: titleOf(p), group }));
  },

  async findOrCreateParent(ctx, { host, origin, reporter }) {
    const name = `Prototype review: ${host}`;
    const kids = await everyChild(ctx, ctx.container.id);
    const found = kids.find((b) => b.type === "child_page" && b.child_page?.title === name);
    if (found) return { id: found.id, url: `https://www.notion.so/${found.id.replace(/-/g, "")}`, name };

    const page = await ctx.http({
      method: "POST",
      path: "/pages",
      creates: true,
      // Not retried on a guess: `findOrCreateParent` looks before it makes one,
      // so a create whose answer was lost is found by the next press rather
      // than made twice. See `req.creates`.
      body: {
        parent: { type: "page_id", page_id: ctx.container.id },
        properties: { title: { title: text(name) } },
        children: [paragraph(t("parentLive", origin)), paragraph(t("parentOpenedBy", reporter))],
      },
    });
    return { id: page.id, url: page.url || `https://www.notion.so/${page.id.replace(/-/g, "")}`, name };
  },

  /**
   * What is already on the page, one entry per heading. The page's own
   * structure is what tells them apart: nothing is written down twice for a
   * half-sent batch to know where it got to.
   */
  async listItems(ctx, parentId) {
    const url = `https://www.notion.so/${String(parentId).replace(/-/g, "")}`;
    const items = [];
    let open = null;
    for (const block of await everyChild(ctx, parentId)) {
      if (HEADINGS.includes(block.type)) {
        open = { url, body: "", title: wordsOf(block), block: block.id };
        items.push(open);
      } else if (open) {
        open.body += (open.body ? "\n" : "") + wordsOf(block);
      }
    }
    return items.map((i) => ({
      ...i,
      id: /Annot ref:\s*(\S+)/.exec(i.body)?.[1] || i.title,
      url: `${url}#${String(i.block).replace(/-/g, "")}`,
    }));
  },

  /**
   * One entry, appended: the heading, what was written, and an empty line
   * after it for the labels and the picture to be written into.
   */
  async createItem(ctx, { parent, title, body, ref }) {
    const kind = headingKind(ctx.options);
    const r = await ctx.http({
      method: "PATCH",
      path: `/blocks/${parent.id}/children`,
      creates: true,
      // One annotation, written once: see `createOnce` and `req.creates`.
      body: {
        children: [
          { object: "block", type: kind, [kind]: { rich_text: text(title) } },
          ...String(body)
            .split("\n")
            .map((line) => paragraph(line)),
          paragraph(""),
        ],
      },
    });
    const made = r.results || [];
    // The entry just written is the last thing on the page, which is what
    // makes appending to "the end" the same as appending to it. That is only
    // true of this one, so it is remembered: on a resumed batch the core tags
    // entries that are already above others.
    ctx.written = ref;
    ctx.trailer = made[made.length - 1]?.id || null;
    ctx.trailerText = "";
    return {
      id: ref,
      url: `${parent.url}#${String(made[0]?.id || parent.id).replace(/-/g, "")}`,
    };
  },

  /** Into the entry's own trailing line, rather than a paragraph per label. */
  async tag(ctx, { itemId, label }) {
    if (ctx.written !== itemId || !ctx.trailer) return; // already on the page, from the run that wrote it
    ctx.trailerText = `${ctx.trailerText}${ctx.trailerText ? " " : ""}#${label}`;
    await ctx.http({
      method: "PATCH",
      path: `/blocks/${ctx.trailer}`,
      body: { paragraph: { rich_text: text(ctx.trailerText) } },
    });
  },

  /**
   * Notion takes the picture itself: a file upload, then an image block that
   * points at it. Nothing is published anywhere — the file belongs to the
   * reviewer's workspace, like the page it lands on.
   */
  async attach(ctx, { itemId, blob, filename }) {
    if (ctx.written !== itemId || !ctx.trailer) return; // the picture is already on it
    const made = await ctx.http({
      method: "POST",
      path: "/file_uploads",
      body: { filename, content_type: blob.type || "image/jpeg" },
      upload: true,
    });
    const form = new FormData();
    form.append("file", blob, filename);
    await ctx.http({ method: "POST", url: made.upload_url, form, upload: true });
    await ctx.http({
      method: "PATCH",
      path: `/blocks/${ctx.trailer}`,
      body: {
        paragraph: { rich_text: text(ctx.trailerText) },
      },
    });
    await ctx.http({
      method: "PATCH",
      path: `/blocks/${ctx.parent.id}/children`,
      body: {
        children: [{ object: "block", type: "image", image: { type: "file_upload", file_upload: { id: made.id } } }],
      },
    });
  },
};
