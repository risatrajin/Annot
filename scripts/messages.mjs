// Every key the extension asks `chrome.i18n` for, against every key the
// message files carry — both ways, and for every language: `node
// scripts/messages.mjs`, and it should print none.
//
// Three things go wrong with a message file and none of them is a syntax
// error, so none of them is caught by anything else:
//
//   a key asked for that no file has     → the reviewer reads the key
//   a key in the file nobody asks for    → a translator writes dead words
//   a key in `en` that `bn` has not got  → that language falls back silently
//
// It also checks the placeholders line up. `$1` in English and none in
// Bengali is a sentence that loses its number in one language only, and a
// missing number reads as a finished sentence rather than a bug.
import { readFile, readdir } from "node:fs/promises";
import { join } from "node:path";

// Every file that can put a word in front of a reviewer, adapters included:
// an adapter's error is read in the overlay like any other.
const SRC = [
  "content.js",
  "background.js",
  "report.js",
  "writing.js",
  "avatar.js",
  "anchor.js",
  "offscreen.js",
  "permission.js",
  "destinations/index.js",
  "destinations/oauth.js",
  "destinations/asana.js",
  "destinations/gdocs.js",
  "destinations/notion.js",
  "destinations/clickup.js",
];
const LOCALES = "extension/_locales";

// What the manifest asks for, which is not a `t()` call: `__MSG_name__`.
const manifest = await readFile("extension/manifest.json", "utf8");
const asked = new Set([...manifest.matchAll(/__MSG_([A-Za-z0-9_]+)__/g)].map((m) => m[1]));
const subsFor = new Map();

