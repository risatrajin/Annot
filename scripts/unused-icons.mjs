// Every icon file in the extension that nothing in it ever names:
// `node scripts/unused-icons.mjs`, and it should print none.
//
// The suite already checks the other direction — `ui.spec.mjs` asks the
// running overlay for every mask on screen and fetches each one, because a
// mask whose file is missing is not an error anywhere and comes out blank.
// This is the reverse, which nothing catches: a file nobody asks for is not
// an error either. It is simply downloaded by everyone who installs Annot,
// forever. Two pointers drawn before the real ones arrived sat in the zip
// that way.
import { readFile, readdir } from "node:fs/promises";
import { join, extname, basename } from "node:path";

const SRC = "extension";

async function walk(dir, base = "") {
  const out = [];
  for (const e of await readdir(join(SRC, dir), { withFileTypes: true })) {
    const rel = base ? `${base}/${e.name}` : e.name;
    if (e.isDirectory()) out.push(...(await walk(join(dir, e.name), rel)));
    else out.push(rel);
  }
  return out;
}

// Everything the extension could name a file from. The manifest counts:
// `web_accessible_resources` is how a glob of them is published.
const code = [];
for (const f of await walk("")) {
  if (/\.(js|html|json)$/.test(f)) code.push(await readFile(join(SRC, f), "utf8"));
}
const haystack = code.join("\n");

const icons = (await walk("icons")).filter((f) => /\.(svg|png)$/.test(f));
const dead = icons.filter((f) => {
  const stem = basename(f, extname(f));
  // By its own name in quotes (`iconUrl("flame")`), by its path, or by a glob
  // in the manifest that covers its folder and is reached some other way.
  return !(haystack.includes(`"${stem}"`) || haystack.includes(f) || haystack.includes(`${stem}.svg`));
});

console.log(`${icons.length} icon files · ${dead.length} nobody asks for`);
for (const f of dead) console.log(`  icons/${f}`);
if (dead.length) process.exit(1);
