// The report tab. The HTML was built in the overlay and parked in storage;
// this only swaps it in and wires the one button, because an extension page
// may not run inline scripts.

// The same room the report stands in: a white page on the dark ground, so the
// one screen that used to look like a bug rather than a state at least looks
// like the thing it is standing in for.
/** Every word on this page, out of `_locales`. See `t` in content.js. */
const t = (key, ...subs) => chrome.i18n.getMessage(key, subs.length ? subs.map(String) : undefined) || key;

const EMPTY = `<main style="max-width:720px;margin:64px auto;background:#fff;border-radius:10px;padding:46px 60px 56px">
  <p style="margin:0 0 6px;font:500 11px/16px var(--annot-font);letter-spacing:.14em;text-transform:uppercase;color:#a8a29e">${t("reportKicker")}</p>
  <h1 style="margin:0;font:500 24px/1.2 var(--annot-font);letter-spacing:-.72px;color:#0c0a09">${t("reportNoneTitle")}</h1>
  <p style="margin:18px 0 0;font:400 15px/22px var(--annot-font);color:#292524">${t("reportNoneWhat")}</p>
</main>`;

const FONT = `:root{--annot-font:"Annot Inter",Inter,system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}
body{margin:0;background:#1c1917;color:#292524;font:400 15px/22px var(--annot-font);-webkit-font-smoothing:antialiased}`;

chrome.storage.local.get("pendingReport").then(({ pendingReport }) => {
  if (!pendingReport) {
    // The one screen that used to look like a bug rather than a state.
    document.title = t("reportNoneTab");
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
