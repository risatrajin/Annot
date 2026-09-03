const $ = (s) => document.querySelector(s);
const send = (msg) => chrome.runtime.sendMessage(msg);
const esc = (t) => String(t ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const initials = (n) => (n || "?").trim().split(/\s+/).map((w) => w[0]).join("").slice(0, 2).toUpperCase();
const show = (id) => ["#pick", "#connect", "#ready"].forEach((s) => $(s).classList.toggle("hide", s !== id));

let tab, origin, state;

async function init() {
  [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  try { origin = new URL(tab.url).origin; } catch { origin = null; }
  state = await send({ type: "settings" });

  if (!state.kind) return renderPick();
  if (!state.connected) return renderConnect();
  renderReady();
}

// ---- 1. which destination -------------------------------------------------
function renderPick() {
  show("#pick");
  $("#destList").innerHTML = state.catalog
    .map((d) => `<button class="dest" data-kind="${esc(d.id)}" ${d.ready ? "" : "disabled"}>
      <span>${esc(d.name)}</span>${d.ready ? "" : `<span class="soon">Coming soon</span>`}</button>`)
    .join("");
  $("#destList").onclick = async (e) => {
    const kind = e.target.closest("[data-kind]")?.dataset.kind;
    if (!kind) return;
    const r = await send({ type: "choose", kind });
    if (!r.ok) return ($("#msg").textContent = r.error);
    init();
  };
}

// ---- 2. connect to it -----------------------------------------------------
function renderConnect() {
  show("#connect");
  $("#destName").textContent = state.name;

  const oauth = state.authMethods.find((m) => m.id === "oauth");
  const pat = state.authMethods.find((m) => m.id === "pat");

  $("#oauthBtn").classList.toggle("hide", !oauth);
  if (oauth) $("#oauthBtn").textContent = oauth.label;

  $("#showPat").classList.toggle("hide", !pat || !oauth);
  $("#patBox").classList.toggle("hide", !pat || !!oauth);
  if (pat) {
    $("#showPat").textContent = pat.link || "Use a token instead";
    $("#tokenLabel").textContent = pat.field;
    $("#token").placeholder = pat.placeholder || "";
    $("#connectBtn").textContent = pat.label;
    $("#tokenHelp").textContent = pat.help || "";
  }
  if (!oauth && pat) $("#msg").textContent = `This build has no ${state.name} app configured, so use a personal access token.`;
}

// ---- 3. pick a container and start reviewing -------------------------------
function renderReady() {
  show("#ready");
  $("#av").textContent = initials(state.me.name);
  $("#name").textContent = state.me.name;
  $("#email").textContent = state.me.email || "";
  $("#how").innerHTML = state.authMethod === "oauth"
    ? `Connected to <b>${esc(state.name)}</b> with your sign-in. It renews itself.`
    : `Connected to <b>${esc(state.name)}</b> with a personal access token kept in this browser.`;

  const word = state.words?.container || "destination";
  $("#containerLabel").textContent = `Notes go to this ${word}`;

  const web = /^https?:/.test(origin || "");
  chrome.storage.local.get("activeOrigins").then(({ activeOrigins = [] }) => {
    const on = origin && activeOrigins.includes(origin);
    $("#toggle").textContent = on ? "Stop reviewing this page" : "Review this page";
    $("#toggle").disabled = !web;
    $("#tabHint").textContent = web
      ? on
        ? `Reviewing ${new URL(origin).hostname}. Click anything on the page to add a note.`
        : `Turns on hover-and-click notes for ${new URL(origin).hostname}.`
      : "Open a web page first.";
  });

  loadContainers(word);
}

async function loadContainers(word) {
  const sel = $("#project");
  sel.innerHTML = `<option value="">Loading ${esc(word)}s…</option>`;
  const r = await send({ type: "containers" });
  if (!r.ok) { sel.innerHTML = `<option value="">Could not load</option>`; $("#msg").textContent = r.error; return; }

  const groups = new Map();
  for (const c of r.containers) {
    const key = c.group?.id || "";
    if (!groups.has(key)) groups.set(key, { name: c.group?.name || "", items: [] });
    groups.get(key).items.push(c);
  }
  sel.innerHTML =
    `<option value="">Choose a ${esc(word)}</option>` +
    [...groups.values()]
      .map((g) => `<optgroup label="${esc(g.name)}">${g.items.map((c) => `<option value="${esc(c.id)}">${esc(c.name)}</option>`).join("")}</optgroup>`)
      .join("");
  if (state.container?.id) sel.value = state.container.id;
  sel.dataset.list = JSON.stringify(r.containers);
}

$("#project").onchange = async () => {
  const sel = $("#project");
  const container = JSON.parse(sel.dataset.list || "[]").find((c) => c.id === sel.value) || null;
  await send({ type: "pick-container", container });
  state.container = container;
  $("#msg").innerHTML = container ? `<span class="ok">Notes will go to “${esc(container.name)}”.</span>` : "";
};

async function attempt(button, label, message) {
  const original = button.textContent;
  button.disabled = true; button.textContent = label; $("#msg").textContent = "";
  const r = await message();
  button.disabled = false; button.textContent = original;
  if (!r.ok) { $("#msg").textContent = r.error; return; }
  init();
}

$("#backToPick").onclick = async () => { await send({ type: "disconnect" }); init(); };
$("#showPat").onclick = () => { $("#patBox").classList.remove("hide"); $("#showPat").classList.add("hide"); $("#token").focus(); };
$("#oauthBtn").onclick = () => attempt($("#oauthBtn"), "Waiting…", () => send({ type: "connect", method: "oauth" }));

$("#connectBtn").onclick = () => {
  const token = $("#token").value.trim();
  if (!token) return ($("#msg").textContent = "Paste your token first.");
  return attempt($("#connectBtn"), "Checking…", () => send({ type: "connect", method: "pat", token }));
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
