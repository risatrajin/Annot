const $ = (s) => document.querySelector(s);
const send = (msg) => chrome.runtime.sendMessage(msg);
const esc = (t) => String(t ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

let tab, origin, state;

// There is no setup page. The first run is a modal on the prototype itself, so
// all the popup can do before a name exists is send the reviewer there.
async function init() {
  [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  try { origin = new URL(tab.url).origin; } catch { origin = null; }
  state = await send({ type: "settings" });

  const named = !!state.reviewer;
  $("#setup").classList.toggle("hide", named);
  $("#ready").classList.toggle("hide", !named);
  if (named) $("#status").innerHTML = `<span class="dot"></span>Reviewing as <b>${esc(state.reviewer)}</b> · ${where()}`;
  $("#disconnect").classList.toggle("hide", !state.connected);
  paintToggle(named ? "#toggle" : "#setupToggle", named ? "#tabHint" : "#setupHint");
}

function where() {
  return state.linked ? `Notes go to <b>${esc(state.container.name)}</b>` : "Reports only";
}

function paintToggle(button, hint) {
  const web = /^https?:/.test(origin || "");
  chrome.storage.local.get("activeOrigins").then(({ activeOrigins = [] }) => {
    const on = origin && activeOrigins.includes(origin);
    $(button).textContent = on ? "Stop reviewing this page" : "Review this page";
    $(button).disabled = !web;
    $(hint).textContent = web
      ? on
        ? `Reviewing ${new URL(origin).hostname}. Click anything on the page to add a note.`
        : `Turns on hover-and-click notes for ${new URL(origin).hostname}.`
      : "Open a web page first.";
  });
}

async function toggleReview() {
  const { activeOrigins = [] } = await chrome.storage.local.get("activeOrigins");
  const on = activeOrigins.includes(origin);
  await chrome.storage.local.set({ activeOrigins: on ? activeOrigins.filter((o) => o !== origin) : [...activeOrigins, origin] });
  try { await chrome.tabs.sendMessage(tab.id, { type: on ? "stop" : "start" }); }
  catch { await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ["content.js"] }); if (!on) await chrome.tabs.sendMessage(tab.id, { type: "start" }); }
  window.close();
}

$("#toggle").onclick = toggleReview;
$("#setupToggle").onclick = toggleReview;
$("#disconnect").onclick = async () => { await send({ type: "disconnect" }); init(); };

init();