for (const file of SRC) {
  let src;
  try {
    src = await readFile(join("extension", file), "utf8");
  } catch {
    continue; // not every one of these exists in every build
  }
  // `t("key")`, `t("key", a, b)` and `chrome.i18n.getMessage("key", …)`.
  for (const m of src.matchAll(/(?:\bt|chrome\.i18n\.getMessage)\(\s*"([A-Za-z0-9_]+)"/g)) {
    asked.add(m[1]);
    // How many arguments follow the key. Walked with a depth count rather than
    // read off a regex: `t("k", esc(a || "x"), b)` has two arguments, and
    // every bracket-free shortcut for counting them reads it as one or three.
    let i = m.index + m[0].length;
    let depth = 0;
    let n = 0;
    for (; i < src.length; i++) {
      const ch = src[i];
      if ("([{".includes(ch)) depth++;
      else if (")]}".includes(ch)) {
        if (depth === 0) break; // the call's own closing bracket
        depth--;
      } else if (ch === "," && depth === 0) n++;
      else if (ch === '"' || ch === "'" || ch === "`") {
        // Step over a string, so a bracket or comma inside one is not counted.
        const quote = ch;
        for (i++; i < src.length && src[i] !== quote; i++) if (src[i] === "\\") i++;
      }
    }
    subsFor.set(m[1], Math.max(subsFor.get(m[1]) ?? 0, n));
  }
}

const langs = (await readdir(LOCALES, { withFileTypes: true })).filter((d) => d.isDirectory()).map((d) => d.name);
const files = new Map();
for (const lang of langs) {
  files.set(lang, JSON.parse(await readFile(join(LOCALES, lang, "messages.json"), "utf8")));
}

const problems = [];
const en = files.get("en");
if (!en) problems.push("no en/messages.json — it is the fallback every other language rests on");

for (const key of [...asked].sort()) {
  if (!en?.[key]) problems.push(`asked for but not in en: ${key}`);
}
for (const key of Object.keys(en || {}).sort()) {
  if (!asked.has(key)) problems.push(`in en but nobody asks for it: ${key}`);
}

// And every manifest string the browser shows a reviewer has to be one of
// those keys. Nothing else catches this: a sentence typed straight into the
// manifest asks for no key, so no key is missing and none is unused — it
// simply renders in English whatever language the browser is in. The toolbar
// button's tooltip was exactly that, beside a name and a description that
// were both translated.
{
  const m = JSON.parse(manifest);
  const shown = {
    name: m.name,
    description: m.description,
    "action.default_title": m.action?.default_title,
    ...Object.fromEntries(
      Object.entries(m.commands ?? {}).map(([k, v]) => [`commands.${k}.description`, v?.description]),
    ),
  };
  for (const [where, text] of Object.entries(shown)) {
    if (text == null) continue;
    if (!/^__MSG_[A-Za-z0-9_]+__$/.test(text)) {
      problems.push(`manifest.json: ${where} is "${text}", not a __MSG_ key`);
    }
  }
}
for (const [lang, msgs] of files) {
  if (lang === "en") continue;
  for (const key of Object.keys(en || {})) {
    if (!msgs[key]) problems.push(`in en, missing from ${lang}: ${key}`);
  }
  for (const key of Object.keys(msgs)) {
    if (!en?.[key]) problems.push(`in ${lang}, not in en: ${key}`);
  }
}
// The placeholders a message uses have to match what the call site hands it,
// in every language.
const holes = (s) => new Set([...String(s).matchAll(/\$(\d)/g)].map((m) => Number(m[1])));
for (const [lang, msgs] of files) {
  for (const [key, entry] of Object.entries(msgs)) {
    const used = holes(entry.message);
    const given = subsFor.get(key) ?? 0;
    for (const i of used) {
      if (i > given) problems.push(`${lang}/${key} uses $${i} but the call passes ${given}`);
    }
    if (lang !== "en") {
      const enHoles = holes(en?.[key]?.message ?? "");
      for (const i of enHoles) if (!used.has(i)) problems.push(`${lang}/${key} drops $${i}, which en fills in`);
    }
  }
}

// The bug this caught the first time it could have: `title=t("k")` inside a
// template literal is an unquoted HTML attribute whose value is the source
// text. It renders, it passes every test that does not read a tooltip, and
// every tooltip in the overlay says `t("wallTurn")`.
for (const file of SRC) {
  let src;
  try {
    src = await readFile(join("extension", file), "utf8");
  } catch {
    continue;
  }
  for (const m of src.matchAll(/[A-Za-z-]+=t\("[A-Za-z0-9_]+"\)/g)) {
    problems.push(`${file}: ${m[0]} — an HTML attribute needs "\${…}" around it`);
  }
}

// `t` is one letter, and any local of that name silently turns the next
// `t("someKey")` in its block into a string being called. `const { title: t } =
// it` did exactly that to the toast after an edit: no lint error, and a
// TypeError only on the path that saves one. ESLint's `no-shadow` catches it
// and thirteen harmless others; this catches the one that bites.
const BINDS_T = [
  /\b(?:const|let|var)\s+t\s*=(?!=)/g, //            const t = …
  /[:,{]\s*t\s*[,}]/g, //                             { title: t }  or  { t, … }
  /\(\s*t\s*(?:,|\)\s*=>)/g, //                        (t) => …  and  (t, x) => …
  /\bfunction\s+t\b/g,
];
for (const file of SRC) {
  let src;
  try {
    src = await readFile(join("extension", file), "utf8");
  } catch {
    continue;
  }
  // Only where the helper is actually used. `avatar.js` draws nine tiles and
  // `offscreen.js` holds a recorder; neither says a word to anyone, and `t`
  // is a fine name for a local in a file that never calls it.
  if (!/\bt\("/.test(src)) continue;
  // The declaration of the helper itself is the one that is allowed.
  src = src.replace(/const t = \(key, \.\.\.subs\)/g, "const HELPER = (key, ...subs)");
  for (const pattern of BINDS_T) {
    for (const m of src.matchAll(pattern)) {
      const line = src.slice(0, m.index).split("\n").length;
      problems.push(`${file}:${line}: \`${m[0].trim()}\` shadows t(), the one way a word reaches a reviewer`);
    }
  }
}

// The mistake none of the checks above can see: a sentence written straight
// into the source. It asks for no key, so nothing is missing and nothing is
// unused — it simply renders in English whatever language the reviewer is
// reading. Two shapes are worth catching precisely, and neither has a false
// positive in this repo: a literal handed to something that shows it, and the
// text between two tags in a template literal.
const SHOWS = /\b(?:warn|trouble|toast|say|sayHtml|Error)\s*\(|\.(?:textContent|title)\s*=|\berror:/;
// A whole sentence, wherever it is written. The two shapes above look at what
// a line *does* with a string, and the connect steps every destination carries
// do nothing with theirs — they are entries in an object and items in an array,
// so a reviewer read four screens of English in a Bengali overlay and no gate
// here had an opinion. writing.js is the one file this cannot apply to: its
// PROMPTS are instructions to a model rather than words anybody reads, and the
// one language-dependent part of them says so in the prompt itself.
const SENTENCE = /(["`])([A-Z][^"`\\]{24,}?[.?!])\1/g;
const NO_SENTENCES = new Set(["writing.js"]);
const LITERAL = /(["`])((?:[^"`\\]|\\.)*?)\1/g;
const TEXTNODE = /<(?:p|span|b|h[1-6]|li|em|strong|button|figcaption|label|small)\b[^>]*>([^<>${}`"]{12,})</g;
// `Annot ref:` is read back out of what a destination stored, so translating
// it would orphan every entry written before the translation.
const NOT_COPY = new Set(["Annot ref:"]);
const reads = (raw) => {
  const text = raw.replace(/\$\{[^}]*\}/g, " ").trim();
  if (NOT_COPY.has(raw.trim())) return false;
  // Two words a person would read, rather than one identifier.
  if (!/[a-z]{3,}[ ,:][a-z]{3,}|[A-Z][a-z]{2,} [a-z]{3,}/.test(text)) return false;
  if (/[{;]\s*[-a-z]+\s*:/.test(text)) return false; //              a stylesheet
  if (/^[a-z][a-z- ]*$/.test(text) && text.split(/\s+/).length <= 4) return false; // a class list
  return true;
};
for (const file of SRC) {
  let src;
  try {
    src = await readFile(join("extension", file), "utf8");
  } catch {
    continue;
  }
  src.split("\n").forEach((line, i) => {
    const start = line.trim();
    if (start.startsWith("//") || start.startsWith("*") || start.startsWith("/*")) return;
    const found = [];
    if (SHOWS.test(line)) for (const m of line.matchAll(LITERAL)) if (reads(m[2])) found.push(m[2]);
    for (const m of line.matchAll(TEXTNODE)) if (reads(m[1])) found.push(m[1]);
    if (!NO_SENTENCES.has(file)) for (const m of line.matchAll(SENTENCE)) if (reads(m[2])) found.push(m[2]);
    for (const said of found) {
      problems.push(`${file}:${i + 1}: "${said.trim().slice(0, 60)}" is written here, not in _locales`);
    }
  });
}

console.log(`${asked.size} keys asked for · ${langs.join(", ")}`);
if (problems.length) {
  for (const p of problems) console.log(`  ${p}`);
  console.log(`\n${problems.length} problem${problems.length === 1 ? "" : "s"}`);
  process.exit(1);
}
console.log("every key asked for is in every language, and the placeholders line up");
