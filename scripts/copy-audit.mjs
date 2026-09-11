// Every user-visible string Annot can say, and where it says it.
//
// There is no string table — the copy is written where it is shown, which is
// what keeps it honest about its context — so this reads it back out. Run it
// before a release and read the whole thing in one sitting: vague wording,
// two voices, and a message that names no next step are all things you only
// see when the strings are next to each other.
//
//   node scripts/copy-audit.mjs > docs/COPY.md

import { readFile, readdir } from "node:fs/promises";
import { join } from "node:path";

const FILES = [];
for (const dir of ["extension", "extension/destinations"]) {
  for (const f of await readdir(dir)) if (/\.(js|html)$/.test(f) && f !== "loops.js") FILES.push(join(dir, f));
}

/** Where in the file this line is, said in the overlay's own words. */
function place(src, index) {
  const before = src.slice(0, index);
  const fns = [
    ...before.matchAll(
      /(?:^|\n)\s*(?:async\s+)?function\s+([A-Za-z_$][\w$]*)|(?:^|\n)\s*const\s+([A-Za-z_$][\w$]*)\s*=\s*(?:async\s*)?\(/g,
    ),
  ];
  const last = fns.at(-1);
  return last ? last[1] || last[2] : "(top level)";
}

// Things that look like copy and are not: selectors, keys, classes, urls.
const NOT_COPY =
  /^[\w-]*$|^[.#[]|^https?:|^chrome|^data:|^\/|^[A-Za-z-]+\/[A-Za-z-]+$|^\d|^[{}()[\]<>/\\|=+*%$@^~`]+$|^(px|ms|rgba?)\b/;
const WORDS = /[A-Za-z]{2,}\s+[A-Za-z]{2,}/; // at least two words

const rows = [];
for (const f of FILES) {
  const src = await readFile(f, "utf8");
  for (const m of src.matchAll(/"((?:[^"\\\n]|\\.){4,})"|'((?:[^'\\\n]|\\.){4,})'|`((?:[^`\\]|\\.){4,}?)`/g)) {
    const raw = (m[1] ?? m[2] ?? m[3] ?? "").replace(/\s+/g, " ").trim();
    if (!raw || NOT_COPY.test(raw) || !WORDS.test(raw)) continue;
    if (/^[a-z-]+:\s/.test(raw) && /[;{]/.test(raw)) continue; // css
    if (raw.includes("<") && raw.includes("class=")) continue; // markup, not copy
    // A template literal that swallowed code between its ${ } holes is not a
    // string anyone reads; it is the shape of the file around one.
    if (/\/\*\*|function |=> |const |return |;\s*\}/.test(raw)) continue;
    const line = src.slice(0, m.index).split("\n").length;
    rows.push({ file: f.replace("extension/", ""), line, where: place(src, m.index), text: raw.slice(0, 200) });
  }
}

console.log("# Annot copy\n");
console.log(`Every user-visible string, read out of the source by \`npm run copy\`.`);
console.log(`${rows.length} strings, ${new Set(rows.map((r) => r.file)).size} files. Generated — do not edit.\n`);
let file = null;
for (const r of rows.sort((a, b) => a.file.localeCompare(b.file) || a.line - b.line)) {
  if (r.file !== file) {
    file = r.file;
    console.log(`\n## ${file}\n`);
  }
  console.log(`- \`${r.where}\` (${r.line}) — ${r.text}`);
}
