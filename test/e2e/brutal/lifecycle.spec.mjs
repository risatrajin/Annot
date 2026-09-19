// The extension itself fighting back: reloaded out from under an open page,
// and asked to print three hundred notes to paper.

import { test as base, expect, host, settled } from "./harness.mjs";

// Pulling the extension out from under an open page makes that page say so
// once, which is right — so the folder's watcher is told to expect it. The two
// tests that do it count the lines themselves, because saying it once and
// saying it on every mouse move are very different things.
const test = base;
const reloading = base.extend({
  allowSaid: async ({}, use) => {
    await use([/Extension context invalidated/, /receiving end does not exist/]);
  },
});

reloading.describe("reloaded out from under an open page", () => {
  /**
   * Everything the page said, with its stack, minus the test build's own shims.
   * `voice-scenario.js` is injected by the suite and messages the extension on a
   * timer, so it throws fifty times over a reload — which is the suite's
   * business, and says nothing about the overlay.
   */
  function everything(page) {
    const said = [];
    const keep = (line) => {
      if (!/voice-scenario\.js|voice-shim\.js|fault-shim\.js/.test(line)) said.push(line);
    };
    page.on("console", (m) => {
      if (m.type() !== "error" && m.type() !== "warning") return;
      keep(`${m.text()} [${m.location()?.url || ""}]`);
    });
    page.on("pageerror", (e) =>
      keep(
        String(e.stack || e.message)
          .split("\n")
          .slice(0, 2)
          .join(" | "),
      ),
    );
    return said;
  }

  reloading(
    "reloading the extension under an open composer does not leave a page shouting",
    async ({ open, worker, context, fake }) => {
      const page = await open("../index.html");
      await page.locator('[data-testid="hero-heading"]').click();
      await host(page).locator(".card #t").fill("Half written when the ground moved");
      await expect(host(page).locator(".card")).toBeVisible();

      // From here the old content script is talking to an extension that is gone.
      // Its own console is watched by hand, because "Extension context
      // invalidated" is exactly what this test is about.
      const said = everything(page);
      await worker.evaluate(() => chrome.runtime.reload());
      await page.waitForTimeout(1500);

      // Whatever it says, it says once and stops: a content script that throws on
      // every mousemove fills a reviewer's console in a minute.
      await page.mouse.move(200, 200);
      await page.mouse.move(400, 300);
      await page.mouse.move(600, 400);
      await page
        .locator("#hero-copy")
        .click({ force: true })
        .catch(() => {});
      await page.waitForTimeout(1200);
      // Once is right, and once is all there should be: the overlay stands itself
      // down the first time it finds the extension gone, rather than throwing from
      // every repaint for as long as the tab stays open.
      const invalidated = said.filter((line) =>
        /Extension context invalidated|receiving end does not exist/i.test(line),
      );
      expect(invalidated.length, `said it ${invalidated.length} times:\n${said.slice(0, 5).join("\n")}`).toBeLessThan(
        3,
      );
      // And it took itself off the page rather than leaving a dead bar on it.
      await expect(host(page).locator(".bar")).toHaveCount(0);

      // The page is left as it was found: the hover, the markers and the bar are
      // all gone, and nothing of Annot's is still on it.
      await expect(page.locator("#annot-host")).toHaveCount(0);
      await page.mouse.move(300, 250);
      await expect(page.locator("#annot-host")).toHaveCount(0);
      // The composer that was open is not saved, and was never claimed to be.
      expect(said.some((line) => /saved|added/i.test(line))).toBe(false);

      // What cannot be asserted here is the other half — that the next load brings
      // a working overlay back. `chrome.runtime.reload()` in a profile whose
      // extension was loaded unpacked for a test does not bring it back at all:
      // the extension's own pages stop resolving and no service worker returns.
      // A fresh install on a fresh profile is walked in release.spec.mjs instead.
    },
  );

  reloading(
    "reloading the extension halfway through a send leaves the list honest",
    async ({ open, worker, fake, context }) => {
      const page = await open("../index.html");
      const TARGETS = ['[data-testid="hero-heading"]', "#hero-copy", "#pricing-copy", "#deep-copy"];
      for (const [i, t] of TARGETS.entries()) {
        await page.locator(t).scrollIntoViewIfNeeded();
        await page.locator(t).click({ position: { x: 6, y: 6 } });
        await host(page)
          .locator(".card #t")
          .fill(`Note ${i + 1}`);
        await host(page).locator('.card [data-act="add"]').click();
        await expect(host(page).locator(".card")).toHaveCount(0);
        if (i === 0) await host(page).locator('.panel [data-act="marks"]').click();
      }
      await settled(worker, TARGETS.length);

      // Slow enough that the reload lands in the middle of the batch.
      await fetch(`${fake.url}/__test/fail`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ method: "POST", path: "/subtasks", status: 500, times: 1, delayMs: 2500 }),
      });
      everything(page);
      await host(page).locator('.panel [data-act="send"]').click();
      await host(page).locator(".panel .foot .discard [data-act='drop']").click();
      await page.waitForTimeout(900);
      await worker.evaluate(() => chrome.runtime.reload());
      await page.waitForTimeout(2500);

      // A note is marked sent only where its subtask actually exists. Whatever the
      // reload interrupted is still pending, never half-sent.
      // Storage cannot be read from here — the extension is gone with the reload,
      // and this profile does not bring it back — so what the send did is read off
      // the far end, which is the copy that would be wrong if anything had gone
      // twice. A batch cut in half leaves fewer subtasks than notes, and never a
      // duplicate: nothing is created again on a retry that never came.
      const there = [...fake.state.tasks.values()].filter((t) => t.parent);
      expect(there.length).toBeLessThanOrEqual(TARGETS.length);
      expect(new Set(there.map((t) => String(t.gid))).size).toBe(there.length);
      expect(new Set(there.map((t) => t.name)).size).toBe(there.length);
    },
  );
});

