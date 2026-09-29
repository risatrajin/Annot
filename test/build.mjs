// Copies extension/ into a scratch directory, points it at the fake server, and
// optionally drops extra destination adapters in. The real extension source is
// never modified; tests always run on a copy.

import { cp, readFile, writeFile, appendFile, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import { basename, dirname, join } from "node:path";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const START = "// --- annot:config ---";
const END = "// --- annot:config:end ---";

const isObject = (v) => v && typeof v === "object" && !Array.isArray(v);

/** Serialises a deep merge of the shipped CONFIG with the test's overrides. */
function mergeSource(overrides) {
  const walk = (value, indent) => {
    if (!isObject(value)) return JSON.stringify(value);
    const pad = "  ".repeat(indent + 1);
    const body = Object.entries(value).map(([k, v]) => `${pad}${JSON.stringify(k)}: ${walk(v, indent + 1)}`);
    return `{\n${body.join(",\n")}\n${"  ".repeat(indent)}}`;
  };
  return walk(overrides, 0);
}

/**
 * Build a test copy of extension/.
 *   config   layered over the shipped CONFIG, deeply, so values a test does not
 *            care about (retry budget, pacing) stay the shipping ones.
 *   adapters extra destination adapters: { id, source, name }. They are copied
 *            into destinations/ and registered, which is how the adapter
 *            contract gets tested without shipping a second adapter.
 *   shims    paths to test-only content scripts, injected ahead of content.js.
 *            Each only takes over when the page asks for it by query string,
 *            so a build carrying them still behaves like a plain one.
 *   offscreen paths to test-only scripts for the offscreen document, loaded
 *            ahead of offscreen.js. The microphone lives there, so its
 *            stand-in has to go there too — a content script never reaches it.
 */
export async function buildExtension(config, { adapters = [], shims = [], offscreen = [] } = {}) {
  const dir = await mkdtemp(join(tmpdir(), "annot-build-"));
  await cp(join(ROOT, "extension"), dir, { recursive: true });

  const file = join(dir, "background.js");
  const src = await readFile(file, "utf8");
  const start = src.indexOf(START);
  const end = src.indexOf(END);
  if (start === -1 || end === -1) throw new Error("background.js is missing the annot:config markers");

  const original = src.slice(start, end);
  const override = `deepMerge(CONFIG, ${mergeSource(config)}); // test/build.mjs
function deepMerge(target, patch) {
  for (const [k, v] of Object.entries(patch)) {
    if (v && typeof v === "object" && !Array.isArray(v)) deepMerge((target[k] ??= {}), v);
    else target[k] = v;
  }
  return target;
}
`;
  await writeFile(file, src.slice(0, start) + original + override + src.slice(end), "utf8");

  // `identity` is asked for exactly when there is an OAuth app to sign in to.
  // The shipped build has no client id and no Connection tab, so it does not
  // ask — a permission nothing can exercise is one of the store's own reasons
  // for sending an item back, and `release.spec.mjs` holds that. A test build
  // that fills a client id in is the other side of the same rule, so it puts
  // the permission back rather than calling `launchWebAuthFlow` without it.
  if (Object.values(config?.destinations ?? {}).some((d) => d?.oauthClientId)) {
    const manifestPath = join(dir, "manifest.json");
    const manifest = JSON.parse(await readFile(manifestPath, "utf8"));
    if (!manifest.permissions.includes("identity")) manifest.permissions.unshift("identity");
    await writeFile(manifestPath, JSON.stringify(manifest, null, 2), "utf8");
  }

  if (shims.length) {
    const names = [];
    for (const shim of shims) {
      const name = basename(shim);
      names.push(name);
      await cp(shim, join(dir, name));
    }
    const manifestPath = join(dir, "manifest.json");
    const manifest = JSON.parse(await readFile(manifestPath, "utf8"));
    for (const entry of manifest.content_scripts) entry.js.unshift(...names);
    await writeFile(manifestPath, JSON.stringify(manifest, null, 2), "utf8");
    // The toolbar path injects by hand, so it needs the same list.
    await writeFile(
      file,
      (await readFile(file, "utf8")).replace(
        'files: ["loops.js"',
        `files: [${names.map((n) => JSON.stringify(n)).join(", ")}, "loops.js"`,
      ),
      "utf8",
    );
  }

  if (offscreen.length) {
    const page = join(dir, "offscreen.html");
    let html = await readFile(page, "utf8");
    for (const shim of offscreen) {
      const name = basename(shim);
      await cp(shim, join(dir, name));
      html = html.replace(
        '<script src="offscreen.js">',
        `<script src="${name}"></script>\n<script src="offscreen.js">`,
      );
    }
    await writeFile(page, html, "utf8");
  }

  for (const adapter of adapters) {
    await cp(adapter.source, join(dir, "destinations", `${adapter.id}.js`));
    await appendFile(
      join(dir, "destinations", "index.js"),
      `\n// added by test/build.mjs\nimport { ${adapter.id} } from "./${adapter.id}.js";\nADAPTERS[${adapter.id}.id] = ${adapter.id};\nCATALOG.push({ id: ${adapter.id}.id, name: ${adapter.id}.name, ready: true });\n`,
      "utf8",
    );
  }

  return { dir, cleanup: () => rm(dir, { recursive: true, force: true }) };
}
