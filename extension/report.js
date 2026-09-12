// The report tab. The HTML was built in the overlay and parked in storage;
// this only swaps it in and wires the one button, because an extension page
// may not run inline scripts.

const EMPTY = `<main style="max-width:820px;margin:0 auto;padding:64px 24px">
  <h1 style="font:900 34px/40px var(--annot-font);letter-spacing:-.03em;margin:0 0 8px">No report waiting</h1>
  <p style="font:400 16px/24px var(--annot-font);color:#374151;margin:0">
    A report is made from the notes on a prototype. Open the prototype, switch Annot on from the
    toolbar, then press <b>Report with screenshots (PDF)</b> in the notes panel.
  </p>
</main>`;

const FONT = `:root{--annot-font:"Annot Inter",Inter,system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}
body{margin:0;background:#f5f5f5;color:#111111;font:16px/24px var(--annot-font)}`;

chrome.storage.local.get("pendingReport").then(({ pendingReport }) => {
  if (!pendingReport) {
    // The one screen that used to look like a bug rather than a state.
    document.title = "Annot — no report waiting";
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

  // One file that opens anywhere: every picture in the report is already a
  // data URL, so the only things that do not travel are the bundled font and
  // these two buttons, and neither goes in the copy that is saved.
  document.getElementById("saveBtn")?.addEventListener("click", () => {
    const html = pendingReport.replace(/@font-face\{[^}]*\}/g, "").replace(/<div class="bar">[\s\S]*?<\/div>/, "");
    const url = URL.createObjectURL(new Blob([html], { type: "text/html" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `${doc.title
      .replace(/[^a-z0-9]+/gi, "-")
      .replace(/^-|-$/g, "")
      .toLowerCase()}-${new Date().toISOString().slice(0, 10)}.html`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
  });
});
