// One page, two flows. The flow and step live in sync.onboarding so closing
// the tab and coming back resumes where the reviewer left off.
//
//   start    1 Your name · 2 Try it        the first run; ends with done = true
//   connect  1 Connect  · 2 Project        optional: notes land in a tool

const $ = (s) => document.querySelector(s);
const $$ = (s) => [...document.querySelectorAll(s)];
const send = (msg) => chrome.runtime.sendMessage(msg);
const esc = (t) => String(t ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const initials = (n) => (n || "?").trim().split(/\s+/).map((w) => w[0]).join("").slice(0, 2).toUpperCase();

const FLOWS = {
  start: [{ id: "Name", label: "Your name" }, { id: "Try", label: "Try it" }],
  connect: [{ id: "Connect", label: "Connect" }, { id: "Project", label: "Project" }],
};

let state = null;
let containers = [];
let chosen = null;

async function load() {
  state = await send({ type: "settings" });
  return state;
}

const go = async (step, flow) => { await send({ type: "onboarding-set", step, flow }); await render(); };

async function render() {
  await load();
  const { flow = "start", step } = state.onboarding;
  const steps = FLOWS[flow] || FLOWS.start;

  $("#steps").innerHTML = steps.map((s, i) =>
    `${i ? `<span class="sep"></span>` : ""}<span class="s ${i + 1 === step ? "on" : i + 1 < step ? "past" : ""}">
      <span class="n">${i + 1}</span>${esc(s.label)}</span>`).join("");

  $$("section").forEach((el) => el.classList.add("hide"));
  const current = steps[Math.min(step, steps.length) - 1].id;
  $(`#step${current}`).classList.remove("hide");
  $("#shell").classList.toggle("wide", current === "Try");

  ({ Name: renderName, Try: renderTry, Connect: renderConnect, Project: renderProject })[current]();
}

// ---- start 1. your name ---------------------------------------------------
function renderName() {
  const input = $("#reviewer");
  if (state.reviewer && !input.value) input.value = state.reviewer;
  $("#nameBtn").disabled = !input.value.trim();
  setTimeout(() => input.focus(), 0);
}
$("#reviewer").addEventListener("input", () => { $("#nameBtn").disabled = !$("#reviewer").value.trim(); });
$("#nameForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const name = $("#reviewer").value.trim();
  if (!name) return;
  $("#msg0").textContent = "";
  let r;
  try { r = await send({ type: "set-reviewer", name }); } catch (e) { r = { ok: false, error: e.message }; }
  if (!r?.ok) {
    // A stale service worker (unpacked build changed on disk, extension not
    // reloaded) answers "unknown message"; say what to do, not just that it failed.
    $("#msg0").textContent = /unknown message/i.test(r?.error || "")
      ? "BMQ was updated on disk but Chrome is still running the old version. Reload it at chrome://extensions and open this page again."
      : `Could not save your name: ${r?.error || "no answer from the extension"}`;
    return;
  }
  await go(2, "start");
});

// ---- start 2. try it ------------------------------------------------------
function renderTry() {
  const done = state.onboarding.done;
  $("#finished").classList.toggle("hide", !done);
  if (done) {
    $("#finishedWhere").textContent = state.linked
      ? `Notes go to ${state.container.name}. Open any prototype and press “Review this page”.`
      : "Open any prototype and press “Review this page”. Your notes become a report with screenshots, and if the team wants them in Asana, connect it whenever you like.";
    $("#connectLater").classList.toggle("hide", !!state.linked);
  }
}
$("#closeTab").onclick = () => window.close();
$("#connectLater").onclick = () => go(1, "connect");

// The practice overlay writes onboarding.done from inside the iframe.
chrome.storage.onChanged.addListener((changes, area) => {
  if (area === "sync" && changes.onboarding) render();
});

// ---- connect 1. where should notes go --------------------------------------
function renderConnect() {
  $("#destList").innerHTML = state.catalog
    .map((d) => `<button class="dest" data-kind="${esc(d.id)}" aria-pressed="${d.id === state.kind}" ${d.ready ? "" : "disabled"}>
      <span class="nm">${esc(d.name)}</span>${d.ready ? "" : `<span class="soon">Coming soon</span>`}</button>`)
    .join("");

  const picked = !!state.kind;
  $("#authBox").classList.toggle("hide", !picked || state.connected);
  $("#connected").classList.toggle("hide", !state.connected);

  if (picked && !state.connected) {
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
  }

  if (state.connected) {
    $("#av").textContent = initials(state.me.name);
    $("#name").textContent = state.me.name;
    $("#email").textContent = `Connected as ${state.me.email || state.me.name}`;
  }
}

$("#destList").onclick = async (e) => {
  const kind = e.target.closest("[data-kind]")?.dataset.kind;
  if (!kind) return;
  hideOutcomes();
  const r = await send({ type: "choose", kind });
  if (!r.ok) return ($("#msg1").textContent = r.error);
  render();
};

function hideOutcomes() {
  $("#cancelled").classList.add("hide");
  $("#approval").classList.add("hide");
  $("#msg1").textContent = "";
}

async function attempt(button, label, message) {
  const original = button.textContent;
  button.disabled = true;
  button.textContent = label;
  hideOutcomes();
  const r = await message();
  button.disabled = false;
  button.textContent = original;

  if (r.ok) return render();
  // The step stays exactly as it was; only the explanation changes.
  if (r.code === "cancelled") return $("#cancelled").classList.remove("hide");
  if (r.code === "app_approval") return $("#approval").classList.remove("hide");
  $("#msg1").textContent = r.error;
}

