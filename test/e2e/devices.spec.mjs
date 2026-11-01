// The device wall: every screen at once, each in a frame of its own real size.
// A narrowed column can only change the width; a frame is a viewport, so the
// height applies and the page's own breakpoints answer it.

import { test, expect, storedNotes } from "../fixtures.mjs";

const host = (p) => p.locator("#annot-host");

async function openWall(page) {
  // Mobile is the wall: one press, every screen.
  await host(page).locator('.bar [data-act="mobile"]').click();
  await expect(host(page).locator(".wall")).toBeVisible();
  return host(page).locator(".wall");
}

test("every device gets a frame at its own size", async ({ demo, seed, fake }) => {
  await seed();
  const page = await demo();
  const wall = await openWall(page);

  await expect(wall.locator(".dev")).toHaveCount(14);
  await expect(wall.locator(".dev figcaption").first()).toContainText("Galaxy S24");
  await expect(wall.locator(".dev figcaption").first()).toContainText("360 × 780");

  // The frames are the page itself, live.
  const srcs = await wall.locator("iframe").evaluateAll((f) => f.map((n) => n.getAttribute("src")));
  expect(new Set(srcs).size).toBe(1);
  expect(srcs[0]).toBe(page.url());

  // And they are real viewports: the page inside one is 393 wide, whatever the
  // window is, which is the thing a narrowed column cannot do.
  await expect.poll(() => page.frames().length, { timeout: 15_000 }).toBeGreaterThan(3);
  const widths = [];
  for (const f of page.frames()) {
    if (f === page.mainFrame()) continue;
    widths.push(await f.evaluate(() => innerWidth).catch(() => null));
  }
  // Each frame is the width of the device it stands for, whatever the window is.
  const sizes = [344, 360, 375, 384, 393, 402, 412, 440, 448, 673, 744, 820, 1024];
  expect(widths.filter((w) => sizes.includes(w)).length).toBeGreaterThan(2);
});

test("the wall scales to fit, and the room a frame takes scales with it", async ({ demo, seed }) => {
  await seed();
  const page = await demo();
  const wall = await openWall(page);

  const first = wall.locator(".dev").first();
  const fit = await first.boundingBox();
  // Fit is what makes the tallest device visible in the window.
  expect(fit.width).toBeLessThan(360);

  await wall.locator("#wallZoom").selectOption("1");
  const full = await first.boundingBox();
  expect(Math.round(full.width)).toBe(360);

  await wall.locator("#wallZoom").selectOption("0.5");
  const half = await first.boundingBox();
  expect(Math.round(half.width)).toBe(180);
});

test("the wall closes, and the page is as it was", async ({ demo, seed }) => {
  await seed();
  const page = await demo();
  await openWall(page);

  await page.keyboard.press("Escape");
  await expect(host(page).locator(".wall")).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.className)).toBe("");

  const wall = await openWall(page);
  await wall.locator('[data-act="wall-close"]').click();
  await expect(host(page).locator(".wall")).toHaveCount(0);
  // The bar is still there to carry on with.
  await expect(host(page).locator(".bar")).toBeVisible();
});

test("a page that refuses to be framed says so in every cell", async ({ context, fake, seed }) => {
  await seed();
  const page = context.pages()[0] ?? (await context.newPage());
  // Served with X-Frame-Options: DENY, the way plenty of real sites are.
  await page.goto(`${fake.demoUrl}?noframe=1`);
  await page.locator("#annot-host .bar").waitFor();

  const wall = await openWall(page);
  const blocked = wall.locator(".blocked:visible");
  await expect(blocked.first()).toContainText("will not load inside a frame", { timeout: 15_000 });
  await expect(blocked.first()).toContainText("Use the phone widths on the bar instead");
});

test("the bar stays in front of the wall, and the panel still opens", async ({ demo, seed }) => {
  await seed();
  const page = await demo();
  await openWall(page);

  // The wall is a view, not a takeover: Annot's own furniture stays on top.
  await expect(host(page).locator(".bar")).toBeVisible();
  const onBar = await page.evaluate(() => {
    const r = document.getElementById("annot-host").shadowRoot;
    const c = r.querySelector('.bar [data-act="feedback"]').getBoundingClientRect();
    const top = r.elementFromPoint(c.x + c.width / 2, c.y + c.height / 2);
    return top?.closest('[data-act="feedback"]') ? "the label" : "covered by " + (top?.className || top?.tagName);
  });
  expect(onBar).toBe("the label");

  await host(page).locator('.bar [data-act="feedback"]').click();
  await expect(host(page).locator(".panel")).toBeVisible();
});

