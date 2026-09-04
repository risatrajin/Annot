const $ = (s) => document.querySelector(s);
const send = (msg) => chrome.runtime.sendMessage(msg);
const esc = (t) => String(t ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

let tab, origin, state;

// Setup lives on onboarding.html. Set up means: the reviewer has a name and
// has finished the practice run. Connecting a tool is optional on top.
const isSetUp = (s) => !!s.reviewer && !!s.onboarding?.done;

async function init() {
  [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  try { origin = new URL(tab.url).origin; } catch { origin = null; }
  state = await send({ type: "settings" });

  const ready = isSetUp(state);
  $("#setup").classList.toggle("hide", ready);
  $("#ready").classList.toggle("hide", !ready);
  if (!ready) return renderSetup();
  renderReady();
}

function renderSetup() {
  $("#setupLead").textContent = state.reviewer
    ? `Almost there, ${state.reviewer}. One step left.`
    : "BMQ is not set up yet. It takes about a minute.";
  $("#setupBtn").textContent = state.reviewer ? "Finish setting up" : "Set up BMQ";
}

function renderReady() {
  const where = state.linked
    ? `Notes go to <b>${esc(state.container.name)}</b> · <a href="#" id="change">Change</a>`
    : `Reports only · <a href="#" id="connect">Connect a tool</a>`;
  $("#status").innerHTML = `<span class="dot"></span>Reviewing as <b>${esc(state.reviewer)}</b> · ${where}`;
  $("#change")?.addEventListener("click", async (e) => { e.preventDefault(); await send({ type: "open-onboarding", flow: "connect", step: 2 }); window.close(); });
  $("#connect")?.addEventListener("click", async (e) => { e.preventDefault(); await send({ type: "open-onboarding", flow: "connect", step: 1 }); window.close(); });
  $("#disconnect").classList.toggle("hide", !state.connected);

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
}

$("#setupBtn").onclick = async () => { await send({ type: "open-onboarding" }); window.close(); };

$("#disconnect").onclick = async () => { await send({ type: "disconnect" }); init(); };

$("#toggle").onclick = async () => {
  const { activeOrigins = [] } = await chrome.storage.local.get("activeOrigins");
  const on = activeOrigins.includes(origin);
  await chrome.storage.local.set({ activeOrigins: on ? activeOrigins.filter((o) => o !== origin) : [...activeOrigins, origin] });
  try { await chrome.tabs.sendMessage(tab.id, { type: on ? "stop" : "start" }); }
  catch { await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ["content.js"] }); if (!on) await chrome.tabs.sendMessage(tab.id, { type: "start" }); }
  window.close();
};

init();
