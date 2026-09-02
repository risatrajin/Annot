const $ = (s) => document.querySelector(s);
const send = (msg) => chrome.runtime.sendMessage(msg);
const initials = (n) => (n || "?").trim().split(/\s+/).map((w) => w[0]).join("").slice(0, 2).toUpperCase();
let tab, origin;

async function init() {
  [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  try { origin = new URL(tab.url).origin; } catch { origin = null; }
  const s = await send({ type: "settings" });
  if (!s.connected || !s.me) {
    $("#connect").classList.remove("hide"); $("#ready").classList.add("hide");
    $("#oauthBtn").disabled = !s.oauthAvailable;
    if (!s.oauthAvailable) { $("#patBox").classList.remove("hide"); $("#showPat").classList.add("hide"); $("#msg").textContent = "This build has no Asana app configured, so use a personal access token."; }
    return;
  }
  $("#connect").classList.add("hide"); $("#ready").classList.remove("hide");
  $("#how").innerHTML = s.authKind === "oauth"
    ? `Connected with <b>your Asana sign-in</b>. It renews itself.`
    : `Connected with a <b>personal access token</b> kept in this browser.`;
  $("#av").textContent = initials(s.me.name); $("#name").textContent = s.me.name; $("#email").textContent = s.me.email || "";
  const { activeOrigins = [] } = await chrome.storage.local.get("activeOrigins");
  const on = origin && activeOrigins.includes(origin);
  const web = /^https?:/.test(origin || "");
  $("#toggle").textContent = on ? "Stop reviewing this page" : "Review this page";
  $("#toggle").disabled = !web;
  $("#tabHint").textContent = web ? (on ? `Reviewing ${new URL(origin).hostname}. Click anything on the page to add a note.` : `Turns on hover-and-click notes for ${new URL(origin).hostname}.`) : "Open a web page first.";
  loadProjects(s);
}

async function loadProjects(s) {
  const { workspaces = [] } = await chrome.storage.sync.get("workspaces");
  const sel = $("#project");
  sel.innerHTML = `<option value="">Loading projects…</option>`;
  const groups = [];
  for (const ws of workspaces) {
    const r = await send({ type: "projects", workspace: ws.gid });
    if (r.ok) groups.push({ ws, projects: r.projects });
  }
  sel.innerHTML = `<option value="">Choose a project</option>` + groups.map((g) => `<optgroup label="${esc(g.ws.name)}">${g.projects.map((p) => `<option value="${p.gid}" data-ws="${g.ws.gid}">${esc(p.name)}</option>`).join("")}</optgroup>`).join("");
  if (s.project) sel.value = s.project;
}
const esc = (t) => String(t ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

$("#project").onchange = async () => {
  const opt = $("#project").selectedOptions[0];
  await chrome.storage.sync.set({ project: opt.value || null, projectName: opt.textContent, workspace: opt.dataset.ws || null });
  $("#msg").innerHTML = opt.value ? `<span class="ok">Notes will go to “${esc(opt.textContent)}”.</span>` : "";
};

$("#showPat").onclick = () => { $("#patBox").classList.remove("hide"); $("#showPat").classList.add("hide"); $("#token").focus(); };

async function attempt(button, label, message) {
  const original = button.textContent;
  button.disabled = true; button.textContent = label; $("#msg").textContent = "";
  const r = await message();
  button.disabled = false; button.textContent = original;
  if (!r.ok) { $("#msg").textContent = r.error; return; }
  init();
}

$("#oauthBtn").onclick = () => attempt($("#oauthBtn"), "Waiting for Asana…", () => send({ type: "connect-oauth" }));

$("#connectBtn").onclick = () => {
  const token = $("#token").value.trim();
  if (!token) return ($("#msg").textContent = "Paste your token first.");
  return attempt($("#connectBtn"), "Checking…", () => send({ type: "connect-pat", token }));
};

$("#disconnect").onclick = async () => { await send({ type: "disconnect" }); $("#token").value = ""; init(); };

$("#toggle").onclick = async () => {
  const { activeOrigins = [] } = await chrome.storage.local.get("activeOrigins");
  const on = activeOrigins.includes(origin);
  await chrome.storage.local.set({ activeOrigins: on ? activeOrigins.filter((o) => o !== origin) : [...activeOrigins, origin] });
  try { await chrome.tabs.sendMessage(tab.id, { type: on ? "stop" : "start" }); }
  catch { await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ["content.js"] }); if (!on) await chrome.tabs.sendMessage(tab.id, { type: "start" }); }
  window.close();
};

init();
