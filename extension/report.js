// The report tab. The HTML was built in the overlay and parked in storage;
// this only swaps it in and wires the one button, because an extension page
// may not run inline scripts.

const EMPTY = `<main style="max-width:820px;margin:0 auto;padding:64px 24px">
  <h1 style="font:900 34px/40px var(--bmq-font);letter-spacing:-.03em;margin:0 0 8px">No report waiting</h1>
  <p style="font:400 16px/24px var(--bmq-font);color:#454745;margin:0">
    A report is made from the notes on a prototype. Open the prototype, switch BMQ on from the
    toolbar, then press <b>Report with screenshots (PDF)</b> in the notes panel.
  </p>
</main>`;

const FONT = `:root{--bmq-font:"Plus Jakarta Sans",Inter,system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}
body{margin:0;background:#e8ebe6;color:#0e0f0c;font:16px/24px var(--bmq-font)}`;

chrome.storage.local.get("pendingReport").then(({ pendingReport }) => {
  if (!pendingReport) {
    // The one screen that used to look like a bug rather than a state.
    document.title = "BMQ — no report waiting";
    document.head.innerHTML = `<style>${FONT}</style>`;
    document.body.innerHTML = EMPTY;
    return;
  }
  const doc = new DOMParser().parseFromString(pendingReport, "text/html");
  document.title = doc.title;
  document.head.innerHTML = doc.head.innerHTML;
  document.body.innerHTML = doc.body.innerHTML;
  document.body.style.margin = "";
  document.getElementById("printBtn")?.addEventListener("click", () => window.print());
});
