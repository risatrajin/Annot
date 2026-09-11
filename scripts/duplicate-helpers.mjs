// Every named function or arrow declared in more than one shipped file.
//
// There is no bundler and no module graph across the overlay's files, so the
// same helper written twice is something only a person would notice — and the
// moment a long file is split into several, writing it twice is the easy
// mistake. `npm run dupes` says so.
//
// A name in two files is not automatically a copy: `pick` is a DiceBear
// component in avatar.js and a hit-test in the overlay, and `sendBatch` names
// the two halves of one flow either side of the message boundary. The list is
// short enough to read; what it must not do is grow quietly.
import { readFile, readdir } from "node:fs/promises";
import { join } from "node:path";

const files = [];
for (const d of ["extension", "extension/destinations"]) {
  for (const f of await readdir(d)) if (f.endsWith(".js") && f !== "loops.js") files.push(join(d, f));
}
const where = new Map();
for (const f of files) {
  const src = await readFile(f, "utf8");
  for (const m of src.matchAll(/(?:^|\n)\s*(?:async\s+)?function\s+([A-Za-z_$][\w$]*)/g)) {
    where.set(m[1], (where.get(m[1]) || new Set()).add(f));
  }
  for (const m of src.matchAll(/(?:^|\n)\s*const\s+([A-Za-z_$][\w$]*)\s*=\s*(?:async\s*)?\(/g)) {
    where.set(m[1], (where.get(m[1]) || new Set()).add(f));
  }
}
const dupes = [...where].filter(([, s]) => s.size > 1);
console.log("names declared in more than one file:", dupes.length);
for (const [n, s] of dupes) console.log(` ${n}: ${[...s].join(", ")}`);