test("a note can be written inside a device frame", async ({ demo, seed, worker }) => {
  await seed();
  const page = await demo();
  await openWall(page);
  await page.waitForTimeout(800);

  // The demo page has an embed of its own, so a device frame is one whose
  // parent is the page itself.
  const frame = page.frames().find((f) => f.parentFrame() === page.mainFrame() && !f.url().includes("embedded"));
  // Dispatched rather than pointed: Playwright hit-tests a frame that lives
  // inside a shadow root as if the host covered it. A real pointer does reach
  // it, which is what the listeners below are for.
  const at = (type) =>
    frame.evaluate((t) => {
      const n = document.querySelector('[data-testid="hero-heading"]');
      const r = n.getBoundingClientRect();
      n.dispatchEvent(new MouseEvent(t, { bubbles: true, composed: true, clientX: r.left + 5, clientY: r.top + 5 }));
    }, type);

  await at("mousemove");
  // The highlight follows into the frame, and says which device it is over.
  await expect(host(page).locator(".hover .tag")).toContainText("Galaxy S24");
  await expect(host(page).locator(".hover")).toHaveClass(/fixed/);

  await at("click");
  const card = host(page).locator(".card");
  await expect(card).toBeVisible();
  await expect(card.locator(".note-grip")).toHaveAttribute("title", /Heading/);
  await card.locator("#t").fill("Cramped on the fold");
  await card.locator('[data-act="add"]').click();
  await expect(host(page).locator(".panel .note-row")).toHaveCount(1);

  // The note remembers the screen it was written on.
  const saved = await storedNotes(worker);
  expect(saved[0].device).toBe("Galaxy S24 360×780");
  expect(saved[0].meta.viewport).toBe("360x780 Galaxy S24 (device frame)");
  expect(saved[0].screenshot.startsWith("data:image/jpeg")).toBe(true);
  // The row says which screen with the device's own icon rather than its
  // name — a row is read by the dozen and "Galaxy S24 360×780" is a line of
  // its own — and the name is what hovering it says.
  await expect(host(page).locator(".panel .note-row .m .on")).toHaveAttribute("title", "Galaxy S24 360×780");
});

test("the devices are chosen from the wall's own dropdown", async ({ demo, seed, worker }) => {
  await seed();
  const page = await demo();
  const wall = await openWall(page);

  await expect(wall.locator('[data-act="picks"]')).toContainText("All 14 devices");
  await wall.locator('[data-act="picks"]').click();
  const picks = host(page).locator(".picks");
  await expect(picks.locator(".size")).toHaveCount(14);

  // The list scrolls inside the dropdown rather than running off the screen.
  const fits = await picks.evaluate((n) => {
    const list = n.querySelector(".picks-list");
    return {
      scrolls: list.scrollHeight > list.clientHeight + 1,
      inWindow: n.getBoundingClientRect().bottom <= innerHeight + 1,
    };
  });
  expect(fits).toEqual({ scrolls: true, inWindow: true });

  // Turning one off takes its frame off the wall, and is remembered. The row
  // is scrolled to first: Playwright does not scroll a list inside a shadow
  // root on its own.
  await picks.locator('.size[data-id="ipadmini"]').evaluate((n) => n.scrollIntoView({ block: "center" }));
  await picks.locator('.size[data-id="ipadmini"]').click();
  await expect(picks.locator('.size[data-id="ipadmini"]')).toHaveAttribute("aria-checked", "false");
  // A row is a checkbox, and its name stays readable whether it is on or off.
  const ink = await picks.locator('.size[data-id="ipadmini"] .nm').evaluate((n) => getComputedStyle(n).color);
  const lit = await picks.locator('.size[data-id="s24"] .nm').evaluate((n) => getComputedStyle(n).color);
  expect(lit).toBe("rgb(255, 255, 255)");
  expect(ink).not.toBe(lit);
  await expect(picks.locator('.size[data-id="s24"] .box')).toBeVisible();
  await expect(wall.locator('[data-act="picks"]')).toContainText("13 of 14 devices");
  await expect(wall.locator('.dev[data-id="ipadmini"]')).toBeHidden();
  await expect(wall.locator(".dev:visible")).toHaveCount(13);

  const saved = (await worker.evaluate(() => chrome.storage.sync.get("prefs"))).prefs;
  expect(saved.viewport.devices).not.toContain("ipadmini");

  await picks.locator('[data-act="pick-all"]').click();
  await expect(wall.locator(".dev:visible")).toHaveCount(14);
});

test("desktop closes the wall, and mobile opens it again", async ({ demo, seed }) => {
  await seed();
  const page = await demo();
  await openWall(page);
  await expect(host(page).locator('.bar [data-act="mobile"]')).toHaveAttribute("aria-pressed", "true");

  await host(page).locator('.bar [data-act="desktop"]').click();
  await expect(host(page).locator(".wall")).toHaveCount(0);
  await expect(host(page).locator('.bar [data-act="desktop"]')).toHaveAttribute("aria-pressed", "true");

  // Nothing was left on the page: the document was never narrowed to begin with.
  expect(await page.evaluate(() => document.documentElement.className)).toBe("");
  await host(page).locator('.bar [data-act="mobile"]').click();
  await expect(host(page).locator(".wall")).toBeVisible();
});

