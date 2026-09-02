// Copies extension/ into a scratch directory and points it at the fake Asana.
// The real extension source is never modified; tests always run on a copy.

import { cp, readFile, writeFile, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const START = "// --- bmq:config ---";
const END = "// --- bmq:config:end ---";

/** Build a test copy of extension/ with CONFIG replaced by `config`. */
export async function buildExtension(config) {
  const dir = await mkdtemp(join(tmpdir(), "bmq-build-"));
  await cp(join(ROOT, "extension"), dir, { recursive: true });

  const file = join(dir, "background.js");
  const src = await readFile(file, "utf8");
  const start = src.indexOf(START);
  const end = src.indexOf(END);
  if (start === -1 || end === -1) throw new Error("background.js is missing the bmq:config markers");

  const block = `${START} (rewritten by test/build.mjs)\nconst CONFIG = ${JSON.stringify(config, null, 2)};\n`;
  await writeFile(file, src.slice(0, start) + block + src.slice(end), "utf8");
  return { dir, cleanup: () => rm(dir, { recursive: true, force: true }) };
}
