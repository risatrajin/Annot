// npm run package → annot-<version>.zip, with manifest.json at the zip root.
//
// What goes in is extension/ and nothing else: the tests, the docs, the build
// scripts and the private key all live outside it, so the rule is "copy that
// directory" rather than a list of exclusions that drifts. Inside it, only the
// files a browser never asks for are dropped.

import { readFile, readdir, mkdtemp, rm, cp, stat } from "node:fs/promises";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import { join, dirname, relative } from "node:path";

const run = promisify(execFile);
const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const SRC = join(ROOT, "extension");

// Never shipped: editor and OS leavings, source maps, and anything a build
// step or a key might have left in the directory.
const DROP = [
  /^\.DS_Store$/,
  /^Thumbs\.db$/,
  /\.map$/,
  /\.pem$/,
  /^\.git/,
  /^node_modules$/,
  /~$/,
  /\.orig$/,
  /\.rej$/,
];
const drop = (name) => DROP.some((re) => re.test(name));

async function prune(dir) {
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (drop(entry.name)) {
      await rm(full, { recursive: true, force: true });
      continue;
    }
    if (entry.isDirectory()) await prune(full);
  }
}

/** Every file in the staged copy, so the zip's contents can be reported. */
async function walk(dir, base = dir, out = []) {
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) await walk(full, base, out);
    else out.push(relative(base, full));
  }
  return out;
}

/** The newest tag, or null in a repository that has never been tagged. */
async function lastTag() {
  try {
    const { stdout } = await run("git", ["describe", "--tags", "--abbrev=0"], { cwd: ROOT });
    return stdout.trim() || null;
  } catch {
    return null; // no tags yet, which is the case for a first release
  }
}

const die = (message) => {
  console.error(`package: ${message}`);
  process.exit(1);
};

const manifest = JSON.parse(await readFile(join(SRC, "manifest.json"), "utf8"));
const pkg = JSON.parse(await readFile(join(ROOT, "package.json"), "utf8"));
const { version } = manifest;

if (!/^\d+\.\d+\.\d+$/.test(version || "")) die(`manifest version "${version}" is not x.y.z`);
if (pkg.version !== version) die(`package.json is ${pkg.version} and manifest.json is ${version}; make them agree`);

// A zip built at a version that is already tagged would overwrite a release
// that exists. Bump the version, or tag the one you meant to ship.
const tag = await lastTag();
if (tag && tag.replace(/^v/, "") === version) {
  die(`version ${version} is already released as ${tag} — bump manifest.json and package.json first`);
}

// Nothing that only exists for the tests may ship.
const background = await readFile(join(SRC, "background.js"), "utf8");
// What a test build appends inside the config markers, and what the marker
// comment mentions by name — so the check is for the code, not for the word.
if (/deepMerge\(CONFIG/.test(background)) die("background.js carries a test config override");
if (/oauthClientId:\s*"[^"]*(localhost|127\.0\.0\.1)/.test(background)) die("background.js points at a local server");
/**
 * The same text with its comments taken out, so these checks read the code
 * rather than the prose about it. A comment saying why Annot does *not* use
 * the debugger API is not a debugger statement, and it failed the build.
 *
 * Walked rather than regexed: a string can hold `//` — every https URL in
 * here does — and a comment can hold a quote. Stripping with a pattern either
 * cuts a URL in half, which hides whatever followed it on that line, or trips
 * over an apostrophe. Both make a release gate quietly stop looking.
 */
function codeOnly(text) {
  let out = "";
  let i = 0;
  while (i < text.length) {
    const c = text[i];
    const next = text[i + 1];
    if (c === "/" && next === "/") {
      while (i < text.length && text[i] !== "\n") i++;
      continue;
    }
    if (c === "/" && next === "*") {
      i += 2;
      while (i < text.length && !(text[i] === "*" && text[i + 1] === "/")) i++;
      i += 2;
      continue;
    }
    if (c === '"' || c === "'" || c === "`") {
      const quote = c;
      out += c;
      i++;
      while (i < text.length && text[i] !== quote) {
        if (text[i] === "\\") {
          out += text[i] + (text[i + 1] ?? "");
          i += 2;
          continue;
        }
        out += text[i];
        i++;
      }
      out += quote;
      i++;
      continue;
    }
    out += c;
    i++;
  }
  return out;
}

for (const file of await walk(SRC)) {
  if (/^_locales\//.test(file)) continue;
  const raw = /\.(js|html|json|css)$/.test(file) ? await readFile(join(SRC, file), "utf8") : "";
  // HTML and JSON have no `//` comments to speak of, and JSON has none at all;
  // running them through the walker would treat an apostrophe in prose as a
  // string. Only the scripts are stripped.
  const text = /\.js$/.test(file) ? codeOnly(raw) : raw;
  if (/(^|[;{}])\s*debugger\b/m.test(text)) die(`${file} has a debugger statement`);
  if (/\bconsole\.(log|debug|trace)\(/.test(text)) die(`${file} logs to the console`);
  if (/localhost|127\.0\.0\.1/.test(text)) die(`${file} names a local server`);
}

const stage = await mkdtemp(join(tmpdir(), "annot-package-"));
await cp(SRC, stage, { recursive: true });
await prune(stage);

const out = join(ROOT, `annot-${version}.zip`);
await rm(out, { force: true });
// -X drops the extra file attributes, so the same input gives the same zip.
await run("zip", ["-q", "-r", "-X", out, "."], { cwd: stage });
const files = (await walk(stage)).sort();
await rm(stage, { recursive: true, force: true });

if (!files.includes("manifest.json")) die("manifest.json is not at the root of the zip");
const { size } = await stat(out);
console.log(`annot-${version}.zip — ${files.length} files, ${(size / 1024).toFixed(0)} KB`);
console.log(files.map((f) => `  ${f}`).join("\n"));