test("the dropdown stays open while devices are switched, and closes when asked", async ({ demo, seed }) => {
  await seed();
  const page = await demo();
  const wall = await openWall(page);
  await wall.locator('[data-act="picks"]').click();
  const picks = host(page).locator(".picks");

  // Several in a row: the dropdown is for picking more than one.
  for (const id of ["se", "s24u", "a55"]) {
    await picks.locator(`.size[data-id="${id}"]`).click();
    await expect(picks.locator(`.size[data-id="${id}"]`)).toHaveAttribute("aria-checked", "false");
    await expect(picks).toBeVisible();
  }
  await expect(wall.locator('[data-act="picks"]')).toContainText("11 of 14 devices");

  // And as fast as anyone actually presses them. Each press used to read the
  // list back out of `prefs`, which only changes when the worker answers, so
  // a press landing before the last answer came back computed from the old
  // list and put a device straight back on the wall.
  await page.evaluate(
    (ids) => {
      const r = document.getElementById("annot-host").shadowRoot;
      // Held first, then pressed: the rows are replaced under each press, and
      // a burst is three of them arriving before any has been answered.
      ids.map((id) => r.querySelector(`.picks .size[data-id="${id}"]`)).forEach((b) => b.click());
    },
    ["pixel9", "ip16pm", "pixel9xl"],
  );
  // All three, not two of them and the first one back on the wall. (A press
  // sent this way carries no coordinates, so the wall reads it as a click
  // outside and shuts the dropdown — which is why the count is what is asked
  // here and the ticks are asked above, one unhurried press at a time.)
  await expect(wall.locator('[data-act="picks"]')).toContainText("8 of 14 devices");

  // Its own close button, and a click on the wall behind it.
  await wall.locator('[data-act="picks"]').click();
  await expect(host(page).locator(".picks")).toBeVisible();
  await host(page).locator('.picks [data-act="picks-close"]').click();
  await expect(host(page).locator(".picks")).toHaveCount(0);

  await wall.locator('[data-act="picks"]').click();
  await expect(host(page).locator(".picks")).toBeVisible();
  await page.mouse.click(60, 600);
  await expect(host(page).locator(".picks")).toHaveCount(0);
});

test("a device arriving on the wall is animated, and so is one leaving", async ({ demo, seed }) => {
  await seed();
  const page = await demo();
  const wall = await openWall(page);
  await wall.locator('[data-act="picks"]').click();
  const picks = host(page).locator(".picks");

  // The class is on for the length of the animation only, so it is recorded
  // as it happens rather than looked for afterwards.
  const watch = (id) =>
    page.evaluate((deviceId) => {
      const r = document.getElementById("annot-host").shadowRoot;
      const dev = r.querySelector(`.wall .dev[data-id="${deviceId}"]`);
      window.__seen = [];
      new MutationObserver(() => window.__seen.push(dev.className)).observe(dev, {
        attributes: true,
        attributeFilter: ["class"],
      });
    }, id);
  const seen = () => page.evaluate(() => window.__seen.join(" "));

  await watch("se");
  await picks.locator('.size[data-id="se"]').click();
  await expect(wall.locator('.dev[data-id="se"]')).toBeHidden();
  expect(await seen()).toContain("going");

  await watch("se");
  await picks.locator('.size[data-id="se"]').click();
  await expect(wall.locator('.dev[data-id="se"]')).toBeVisible();
  expect(await seen()).toContain("coming");
  expect(await wall.locator('.dev[data-id="se"]').evaluate((n) => getComputedStyle(n).animationName)).toBe("annot-pop");
});

test("a note's marker stays on the device it was written on", async ({ demo, seed }) => {
  await seed();
  const page = await demo();
  const wall = await openWall(page);
  await page.waitForTimeout(800);

  const frame = page.frames().find((f) => f.parentFrame() === page.mainFrame() && !f.url().includes("embedded"));
  await frame.evaluate(() => {
    const n = document.querySelector("#pricing-copy");
    const r = n.getBoundingClientRect();
    n.dispatchEvent(
      new MouseEvent("click", { bubbles: true, composed: true, clientX: r.left + 5, clientY: r.top + 5 }),
    );
  });
  await host(page).locator(".card #t").fill("Cramped here");
  await host(page).locator('.card [data-act="add"]').click();
  await expect(host(page).locator(".panel .note-row")).toHaveCount(1);

  // On its own device, and on no other — it used to be drawn on the page
  // behind the wall, which put it over whichever frame was at those pixels.
  const marks = await wall.evaluate((w) =>
    [...w.querySelectorAll(".dev")]
      .map((f) => ({ id: f.dataset.id, n: f.querySelectorAll(".marks .marker").length }))
      .filter((x) => x.n),
  );
  expect(marks).toEqual([{ id: "s24", n: 1 }]);

  // And it sits where the click was, inside that frame's own coordinates.
  const where = await wall.evaluate(async (w) => {
    const dev = w.querySelector('.dev[data-id="s24"]');
    const mark = dev.querySelector(".marks .marker").getBoundingClientRect();
    const target = dev.querySelector("iframe").contentDocument.querySelector("#pricing-copy").getBoundingClientRect();
    const screen = dev.querySelector(".screen").getBoundingClientRect();
    const zoom = Number(getComputedStyle(w).getPropertyValue("--z")) || 1;
    return {
      markX: mark.x + mark.width / 2 - screen.x,
      markY: mark.y + mark.height / 2 - screen.y,
      targetX: target.x * zoom,
      targetY: target.y * zoom,
    };
  });
  expect(Math.abs(where.markX - where.targetX)).toBeLessThan(40);
  expect(Math.abs(where.markY - where.targetY)).toBeLessThan(40);

  // Closing the wall does not bring it out onto the page: it was written on a
  // 360-wide phone, and its coordinates mean nothing in a desktop layout.
  await host(page).locator('.bar [data-act="desktop"]').click();
  await expect(host(page).locator(".layer .marker")).toHaveCount(0);

  // It is still in the list, and opening it from there takes the reviewer back
  // to the phone it was written on rather than explaining where that is. The
  // row carries the device's own icon; pressing it is "show me".
  await expect(host(page).locator(".panel .note-row")).toHaveCount(1);
  await host(page).locator(".panel .note-row .open").first().click();
  await expect(host(page).locator(".wall")).toBeVisible();
  await expect(host(page).locator('.wall .dev[data-id="s24"]')).toBeVisible();
  await expect(host(page).locator(".wall .dev:not([hidden])")).toHaveCount(1);
  await expect(host(page).locator(".card.detail")).toContainText("Cramped here");
  await expect(host(page).locator('.wall .dev[data-id="s24"] .marks .marker')).toHaveCount(1);
});

