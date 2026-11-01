// Photographs the screens a reviewer actually sees in this build, into
// preview/screens/. Run from the repo root: node scripts/shoot-screens.mjs
// The shipped extension is loaded as-is. The demo page is the suite's
// prototype, served locally, and nothing is connected — 0.2.0 is reports first.

import { chromium } from "@playwright/test";
import { mkdtemp, mkdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createFakeAsana } from "../test/fake-asana.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const OUT = join(ROOT, "preview", "screens");
const EXT = join(ROOT, "extension");

const fake = createFakeAsana();
const info = await fake.listen(0);
const profile = await mkdtemp(join(tmpdir(), "annot-screens-"));
const context = await chromium.launchPersistentContext(profile, {
  ...(process.env.ANNOT_CHROMIUM ? { executablePath: process.env.ANNOT_CHROMIUM } : { channel: "chromium" }),
  headless: true,
  viewport: { width: 1280, height: 800 },
  deviceScaleFactor: 2,
  args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`],
});

const shot = async (page, name) => {
  await page.waitForTimeout(350);
  await page.screenshot({ path: join(OUT, name), type: "jpeg", quality: 86 });
  console.log("wrote", name);
};

try {
  await mkdir(OUT, { recursive: true });
  let [sw] = context.serviceWorkers();
  if (!sw) sw = await context.waitForEvent("serviceworker");
  await sw.evaluate(async (origin) => {
    await chrome.storage.sync.set({ me: { name: "Alex Rivera" } });
    await chrome.storage.local.set({
      activeOrigins: [origin],
      annotDebug: true,
      hints: { tour: 1, reviewOn: 1, firstNote: 1, dictation: 1 },
    });
  }, info.url);

  const page = context.pages()[0] ?? (await context.newPage());
  await page.goto(info.demoUrl);
  const host = page.locator("#annot-host");
  await host.locator(".bar").waitFor();

  // The list opens with review. The hover and the composer are about the page.
  if (await host.locator(".panel").count()) await host.locator('.panel [data-act="close"]').click();
  await host.locator(".panel").waitFor({ state: "hidden" });

  await page.locator('[data-testid="hero-heading"]').hover();
  await host.locator(".hover .tag").waitFor();
  await shot(page, "01-hover.jpg");

  await page.locator('[data-testid="hero-heading"]').click();
  const card = host.locator(".card");
  await card.waitFor();
  await card.locator("#t").fill("Headline is too long\nCut it to six words.");
  await card.locator('[data-act="labels"]').click();
  await card.locator('.note-menu [data-l="Copy"]').click();
  // The menu stays open so more than one label can be ticked. Pressing the
  // same button again closes it, and the screen is the card with Copy picked.
  await card.locator('[data-act="labels"]').click();
  await host.locator(".note-menu").waitFor({ state: "hidden" });
  await shot(page, "02-composer.jpg");
  await card.locator('[data-act="add"]').click();
  await card.waitFor({ state: "hidden" });

  await page.locator("#pricing-copy").click();
  await card.waitFor();
  await card.locator("#t").fill("Middle tier is wrong");
  await card.locator('[data-act="labels"]').click();
  await card.locator('.note-menu [data-l="Bug"]').click();
  await card.locator('[data-act="add"]').click();
  await card.waitFor({ state: "hidden" });

  if (!(await host.locator(".panel").count())) await host.locator('.bar [data-act="feedback"]').click();
  await host.locator(".panel .note-row").nth(1).waitFor();
  await shot(page, "03-panel.jpg");

  await host.locator(".marker").first().click();
  await host.locator(".card.detail").waitFor();
  await shot(page, "04-note.jpg");
  await host.locator('.card.detail [data-act="close"]').click();
  await host.locator(".card.detail").waitFor({ state: "hidden" });

  await host.locator('.bar [data-act="mobile"]').click();
  await host.locator(".wall").waitFor();
  await page
    .waitForFunction(() => {
      const frame = document.querySelector("#annot-host")?.shadowRoot?.querySelector(".wall iframe");
      return frame?.contentDocument?.querySelector("h1");
    })
    .catch(() => {
      // A frame that has not painted yet still photographs the wall.
    });
  await shot(page, "05-devices.jpg");
  await host.locator('[data-act="wall-close"]').click();
  await host.locator(".wall").waitFor({ state: "hidden" });

  if (!(await host.locator(".panel").count())) await host.locator('.bar [data-act="feedback"]').click();
  await host.locator('[data-act="preview"]').click();
  await host.locator(".sheet").waitFor();
  await host
    .locator(".sheet img")
    .first()
    .waitFor()
    .catch(() => {
      // The sheet is the screen either way; a picture still arriving fills in later.
    });
  await shot(page, "06-review.jpg");
  await host.locator('[data-act="preview-close"]').click();
  await host.locator(".sheet").waitFor({ state: "hidden" });

  const [report] = await Promise.all([context.waitForEvent("page"), host.locator('[data-act="report"]').click()]);
  await report.waitForLoadState();
  await report.locator("li.entry").nth(1).waitFor();
  await report
    .locator("li.entry img")
    .first()
    .waitFor()
    .catch(() => {
      // The cover is already the report; a picture that is late does not drop the shot.
    });
  await report.waitForTimeout(350);
  await report.screenshot({ path: join(OUT, "07-report.jpg"), type: "jpeg", quality: 86, fullPage: true });
  console.log("wrote", "07-report.jpg");

  await host.locator('.bar [data-act="settings"]').click();
  await host.locator(".modal h2").waitFor();
  await shot(page, "08-settings.jpg");
} finally {
  await context.close();
  await rm(profile, { recursive: true, force: true });
  await fake.close();
}
