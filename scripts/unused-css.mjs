// Every class declared in the overlay's shadow stylesheet that no markup in
// the same file ever uses. The overlay's CSS and the markup it styles are in
// one file and neither a browser nor a bundler will ever say a rule is dead,
// so this says it: `node scripts/unused-css.mjs`, and it should print none.
//
// Ids are reported too, but hex colours look like ids to a regex, so that half
// is a hint rather than a verdict.
import { readFile } from "node:fs/promises";

const src = await readFile("extension/content.js", "utf8");
const start = src.indexOf("const css = `");
const end = src.indexOf("`;", start);
const css = src.slice(start, end);
const rest = src.slice(0, start) + src.slice(end);

const classes = new Set();
for (const m of css.matchAll(/\.([a-zA-Z][\w-]*)/g)) classes.add(m[1]);
const ids = new Set();
for (const m of css.matchAll(/#([a-zA-Z][\w-]*)/g)) ids.add(m[1]);

const usedClass = (c) => new RegExp(`["'\`\\s.]${c}(?=["'\`\\s.:\\[])|classList[^\\n]*["'\`]${c}["'\`]|class="[^"]*\\b${c}\\b`).test(rest);
const usedId = (i) => new RegExp(`id="${i}"|#${i}\\b|getElementById\\(["'\`]${i}`).test(rest);

const deadC = [...classes].filter((c) => !usedClass(c)).sort();
const deadI = [...ids].filter((i) => !usedId(i)).sort();
console.log("css classes declared:", classes.size, "never seen in markup:", deadC.length);
console.log(deadC.join(" "));
console.log("\ncss ids declared:", ids.size, "never seen:", deadI.length);
console.log(deadI.join(" "));