test("the marks scroll with the frame they are in", async ({ demo, seed }) => {
  await seed();
  const page = await demo();
  const wall = await openWall(page);
  await page.waitForTimeout(800);

  const frame = page.frames().find((f) => f.parentFrame() === page.mainFrame() && !f.url().includes("embedded"));
  await frame.evaluate(() => {
    const n = document.querySelector("#pricing-copy");
    const r = n.getBoundingClientRect();
    n.dispatchEvent(
      new MouseEvent("click", { bubbles: true, composed: true, clientX: r.left + 5, clientY: r.top + 5 }),
    );
  });
  await host(page).locator(".card #t").fill("Scrolls with it");
  await host(page).locator('.card [data-act="add"]').click();
  await expect(host(page).locator(".panel .note-row")).toHaveCount(1);

  const top = await wall.locator('.dev[data-id="s24"] .marks .marker').evaluate((m) => parseFloat(m.style.top));
  await frame.evaluate(() => scrollTo(0, 200));
  await page.waitForTimeout(300);
  const after = await wall.locator('.dev[data-id="s24"] .marks .marker').evaluate((m) => parseFloat(m.style.top));
  expect(Math.round(top - after)).toBe(200);
});

test("a note on a device opens beside its marker, not across the wall", async ({ demo, seed }) => {
  await seed();
  const page = await demo();
  const wall = await openWall(page);
  await page.waitForTimeout(800);

  const frame = page.frames().find((f) => f.parentFrame() === page.mainFrame() && !f.url().includes("embedded"));
  await frame.evaluate(() => {
    const n = document.querySelector("#pricing-copy");
    const r = n.getBoundingClientRect();
    n.dispatchEvent(
      new MouseEvent("click", { bubbles: true, composed: true, clientX: r.left + 5, clientY: r.top + 5 }),
    );
  });
  await host(page).locator(".card #t").fill("Cramped");
  await host(page).locator('.card [data-act="add"]').click();
  await expect(host(page).locator(".panel .note-row")).toHaveCount(1);

  const mark = wall.locator(".marks .marker").first();
  const at = await mark.boundingBox();
  await mark.click();
  const card = host(page).locator(".card");
  await expect(card).toBeVisible();
  const box = await card.boundingBox();
  // Next to the marker that was pressed — it used to open at the note's page
  // coordinates, which is somewhere else entirely once the wall is up.
  expect(Math.abs(box.x - at.x)).toBeLessThan(120);
  expect(Math.abs(box.y - at.y)).toBeLessThan(120);

  // And it is not "approximate": the element is right there in the frame.
  expect(await card.innerText()).not.toContain("Approximate");

  // Retaking works against the device, not the page behind it.
  await card.locator('[data-act="retake"]').click();
  await expect(host(page).locator(".card .shots")).toHaveClass(/two/, { timeout: 15_000 });
  await expect(host(page).locator('.card [data-line="retake"]')).not.toContainText("not on this page");
});

/** The Playwright frame for one device on the wall. All five load one URL. */
async function deviceFrame(frames, id) {
  for (const f of frames) {
    const handle = await f.frameElement();
    if ((await handle.evaluate((n) => n.closest(".dev").dataset.id)) === id) return f;
  }
  throw new Error(`no frame for ${id}`);
}

