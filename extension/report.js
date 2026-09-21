// The report tab. The markup was built in the overlay and parked in storage;
// this swaps it in, fetches the pictures and wires the two buttons, because an
// extension page may not run inline scripts.
//
// The pictures are not in that markup. Inlining them meant a twenty-eight
// megabyte string at a hundred annotations, built in the overlay, written to
// storage, read back and parsed — three copies of every screenshot to show
// one. Each `<img>` names its annotation instead, and they are read from
// `shot:<id>` here, one at a time, and sized for the page here too.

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

/** A picture Annot made: a JPEG or PNG data URL, and nothing else. */
const safeShot = (url) => (/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(String(url || "")) ? url : "");

// A picture is capped at 170mm on the page, which at any print density worth
// having is under this. The capture itself is 2400 across.
const PRINT_W = 1700;
const PRINT_H = 960;

/** The same picture, no larger than the page can use. */
async function forPrint(src) {
  if (!safeShot(src)) return "";
  try {
    const img = new Image();
    img.src = src;
    await img.decode();
    const s = Math.min(1, PRINT_W / img.naturalWidth, PRINT_H / img.naturalHeight);
    if (s >= 1) return src;
    const c = document.createElement("canvas");
    c.width = Math.round(img.naturalWidth * s);
    c.height = Math.round(img.naturalHeight * s);
    c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
    const small = c.toDataURL("image/jpeg", 0.92);
    // Never bigger than what it replaces: a small crop re-encoded can be.
    return small.length < src.length ? small : src;
  } catch {
    return src; // a picture that will not decode is one to leave alone
  }
}

/**
 * Every picture in the document, read and sized.
 *
 * One storage read for all of them — a hundred separate reads is a hundred
 * round trips — and then one at a time through the canvas, so the page is
 * readable while they arrive rather than blank until the last one is done.
 * A picture that is not there simply leaves its figure empty, which is what
 * the markup already says happens.
 */
async function fillPictures() {
  const imgs = [...document.querySelectorAll("img[data-pic]")];
  if (!imgs.length) return;
  const keys = [...new Set(imgs.map((i) => `shot:${i.dataset.pic}`))];
  const shots = await chrome.storage.local.get(keys).catch(() => ({}));
  const sized = new Map();
  for (const img of imgs) {
    const raw = shots[`shot:${img.dataset.pic}`]?.[img.dataset.of];
    if (!safeShot(raw)) {
      img.closest("figure")?.remove();
      continue;
    }
    if (!sized.has(raw)) sized.set(raw, await forPrint(raw));
    const src = sized.get(raw);
    if (src) img.src = src;
    else img.closest("figure")?.remove();
  }
}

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
  // Both buttons wait on the pictures. Printing before they are in prints a
  // document with holes in it, and saving before they are in saves one.
  const pictures = fillPictures();
  document.getElementById("printBtn")?.addEventListener("click", async () => {
    await pictures;
    window.print();
  });

  // One file that opens anywhere: every picture is a data URL by the time it
  // is in the page, so the only things that do not travel are the bundled
  // font and these two buttons, and neither goes in the copy that is saved.
  // It is the page that is saved now, not the markup it was built from —
  // the markup names its pictures rather than carrying them.
  document.getElementById("saveBtn")?.addEventListener("click", async () => {
    await pictures;
    const html = `<!doctype html>${document.documentElement.outerHTML}`
      .replace(/@font-face\{[^}]*\}/g, "")
      .replace(/<div class="bar">[\s\S]*?<\/div>/, "");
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
