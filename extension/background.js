// BMQ background: talks to Asana with the reviewer's own token, takes screenshots, opens reports.

// --- bmq:config --- (test builds replace this whole block; see test/build.mjs)
const CONFIG = {
  apiBase: "https://app.asana.com/api/1.0",
};
// --- bmq:config:end ---

const API = CONFIG.apiBase;

async function settings() {
  return chrome.storage.sync.get(["token", "me", "workspace", "project", "projectName"]);
}

async function asana(method, path, body, form) {
  const { token } = await settings();
  if (!token) throw new Error("Connect Asana first (open the BMQ popup).");
  const headers = { Authorization: `Bearer ${token}`, Accept: "application/json" };
  if (!form) headers["Content-Type"] = "application/json";
  const res = await fetch(API + path, { method, headers, body: form ? form : body ? JSON.stringify({ data: body }) : undefined });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json?.errors?.map((e) => e.message).join("; ") || `${res.status} ${res.statusText}`);
  return json;
}

// ---- setup calls used by the popup ----
async function connect(token) {
  await chrome.storage.sync.set({ token });
  const { data: me } = await asana("GET", "/users/me?opt_fields=name,email,workspaces.name");
  await chrome.storage.sync.set({ me: { name: me.name, email: me.email, gid: me.gid }, workspaces: me.workspaces });
  return me;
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

async function findOrCreateParent(project, host, origin, reporter) {
  const name = `Prototype review: ${host}`;
  const r = await asana("GET", `/tasks?project=${project}&opt_fields=name,completed,permalink_url&limit=100`);
  const found = r.data.find((t) => t.name === name && !t.completed);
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

async function sendBatch({ notes, host, origin }, report) {
  const { project, workspace, me } = await settings();
  if (!project) throw new Error("Pick a project in the BMQ popup first.");
  const parent = await findOrCreateParent(project, host, origin, me?.name || "");
  const results = [];
  for (let i = 0; i < notes.length; i++) {
    const n = notes[i];
    report(`Sending ${i + 1} of ${notes.length}…`);
    const notesText = [
      n.desc || "",
      "",
      `On: ${n.element}`,
      `Page: ${n.page_url}`,
      `Element: ${n.selector}`,
      `Reported by: ${n.author_name}`,
      `Browser: ${n.meta?.browser} · Viewport: ${n.meta?.viewport}`,
    ].join("\n").trim();
    const { data: sub } = await asana("POST", `/tasks/${parent.gid}/subtasks`, { name: n.title, notes: notesText });
    for (const label of n.labels || []) {
      try { await asana("POST", `/tasks/${sub.gid}/addTag`, { tag: await tagGid(workspace, label) }); } catch (e) { console.warn("tag", e.message); }
    }
    if (n.screenshot) {
      const form = new FormData();
      form.append("parent", sub.gid);
      form.append("file", await dataUrlToBlob(n.screenshot), `note-${i + 1}.jpg`);
      try { await asana("POST", "/attachments", null, form); } catch (e) { console.warn("attachment", e.message); }
    }
    results.push({ id: n.id, gid: sub.gid, url: sub.permalink_url });
  }
  return { parent: { gid: parent.gid, url: parent.permalink_url, name: parent.name }, results };
}

// ---- messages ----
chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  (async () => {
    switch (msg.type) {
      case "settings": return sendResponse({ ok: true, ...(await settings()) });
      case "connect": return sendResponse({ ok: true, me: await connect(msg.token) });
      case "projects": return sendResponse({ ok: true, projects: await listProjects(msg.workspace) });
      case "capture": {
        const dataUrl = await chrome.tabs.captureVisibleTab(sender.tab.windowId, { format: "png" });
        return sendResponse({ ok: true, dataUrl });
      }
      case "send": {
        const tabId = sender.tab.id;
        const progress = (text) => chrome.tabs.sendMessage(tabId, { type: "progress", text }).catch(() => {});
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