test("a note written in the fourth frame is marked in the fourth frame", async ({ demo, seed, worker }) => {
  // The wall is five copies of one page. A selector that answers in every
  // frame, or a marker placed by device order rather than by the device that
  // was clicked, sends the note to the phone at the front of the wall.
  await seed({ sync: { prefs: { viewport: { devices: ["s24", "se", "s24u", "ip15", "ip16p"] } } } });
  const page = await demo();
  const wall = await openWall(page);
  await expect(wall.locator(".dev:not([hidden])")).toHaveCount(5);
  await page.waitForTimeout(1000);

  const frames = page.frames().filter((f) => f.parentFrame() === page.mainFrame() && !f.url().includes("embedded"));
  const ip15 = await deviceFrame(frames, "ip15");
  await ip15.evaluate(() => {
    const n = document.querySelector("#pricing-copy");
    const r = n.getBoundingClientRect();
    n.dispatchEvent(
      new MouseEvent("click", { bubbles: true, composed: true, clientX: r.left + 5, clientY: r.top + 5 }),
    );
  });
  await host(page).locator(".card #t").fill("Cramped on the iPhone 15");
  await host(page).locator('.card [data-act="add"]').click();
  await expect(host(page).locator(".panel .note-row")).toHaveCount(1);

  const marks = await wall.evaluate((w) =>
    [...w.querySelectorAll(".dev")]
      .map((f) => ({ id: f.dataset.id, n: f.querySelectorAll(".marks .marker").length }))
      .filter((x) => x.n),
  );
  expect(marks).toEqual([{ id: "ip15", n: 1 }]);

  const [it] = await worker.evaluate(() =>
    chrome.storage.local.get(null).then((all) => all[Object.keys(all).find((k) => k.startsWith("notes:"))] || []),
  );
  expect(it.device).toBe("iPhone 15 393×852");
});

/** Where a marker sits inside a frame: which device, and which copy in it. */
async function frameMarks(page) {
  return host(page)
    .locator(".wall")
    .evaluate((w) => {
      const zoom = Number(getComputedStyle(w).getPropertyValue("--z")) || 1;
      const out = [];
      for (const dev of w.querySelectorAll(".dev")) {
        const screen = dev.querySelector(".screen").getBoundingClientRect();
        let doc = null;
        try {
          doc = dev.querySelector("iframe").contentDocument;
        } catch {
          doc = null;
        }
        for (const m of dev.querySelectorAll(".marks .marker")) {
          const box = m.getBoundingClientRect();
          // Back out of the wall's zoom into the frame document's own pixels.
          const x = (box.x + box.width / 2 - screen.x) / zoom + (doc?.defaultView?.scrollX || 0);
          const y = (box.y + box.height / 2 - screen.y) / zoom + (doc?.defaultView?.scrollY || 0);
          const copy = doc
            ? [...doc.querySelectorAll(".phone")].findIndex((p) => {
                const r = p.getBoundingClientRect();
                return (
                  x >= r.left + doc.defaultView.scrollX &&
                  x <= r.right + doc.defaultView.scrollX &&
                  y >= r.top + doc.defaultView.scrollY &&
                  y <= r.bottom + doc.defaultView.scrollY
                );
              }) + 1
            : 0;
          out.push({ dev: dev.dataset.id, copy, approx: m.classList.contains("approx") });
        }
      }
      return out;
    });
}

/** The wall, over a page that itself shows the same screen five times. */
async function wallOverRepeats(seed, demo, fake) {
  await seed({ sync: { prefs: { viewport: { devices: ["s24", "se", "s24u", "ip15", "ip16p"] } } } });
  const page = await demo();
  await page.goto(`${fake.url}/demo/repeats.html`);
  await host(page).locator(".bar").waitFor();
  await page.locator('#annot-host .bar [data-act="mobile"]').click();
  await expect(host(page).locator(".wall")).toBeVisible();
  await expect(host(page).locator(".wall .dev:not([hidden])")).toHaveCount(5);
  await page.waitForTimeout(1200);
  return { page, wall: host(page).locator(".wall") };
}

test("a note written on the fourth copy inside a frame stays there, and survives a reload of the frames", async ({
  demo,
  seed,
  fake,
  worker,
}) => {
  const { page, wall } = await wallOverRepeats(seed, demo, fake);

  // The wall holds five copies of a page that itself holds five phones. The
  // note belongs to one card in one of them.
  const inner = wall.locator('.dev[data-id="ip15"] iframe').contentFrame();
  const target = inner.locator(".phone:nth-child(4) .card").first();
  await target.scrollIntoViewIfNeeded();
  await target.click();
  await host(page).locator(".card #t").fill("Fourth copy, in the iPhone 15 frame");
  await host(page).locator('.card [data-act="add"]').click();
  await expect(host(page).locator(".panel .note-row")).toHaveCount(1);

  expect(await frameMarks(page)).toEqual([{ dev: "ip15", copy: 4, approx: false }]);
  const [it] = await worker.evaluate(() =>
    chrome.storage.local.get(null).then((all) => all[Object.keys(all).find((k) => k.startsWith("notes:"))] || []),
  );
  expect(it.device).toBe("iPhone 15 393×852");
  expect(it.abs_w).toBeGreaterThan(0);
  // One element in that frame answers to the selector, and it is in the
  // fourth phone.
  expect(await inner.locator(it.selector).count()).toBe(1);
  expect(
    await inner
      .locator(it.selector)
      .evaluate((n) => [...n.ownerDocument.querySelectorAll(".phone")].indexOf(n.closest(".phone")) + 1),
  ).toBe(4);

  // Reload all: the element that was clicked is gone with the old document,
  // so this is the selector and the recorded box doing the work. (The panel
  // opened over the wall's header when the note was written.)
  await host(page).locator('.panel [data-act="close"]').click();
  await wall.locator('[data-act="wall-reload"]').click();
  await page.waitForTimeout(1200);
  expect(await frameMarks(page)).toEqual([{ dev: "ip15", copy: 4, approx: false }]);

  // And when the page inside the frame moves — a banner the prototype grew
  // since — the marker goes with the card, not with the coordinates.
  await inner.locator("body").evaluate((b) => {
    const banner = b.ownerDocument.createElement("div");
    banner.style.height = "160px";
    banner.style.background = "#ffe";
    b.prepend(banner);
    b.ownerDocument.dispatchEvent(new Event("scroll"));
  });
  const off = await wall.evaluate((w, sel) => {
    const dev = w.querySelector('.dev[data-id="ip15"]');
    const zoom = Number(getComputedStyle(w).getPropertyValue("--z")) || 1;
    const screen = dev.querySelector(".screen").getBoundingClientRect();
    const mark = dev.querySelector(".marks .marker").getBoundingClientRect();
    const target = dev.querySelector("iframe").contentDocument.querySelector(sel).getBoundingClientRect();
    return {
      x: (mark.x + mark.width / 2 - screen.x) / zoom - (target.x + target.width / 2),
      y: (mark.y + mark.height / 2 - screen.y) / zoom - (target.y + target.height / 2),
    };
  }, it.selector);
  expect(Math.abs(off.x)).toBeLessThan(40);
  expect(Math.abs(off.y)).toBeLessThan(40);
});

