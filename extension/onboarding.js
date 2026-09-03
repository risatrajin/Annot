// The three-step first run. One page; the step lives in sync.onboarding so
// closing the tab and coming back resumes where the reviewer left off.

const $ = (s) => document.querySelector(s);
const $$ = (s) => [...document.querySelectorAll(s)];
const send = (msg) => chrome.runtime.sendMessage(msg);
const esc = (t) => String(t ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const initials = (n) => (n || "?").trim().split(/\s+/).map((w) => w[0]).join("").slice(0, 2).toUpperCase();

const STEPS = [
  { n: 1, label: "Connect" },
  { n: 2, label: "Project" },
  { n: 3, label: "Try it" },
];

let state = null;
let containers = [];
let chosen = null;

async function load() {
  state = await send({ type: "settings" });
  return state;
}

const go = async (step) => { await send({ type: "onboarding-set", step }); await render(); };

async function render() {
  await load();
  // The saved step wins, even after setup finished: "Change" in the popup
  // sends the reviewer straight back to step 2.
  const step = state.onboarding.step;

  $("#steps").innerHTML = STEPS.map((s, i) =>
    `${i ? `<span class="sep"></span>` : ""}<span class="s ${s.n === step ? "on" : s.n < step ? "past" : ""}">
      <span class="n">${s.n}</span>${esc(s.label)}</span>`).join("");

  $$("section").forEach((el) => el.classList.add("hide"));
  $(`#step${step}`).classList.remove("hide");
  $("#shell").classList.toggle("wide", step === 3);

  if (step === 1) renderStep1();
  if (step === 2) renderStep2();
  if (step === 3) renderStep3();
}

// ---- 1. where do notes go -------------------------------------------------
function renderStep1() {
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

$("#oauthBtn").onclick = () => attempt($("#oauthBtn"), "Waiting for Asana…", () => send({ type: "connect", method: "oauth" }));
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

$("#toStep2").onclick = () => go(2);

// ---- 2. which project -----------------------------------------------------
const when = (iso) => {
  if (!iso) return "";
  const days = Math.floor((Date.now() - Date.parse(iso)) / 864e5);
  if (!Number.isFinite(days)) return "";
  return days <= 0 ? "today" : days === 1 ? "yesterday" : days < 30 ? `${days}d ago` : new Date(iso).toLocaleDateString();
};

async function renderStep2() {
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
  $("#toStep3").disabled = !chosen;
  if (!chosen) return;
  box.innerHTML = `Notes will appear as ${esc(state.words?.item || "item")}s under
    <b>“Prototype review: &lt;site&gt;”</b> in <b>${esc(chosen.name)}</b>.`;
  // Coming back through "Change" means setup is already finished; there is
  // nothing to practise a second time.
  $("#toStep3").textContent = state.onboarding.done ? "Done" : "Try it out";
}

$("#invite").onclick = async () => {
  const note = [
    `Install BMQ: ${state.storeUrl}`,
    `Then connect your own ${state.name} account and choose the “${chosen?.name || "…"}” project.`,
    `Open the prototype, press Review this page, click anything you want changed and write it down.`,
    `Press Send when your list is done — everything lands in ${chosen?.name || "the project"} with screenshots.`,
  ].join("\n");
  await copy(note, $("#invite"), "Copied for your team");
};

$("#toStep3").onclick = () => (state.onboarding.done ? window.close() : go(3));

// ---- 3. try it ------------------------------------------------------------
function renderStep3() {
  const done = state.onboarding.done;
  $("#finished").classList.toggle("hide", !done);
  if (done) $("#finishedWhere").textContent = `Notes go to ${state.container?.name || "your chosen project"}. Open any prototype and press “Review this page”.`;
}

$("#closeTab").onclick = () => window.close();

// The practice overlay writes onboarding.done from inside the iframe.
chrome.storage.onChanged.addListener((changes, area) => {
  if (area === "sync" && changes.onboarding) render();
});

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
