// Probe a live site in Brave so the README shots can be framed on it.
import { chromium } from "@playwright/test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

const BRAVE = "/Applications/Brave Browser.app/Contents/MacOS/Brave Browser";
const url = process.argv[2] || "https://linear.app";
const profile = await mkdtemp(join(tmpdir(), "annot-brave-"));
const context = await chromium.launchPersistentContext(profile, {
  executablePath: BRAVE,
  headless: true,
  viewport: { width: 1280, height: 800 },
  deviceScaleFactor: 1,
  args: ["--no-first-run", "--disable-notifications", "--disable-features=BraveWelcome"],
});
try {
  const page = context.pages()[0] ?? (await context.newPage());
  await page.goto(url, { waitUntil: "domcontentloaded", timeout: 30000 });
  await page.waitForTimeout(2500);
  console.log("url", page.url());
  console.log("title", await page.title());
  const heads = await page.locator("h1, h2").evaluateAll((ns) =>
    ns.slice(0, 12).map((n) => ({
      tag: n.tagName,
      text: (n.textContent || "").trim().slice(0, 80),
      w: Math.round(n.getBoundingClientRect().width),
      y: Math.round(n.getBoundingClientRect().top),
    })),
  );
  console.log(JSON.stringify(heads, null, 2));
  await page.screenshot({ path: "/tmp/site-probe.jpg", type: "jpeg", quality: 70 });
} finally {
  await context.close();
  await rm(profile, { recursive: true, force: true });
}