test("a note in a frame whose element has gone says it is a guess", async ({ demo, seed, fake }) => {
  const { page, wall } = await wallOverRepeats(seed, demo, fake);

  const inner = wall.locator('.dev[data-id="ip15"] iframe').contentFrame();
  const target = inner.locator(".phone:nth-child(4) .card").first();
  await target.scrollIntoViewIfNeeded();
  await target.click();
  await host(page).locator(".card #t").fill("Gone by the next build");
  await host(page).locator('.card [data-act="add"]').click();
  await expect(host(page).locator(".panel .note-row")).toHaveCount(1);

  // The next build of the prototype does not have that phone any more. The
  // element itself goes, so the note has only its selector to go on.
  await inner.locator(".wall").evaluate((n) => {
    n.remove();
    n.ownerDocument.dispatchEvent(new Event("scroll"));
  });
  await expect(host(page).locator(".wall .marks .marker")).toHaveClass(/approx/);

  // Still on its own device, at the coordinates it was written at, and saying
  // so rather than pretending.
  const marks = await frameMarks(page);
  expect(marks.map((m) => m.dev)).toEqual(["ip15"]);
  expect(marks[0].approx).toBe(true);
});

/** A note on the page itself, written the way a reviewer writes one. */
async function noteOn(page, target, title) {
  await page.locator(target).click();
  await host(page).locator(".card #t").fill(title);
  await host(page).locator('.card [data-act="add"]').click();
}

test("the page's own markers are not left over the wall", async ({ demo, seed }) => {
  await seed();
  const page = await demo();

  // Two notes on the page itself, so the page layer has markers in it.
  await noteOn(page, '[data-testid="hero-heading"]', "Headline is too long");
  await noteOn(page, "#pricing-copy", "Three tiers, one wrong");
  await expect(host(page).locator(".layer .marker")).toHaveCount(2);

  // Opening the wall covers the page. Its markers are of a page nobody can
  // see any more, and their coordinates land on whichever device happens to
  // be at those pixels — which is what a reviewer reads as the marker being
  // on the wrong phone.
  // The embed cover is drawn in page coordinates too.
  await expect(host(page).locator(".layer .frame")).toHaveCount(1);

  await openWall(page);
  await expect(host(page).locator(".layer .marker")).toHaveCount(0);
  await expect(host(page).locator(".layer .frame")).toHaveCount(0);
  await expect(host(page).locator(".wall .marks .marker")).toHaveCount(0);

  // A note written on a device from here is the only marker on the wall, and
  // it is on its own device — the desktop notes stay off it.
  await page.waitForTimeout(1000);
  const inner = host(page).locator('.dev[data-id="ip15"] iframe').contentFrame();
  await inner.locator("#pricing-copy").click();
  await host(page).locator(".card #t").fill("Cramped on the iPhone 15");
  await host(page).locator('.card [data-act="add"]').click();
  await expect(host(page).locator(".panel .note-row")).toHaveCount(3);
  await expect(host(page).locator(".layer .marker")).toHaveCount(0);
  expect(
    await host(page)
      .locator(".wall")
      .evaluate((w) =>
        [...w.querySelectorAll(".dev")]
          .map((d) => ({ id: d.dataset.id, n: d.querySelectorAll(".marks .marker").length }))
          .filter((x) => x.n),
      ),
  ).toEqual([{ id: "ip15", n: 1 }]);

  // Closing it gives the page back, markers and all.
  await host(page).locator('.bar [data-act="desktop"]').click();
  await expect(host(page).locator(".wall")).toHaveCount(0);
  // The two written here, and not the one written on a device: that one is
  // marked on its own phone and nowhere else.
  await expect(host(page).locator(".layer .marker")).toHaveCount(2);
  await expect(host(page).locator(".layer .frame")).toHaveCount(1);
});

