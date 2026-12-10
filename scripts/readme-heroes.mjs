#!/usr/bin/env node
// Rebuild preview/readme/*.jpg — real screens on a soft blurred card,
// for the GitHub README. Needs system Python with Pillow.
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
execFileSync("python3", [join(root, "scripts/readme-heroes.py")], { stdio: "inherit", cwd: root });
