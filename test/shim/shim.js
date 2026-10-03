// A second destination adapter that exists only in test builds.
//
// It speaks a deliberately un-Asana-like protocol (a "Token" auth scheme, its
// own URL shapes, JSON bodies without a data wrapper, "board"/"card" nouns) so
// the contract suite can prove background.js holds nothing Asana-specific.
// It is never copied into the published package: test/build.mjs drops it in.

const get = async (ctx, path) => ctx.http({ method: "GET", path });

export const shim = {
  id: "shim",
  name: "Shim",
  words: { container: "board", parent: "column", item: "card" },
  limits: { perMinute: 60, uploadGapMs: 350 },

  authMethods() {
    return [
      {
        id: "pat",
        label: "Connect with key",
        field: "Shim key",
        placeholder: "shim-…",
        help: "Any key the shim knows.",
      },
    ];
  },

  authorize({ auth }) {
    return { Authorization: `Token ${auth.token}`, Accept: "application/json" };
  },

  errorText(status, json) {
    return json?.detail || null;
  },

  async connect(ctx, { token }) {
    const auth = { method: "pat", token };
    const me = await get(ctx.with({ auth }), "/me");
    return { auth, identity: { id: me.id, name: me.name, email: me.email, groups: me.groups } };
  },

  // No renewable credential: a rejected key is simply rejected.
  async refresh() {
    return null;
  },

  async listContainers(ctx) {
    const { containers } = await get(ctx, "/containers");
    return containers;
  },

  async findOrCreateParent(ctx, { host, origin, reporter }) {
    const name = `Prototype review: ${host}`;
    const { parents } = await get(ctx, `/parents?container=${encodeURIComponent(ctx.container.id)}`);
    const found = parents.find((p) => p.name === name);
    if (found) return found;
    const { parent } = await ctx.http({
      method: "POST",
      path: "/parents",
      creates: true,
      body: { container: ctx.container.id, name, body: `${origin} — opened by ${reporter}` },
    });
    return parent;
  },

  async listItems(ctx, parentId) {
    const { items } = await get(ctx, `/parents/${parentId}/items`);
    return items;
  },

  async createItem(ctx, { parent, title, body }) {
    const { item } = await ctx.http({
      method: "POST",
      path: `/parents/${parent.id}/items`,
      creates: true,
      body: { title, body },
    });
    return item;
  },

  async tag(ctx, { itemId, label }) {
    await ctx.http({ method: "POST", path: `/items/${itemId}/tags`, body: { label } });
  },

  async attach(ctx, { itemId, blob, filename }) {
    const form = new FormData();
    form.append("parent", itemId);
    form.append("file", blob, filename);
    await ctx.http({ method: "POST", path: `/items/${itemId}/attachments`, form, upload: true });
  },
};