test("the composer's own marker is not drawn over the wall", async ({ demo, seed }) => {
  await seed();
  const page = await demo();

  // Two notes first, so the next one has a number of its own to show.
  await noteOn(page, '[data-testid="hero-heading"]', "One");
  await noteOn(page, "#pricing-copy", "Two");
  const wall = await openWall(page);
  await page.waitForTimeout(1000);

  // Writing a note on the fifth phone. The preview marker that follows a
  // composer is placed in page coordinates, and the click was in a frame's
  // coordinates — drawn, it lands on whichever phone is at those pixels.
  const inner = wall.locator('.dev[data-id="ip16p"] iframe').contentFrame();
  await inner.locator("#pricing-copy").click();
  await expect(host(page).locator(".card #t")).toBeVisible();

  const shown = await host(page)
    .locator(".layer")
    .evaluate((l) => [...l.querySelectorAll(".marker")].filter((m) => getComputedStyle(m).display !== "none").length);
  expect(shown).toBe(0);
  expect(await host(page).locator(".wall .marks .marker").count()).toBe(0);

  // And once it is written it is on its own phone, numbered 3, and nowhere else.
  await host(page).locator(".card #t").fill("Three, on the iPhone 16 Pro");
  await host(page).locator('.card [data-act="add"]').click();
  await expect(host(page).locator(".panel .note-row")).toHaveCount(3);
  expect(
    await wall.evaluate((w) =>
      [...w.querySelectorAll(".dev")]
        .map((d) => ({ id: d.dataset.id, marks: [...d.querySelectorAll(".marks .marker")].map((m) => m.textContent) }))
        .filter((x) => x.marks.length),
    ),
  ).toEqual([{ id: "ip16p", marks: ["3"] }]);
});

// A frame is walked through on its own, and every note ever written on this
// device was drawn on whatever screen it happened to be at. The element is on
// another screen, so each one fell back to the coordinates it was written at
// and stood there calling itself approximate — numbers over a screen they have
// nothing to do with. The page's own markers have filtered by route from the
// start; these never did.
test("a device shows the marks for the screen it is on, not every screen", async ({ demo, seed }) => {
  await seed();
  const page = await demo();
  const wall = await openWall(page);
  await page.waitForTimeout(800);

  const dev = wall.locator('.dev[data-id="ip15"]');
  const inner = dev.locator("iframe").contentFrame();
  const writeIn = async (sel, title) => {
    await inner.locator(sel).first().scrollIntoViewIfNeeded();
    await inner.locator(sel).first().click();
    await host(page).locator(".card #t").fill(title);
    await host(page).locator('.card [data-act="add"]').click();
  };

  await writeIn('[data-testid="hero-heading"]', "On the front screen");
  await expect(dev.locator(".marks .marker")).toHaveCount(1);

  // The frame routes to another screen, the way a reviewer walks a prototype.
  await inner.locator("body").evaluate(() => {
    location.hash = "#/pricing";
  });
  await page.waitForTimeout(600);

  // The first note's screen is not this one, so its mark is not here either.
  await expect(dev.locator(".marks .marker")).toHaveCount(0);

  await writeIn("#pricing-copy", "On the pricing screen");
  await expect(dev.locator(".marks .marker")).toHaveCount(1);
  await expect(dev.locator(".marks .marker")).toHaveText("2");

  // And back: the first one again, on its own screen, and only it.
  await inner.locator("body").evaluate(() => {
    location.hash = "";
  });
  await page.waitForTimeout(600);
  await expect(dev.locator(".marks .marker")).toHaveCount(1);
  await expect(dev.locator(".marks .marker")).toHaveText("1");
});

// Taking the reviewer to the right phone showing the wrong screen is taking
// them to a device where the note they asked for has no mark at all: its
// element is not there, so it is filtered out, and the card says the marker
// sits where it was written while nothing sits anywhere.
test("pressing the row takes the device to the screen the note was written on", async ({ demo, seed }) => {
  await seed();
  const page = await demo();
  const wall = await openWall(page);
  await page.waitForTimeout(800);

  const dev = wall.locator('.dev[data-id="ip15"]');
  const inner = dev.locator("iframe").contentFrame();

  // Written on a screen of its own, which the frame then leaves.
  await inner.locator("body").evaluate(() => {
    location.hash = "#/pricing";
  });
  await page.waitForTimeout(500);
  await inner.locator("#pricing-copy").first().click();
  await host(page).locator(".card #t").fill("Only on the pricing screen");
  await host(page).locator('.card [data-act="add"]').click();
  await expect(host(page).locator(".panel .note-row")).toHaveCount(1);

  await inner.locator("body").evaluate(() => {
    location.hash = "";
  });
  await page.waitForTimeout(600);
  await expect(dev.locator(".marks .marker")).toHaveCount(0);

  // Off the wall, and back in through the row.
  await host(page).locator('.bar [data-act="desktop"]').click();
  await expect(host(page).locator(".wall")).toHaveCount(0);
  await host(page).locator(".panel .note-row .open").first().click();
  await expect(host(page).locator(".wall")).toBeVisible();

  // The frame is on that screen, and the mark is there to open against.
  const back = host(page).locator('.wall .dev[data-id="ip15"]');
  await expect(back.locator(".marks .marker")).toHaveCount(1, { timeout: 10_000 });
  await expect(host(page).locator(".card.detail")).toContainText("Only on the pricing screen");
});

