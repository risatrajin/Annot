// Every class declared in the overlay's shadow stylesheet that no markup in
// the same file ever uses. The overlay's CSS and the markup it styles are in
// one file and neither a browser nor a bundler will ever say a rule is dead,
// so this says it: `node scripts/unused-css.mjs`, and it should print none.
//
// Ids are reported too, but hex colours look like ids to a regex, so that half
// is a hint rather than a verdict.
import { readFile } from "node:fs/promises";

const styles = await readFile("extension/styles.js", "utf8");
// Only what is inside the template literal: the wrapper around it mentions
// `root.AnnotStyles`, and a dotted name is what this looks for.
const whole = styles.slice(styles.indexOf("const css = `"), styles.lastIndexOf("`;"));
// A `url("data:image/svg+xml,…")` is a picture, not a rule. The dot in
// `www.w3.org` reads as a class to the regex below, and two dead classes
// nobody declared is exactly the kind of noise that gets a report ignored.
const css = whole.replace(/url\(\s*(['"]?)data:[^)]*\1\s*\)/g, "url()");
const rest = await readFile("extension/content.js", "utf8");

const classes = new Set();
for (const m of css.matchAll(/\.([a-zA-Z][\w-]*)/g)) classes.add(m[1]);
const ids = new Set();
// A hex colour that happens to start with a letter — #fafafa, #e7e5e4 —
// looks exactly like an id to this regex, and reporting seven of those as
// dead ids is what made this half of the report worth ignoring.
const hex = (s) => /^[0-9a-fA-F]{3,8}$/.test(s) && [3, 4, 6, 8].includes(s.length);
for (const m of css.matchAll(/#([a-zA-Z][\w-]*)/g)) if (!hex(m[1])) ids.add(m[1]);

const usedClass = (c) =>
  new RegExp(`["'\`\\s.]${c}(?=["'\`\\s.:\\[])|classList[^\\n]*["'\`]${c}["'\`]|class="[^"]*\\b${c}\\b`).test(rest);
const usedId = (i) => new RegExp(`id="${i}"|#${i}\\b|getElementById\\(["'\`]${i}`).test(rest);

const deadC = [...classes].filter((c) => !usedClass(c)).sort();
const deadI = [...ids].filter((i) => !usedId(i)).sort();
console.log("css classes declared:", classes.size, "never seen in markup:", deadC.length);
console.log(deadC.join(" "));
console.log("\ncss ids declared:", ids.size, "never seen:", deadI.length);
console.log(deadI.join(" "));