$("#oauthBtn").onclick = () => attempt($("#oauthBtn"), "Waiting…", () => send({ type: "connect", method: "oauth" }));
$("#showPat").onclick = () => { $("#patBox").classList.remove("hide"); $("#showPat").classList.add("hide"); $("#token").focus(); };
$("#connectBtn").onclick = () => {
  const token = $("#token").value.trim();
  if (!token) return ($("#msg1").textContent = "Paste your token first.");
  return attempt($("#connectBtn"), "Checking…", () => send({ type: "connect", method: "pat", token }));
};

$("#copyAdmin").onclick = async () => {
  const app = state.help?.appName || "BMQ";
  const note = [
    `Please approve the ${app} app for our ${state.name} workspace.`,
    `${app} is a browser extension for leaving design feedback on live prototypes; it creates tasks and attaches screenshots in a project we choose.`,
    `It has no server of its own — everything stays in the reviewer's browser until they press Send, and it only ever talks to ${state.name}.`,
  ].join("\n");
  await copy(note, $("#copyAdmin"), "Copied the note");
};

$("#toProject").onclick = () => go(2, "connect");
// Back to reports. If the first run never finished, land on the practice step.
$("#skipConnect").onclick = async () => {
  await go(state.onboarding.done ? 2 : state.reviewer ? 2 : 1, "start");
  if (state.onboarding.done) window.close();
};

// ---- connect 2. which project ---------------------------------------------
const when = (iso) => {
  if (!iso) return "";
  const days = Math.floor((Date.now() - Date.parse(iso)) / 864e5);
  if (!Number.isFinite(days)) return "";
  return days <= 0 ? "today" : days === 1 ? "yesterday" : days < 30 ? `${days}d ago` : new Date(iso).toLocaleDateString();
};

async function renderProject() {
  chosen = state.container || null;
  paintOutcome();
  $("#projects").innerHTML = `<div class="empty">Loading…</div>`;
  const r = await send({ type: "containers" });
  if (!r.ok) {
    $("#projects").innerHTML = `<div class="empty">Could not load them.</div>`;
    $("#msg2").textContent = r.error;
    return;
  }
  containers = r.containers;
  paintProjects();
}

function paintProjects() {
  const q = $("#search").value.trim().toLowerCase();
  const list = q ? containers.filter((c) => c.name.toLowerCase().includes(q)) : containers;
  const box = $("#projects");

  if (!containers.length) {
    const help = state.help?.noContainers;
    box.innerHTML = `<div class="empty">${esc(help?.text || "There is nothing to send to yet.")}
      ${help?.url ? `<div style="margin-top:12px"><a href="${esc(help.url)}" target="_blank" rel="noreferrer">${esc(help.linkLabel || "Open it")} ↗</a></div>` : ""}</div>`;
    return;
  }
  if (!list.length) return (box.innerHTML = `<div class="empty">Nothing matches “${esc(q)}”.</div>`);

  // Already in most-recently-modified order; the group label rides along.
  let group = null;
  box.innerHTML = list
    .map((c) => {
      const head = c.group?.name && c.group.name !== group ? ((group = c.group.name), `<div class="grp">${esc(group)}</div>`) : "";
      return `${head}<button class="opt" data-id="${esc(c.id)}" aria-pressed="${chosen?.id === c.id}">
        <span>${esc(c.name)}</span><span class="when">${esc(when(c.modified_at))}</span></button>`;
    })
    .join("");
}

$("#search").oninput = paintProjects;

$("#projects").onclick = async (e) => {
  const id = e.target.closest("[data-id]")?.dataset.id;
  if (!id) return;
  chosen = containers.find((c) => c.id === id) || null;
  const r = await send({ type: "pick-container", container: chosen });
  if (!r.ok) return ($("#msg2").textContent = r.error);
  state.container = chosen;
  paintProjects();
  paintOutcome();
};

function paintOutcome() {
  const box = $("#outcome");
  box.classList.toggle("hide", !chosen);
  $("#finishConnect").disabled = !chosen;
  if (!chosen) return;
  box.innerHTML = `Notes will appear as ${esc(state.words?.item || "item")}s under
    <b>“Prototype review: &lt;site&gt;”</b> in <b>${esc(chosen.name)}</b>.`;
}

$("#invite").onclick = async () => {
  const note = [
    `Install BMQ: ${state.storeUrl}`,
    `Open the prototype, press Review this page, click anything you want changed and write it down.`,
    `Your notes become a report with screenshots. To send them into ${state.name}, connect your own account and choose “${chosen?.name || "…"}”.`,
  ].join("\n");
  await copy(note, $("#invite"), "Copied for your team");
};

// Connecting is a side quest: when it is over, the saved place goes back to
// the main flow so reopening never lands on a finished picker.
$("#finishConnect").onclick = async () => {
  await send({ type: "onboarding-set", flow: "start", step: 2, done: state.onboarding.done });
  if (state.onboarding.done) return window.close();
  render();
};

// ---- shared ---------------------------------------------------------------
async function copy(text, button, said) {
  const original = button.textContent;
  try {
    await navigator.clipboard.writeText(text);
    button.textContent = said;
  } catch {
    button.textContent = "Press Ctrl/Cmd+C";
  }
  setTimeout(() => { button.textContent = original; }, 2400);
}

render();