for (const [count, size] of [
  [1, "A4"],
  [50, "A4"],
  [300, "Letter"],
]) {
  test(`the report prints ${count} note${count === 1 ? "" : "s"} to ${size}`, async ({ open, worker, context }) => {
    const page = await open("../index.html", { sync: { prefs: { reports: { pageSize: size } } } });
    const url = page.url();
    // A real picture, so a cut-off one would show as a cut-off one.
    const shot = await page.evaluate(() => {
      const c = document.createElement("canvas");
      c.width = 600;
      c.height = 320;
      const g = c.getContext("2d");
      g.fillStyle = "#9fe870";
      g.fillRect(0, 0, 600, 320);
      g.fillStyle = "#0e0f0c";
      g.fillRect(0, 300, 600, 20);
      return c.toDataURL("image/jpeg", 0.8);
    });
    await worker.evaluate(
      async ({ origin, url, shot, count }) => {
        const notes = Array.from({ length: count }, (_, i) => ({
          id: `n-${i}`,
          title: `Note ${i + 1}: something that should change on this screen`,
          desc: "Two lines of description, so a note is tall enough to be worth breaking a page over.\nAnd a second line under it.",
          labels: [["Bug", "Design", "Copy"][i % 3]],
          priority: [null, "must", "should", "nice"][i % 4],
          element: "Heading",
          selector: '[data-testid="hero-heading"]',
          tag: "H1",
          anchorText: "",
          rel_x: 0.5,
          rel_y: 0.5,
          abs_x: 40,
          abs_y: 40,
          abs_w: 200,
          abs_h: 40,
          screenshot: shot,
          meta: { browser: "Chrome", viewport: "1280x720" },
          page_url: url,
          page_title: "Acme",
          author_name: "Rajin",
          created: Date.now() - i * 6e4,
          sent: null,
        }));
        await chrome.storage.local.set({ [`notes:${origin}`]: notes });
      },
      { origin: new URL(url).origin, url, shot, count },
    );
    await page.reload();
    await host(page).locator(".bar").waitFor();
    await host(page).locator('.bar [data-act="feedback"]').click();

    const tab = context.waitForEvent("page");
    await host(page).locator('.panel [data-act="report"]').click();
    const report = await tab;
    await report.waitForLoadState();
    await expect(report.locator("li.entry")).toHaveCount(count);

    // Every picture decoded, and none of them squashed to nothing: a report
    // with a broken image in it is a report nobody trusts.
    const pictures = await report.evaluate(async () => {
      const imgs = [...document.images];
      await Promise.all(imgs.map((i) => (i.complete ? null : i.decode().catch(() => null))));
      return imgs.map((i) => ({ w: i.naturalWidth, h: i.naturalHeight, shown: i.getBoundingClientRect().width }));
    });
    expect(pictures).toHaveLength(count);
    for (const p of pictures) {
      expect(p.w).toBeGreaterThan(0);
      expect(p.shown).toBeGreaterThan(0);
    }

    // An annotation goes on one page, and its heading is not left behind on
    // the page before. Letting it run on was meant to save the half sheet a
    // tall one leaves — what it actually did was put the words at the top of
    // one page and the picture they are about alone on the next, with the
    // rest of the first page empty anyway. The rule is what is asserted,
    // since a PDF cannot be read back.
    // Read under print media: the page-break rules live in `@media print`,
    // because only the page is paper.
    await report.emulateMedia({ media: "print" });
    const breaks = await report.evaluate(() => ({
      note: getComputedStyle(document.querySelector("li.entry")).breakInside,
      head: getComputedStyle(document.querySelector(".entry h3")).breakAfter,
    }));
    expect(breaks.note).toBe("avoid");
    expect(breaks.head).toBe("avoid");

    const pdf = await report.pdf({ format: size, printBackground: true });
    // A PDF that rendered: the header, and more pages the more notes there are.
    expect(pdf.subarray(0, 5).toString("latin1")).toBe("%PDF-");
    const pages = (pdf.toString("latin1").match(/\/Type\s*\/Page[^s]/g) || []).length;
    expect(pages).toBeGreaterThanOrEqual(count > 1 ? 2 : 1);
    await report.close();
  });
}