// "Point at it" puts the panel away and waits for a click. A note written on a
// device is pointed at something inside that phone — and the frame's own click
// handler wrote a new note instead, so the panel went and nothing could be
// pointed at.
test("a note on a device can be pointed at something inside the phone", async ({ demo, seed, worker }) => {
  await seed();
  const page = await demo();
  const wall = await openWall(page);
  await page.waitForTimeout(800);

  const inner = wall.locator('.dev[data-id="ip15"] iframe').contentFrame();
  await inner.locator('[data-testid="hero-heading"]').first().click();
  await host(page).locator(".card #t").fill("On the wrong thing");
  await host(page).locator('.card [data-act="add"]').click();
  await expect(host(page).locator(".panel .note-row")).toHaveCount(1);

  // The next build rebuilt that element: the selector no longer matches, but
  // the words are still on the screen, so the card offers to be pointed at the
  // right one — which is where this starts. (An element gone altogether has
  // nothing to point at, and that card carries two buttons instead.)
  await inner
    .locator('[data-testid="hero-heading"]')
    .first()
    .evaluate((n) => {
      const copy = n.ownerDocument.createElement(n.tagName);
      copy.textContent = n.textContent;
      n.replaceWith(copy);
    });
  await page.waitForTimeout(400);
  await host(page).locator(".panel .note-row .open").first().click();
  await expect(host(page).locator('.card.detail [data-act="repoint"]')).toBeVisible({ timeout: 10_000 });
  await host(page).locator('.card.detail [data-act="repoint"]').click();

  // The next click inside the phone moves the note rather than writing one.
  await inner.locator("#pricing-copy").first().click();
  await expect(host(page).locator(".panel .note-row")).toHaveCount(1);
  await expect(host(page).locator(".card #t")).toHaveCount(0);

  const saved = await storedNotes(worker);
  expect(saved).toHaveLength(1);
  expect(saved[0].selector).toContain("pricing-copy");
  // Still the phone's own screen and coordinates, not the page's behind it.
  expect(saved[0].device).toBe("iPhone 15 393×852");
  expect(saved[0].edited).toBeTruthy();
});

// The wall lives inside the host like everything else, and the shutter hides
// the host so none of Annot's furniture lands in the picture — which hid the
// phone being photographed. `captureVisibleTab` came back with the desktop
// page that was behind it, and the crop then cut that at the device's
// coordinates. Every picture ever taken on the wall was of the wrong thing.
test("a picture taken on a device is a picture of that device", async ({ demo, seed, worker }) => {
  await seed();
  const page = await demo();

  // The page behind the wall is painted a colour nothing else is, so the
  // picture says for itself which of the two it is of. The frame is its own
  // load of the same URL, so its page stays as it was.
  await page.evaluate(() => {
    document.documentElement.style.background = "#ff00ff";
    document.body.style.background = "#ff00ff";
  });

  const wall = await openWall(page);
  await page.waitForTimeout(800);
  await wall.locator('.dev[data-id="ip15"] [data-only]').click();
  await page.waitForTimeout(600);

  const inner = wall.locator('.dev[data-id="ip15"] iframe').contentFrame();
  await inner.locator("#pricing-copy").first().click();
  await host(page).locator(".card #t").fill("Photographed on the phone");
  await host(page).locator('.card [data-act="add"]').click();
  await expect(host(page).locator(".panel .note-row")).toHaveCount(1);

  const shot = await worker.evaluate(async () => {
    const all = await chrome.storage.local.get(null);
    const key = Object.keys(all).find((k) => k.startsWith("notes:"));
    const note = all[key].at(-1);
    return all["shot:" + note.id]?.screenshot || null;
  });
  expect(shot, "a picture was taken").toBeTruthy();

  const magenta = await page.evaluate(async (src) => {
    const img = new Image();
    await new Promise((ok, no) => {
      img.onload = ok;
      img.onerror = no;
      img.src = src;
    });
    const c = document.createElement("canvas");
    c.width = img.naturalWidth;
    c.height = img.naturalHeight;
    const ctx = c.getContext("2d");
    ctx.drawImage(img, 0, 0);
    const { data } = ctx.getImageData(0, 0, c.width, c.height);
    let hit = 0;
    // The dim over everything but the element darkens it, so this asks for
    // magenta rather than for that exact magenta.
    for (let i = 0; i < data.length; i += 4) {
      if (data[i] > 70 && data[i + 2] > 70 && data[i + 1] < data[i] * 0.5) hit += 1;
    }
    return hit / (data.length / 4);
  }, shot);

  // None of the page behind the wall is in it. It was almost all of it.
  expect(magenta, `${Math.round(magenta * 100)}% of the picture is the page behind the wall`).toBeLessThan(0.02);
});
