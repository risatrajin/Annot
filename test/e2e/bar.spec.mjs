// The bar. Clicking the toolbar icon puts it at the bottom of the page; there
// is no popup, so everything the popup held lives here.

import { test, expect, openSettings } from "../fixtures.mjs";

const host = (p) => p.locator("#annot-host");
const claimToken = (worker) => worker.evaluate(() => chrome.storage.local.get("annotClaim").then((r) => r.annotClaim));

async function addNote(page, target, title) {
  const rows = host(page).locator(".panel .note-row");
  const before = await rows.count();
  await page.locator(target).click();
  await host(page).locator(".card #t").fill(title);
  await host(page).locator('.card [data-act="add"]').click();
  await expect(rows).toHaveCount(before + 1);
}

test("the toolbar button opens the bar, and closes it again", async ({ context, fake, seed, worker }) => {
  await seed({ replace: true, sync: { me: { name: "Rajin" } }, local: { activeOrigins: [] } });
  const page = context.pages()[0] ?? (await context.newPage());
  await page.goto(fake.demoUrl);
  await expect(page.locator("#annot-host")).toHaveCount(0);

  // No default_popup means chrome.action.onClicked fires instead of a dropdown.
  const manifest = await worker.evaluate(() => chrome.runtime.getManifest());
  expect(manifest.action.default_popup).toBeUndefined();

  // The real handler, not a stand-in for it.
  const click = () =>
    worker.evaluate(async () => {
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      await self.Annot.toggleReview(tab);
    });

  await click();
  await expect(page.locator("#annot-host .bar")).toBeVisible();
  let stored = await worker.evaluate(() => chrome.storage.local.get("activeOrigins"));
  expect(stored.activeOrigins).toContain(fake.url);

  // Clicking it again closes it and forgets the site.
  await click();
  await expect(page.locator("#annot-host")).toHaveCount(0);
  stored = await worker.evaluate(() => chrome.storage.local.get("activeOrigins"));
  expect(stored.activeOrigins).not.toContain(fake.url);

  // And a third click brings it back, so the two directions are symmetrical.
  await click();
  await expect(page.locator("#annot-host .bar")).toBeVisible();
});

test("Browse and Feedback switch review off and on", async ({ demo, seed }) => {
  await seed();
  const page = await demo();
  const sw = page.locator('#annot-host [data-act="mode"]');

  // Feedback is the live state: hovering highlights.
  await expect(sw).toHaveAttribute("aria-checked", "true");
  await page.locator('[data-testid="hero-heading"]').hover();
  await expect(page.locator("#annot-host .hover")).toBeVisible();

  await sw.click();
  await expect(sw).toHaveAttribute("aria-checked", "false");
  await page.locator("#hero-copy").hover();
  await expect(page.locator("#annot-host .hover")).toBeHidden();

  // And clicking the page no longer opens a composer.
  await page.locator("#hero-copy").click();
  await expect(page.locator("#annot-host .card")).toHaveCount(0);

  await sw.click();
  await expect(sw).toHaveAttribute("aria-checked", "true");
  await page.locator("#hero-copy").click();
  await expect(page.locator("#annot-host .card")).toBeVisible();
});

test("the switch is the designed one: the knob travels and the indicator morphs", async ({ demo, seed }) => {
  await seed();
  const page = await demo();
  const sw = page.locator('#annot-host [data-act="mode"]');
  // Measured inside the switch: hiding the count re-lays the bar out, so page
  // coordinates are not comparable between the two states.
  const box = async (sel) => {
    const [outer, inner] = await Promise.all([
      sw.boundingBox(),
      page.locator(`#annot-host [data-act="mode"] ${sel}`).boundingBox(),
    ]);
    return { ...inner, offset: inner.x - outer.x };
  };

  // On: lime track, knob to the right, indicator is the bar of a power symbol.
  await expect(sw).toHaveAttribute("aria-checked", "true");
  const onKnob = await box(".knob");
  const onInd = await box(".ind");
  expect(Math.round(onInd.width)).toBe(4);
  expect(Math.round(onInd.height)).toBe(10);

  await sw.click();
  await expect(sw).toHaveAttribute("aria-checked", "false");
  await page.waitForTimeout(400); // let the transition land

  // Off: the knob has travelled left and the indicator has opened into a ring.
  const offKnob = await box(".knob");
  const offInd = await box(".ind");
  expect(Math.round(onKnob.offset)).toBe(19);
  expect(Math.round(offKnob.offset)).toBe(3);
  expect(Math.round(offInd.width)).toBe(10);
  expect(Math.round(offInd.height)).toBe(10);
});

test("settings says Reports only when no tool is connected, and Esc closes it", async ({ demo, seed }) => {
  await seed({ replace: true, sync: { me: { name: "Rajin" } } });
  const page = await demo();

  await openSettings(page, "connection");
  await expect(page.locator("#annot-host #destWhere")).toHaveText("Reports only — nothing is connected yet.");
  // Nothing to disconnect from.
  await expect(page.locator('#annot-host .modal [data-act="disconnect"]')).toHaveCount(0);

  await page.locator("#annot-host #setName").press("Escape");
  await expect(page.locator("#annot-host .modal")).toHaveCount(0);
});

test("disconnecting from settings keeps the reviewer", async ({ demo, seed, worker }) => {
  await seed();
  const page = await demo();

  await openSettings(page, "connection");
  await page.locator('#annot-host .modal [data-act="disconnect"]').click();

  // Disconnecting drops a credential, so it asks first — and Cancel means it.
  await expect(page.locator("#annot-host .modal .discard")).toContainText("Disconnect Asana?");
  await page.locator('#annot-host .modal .discard [data-act="stay"]').click();
  await expect(page.locator("#annot-host #destWhere")).toContainText("Notes go to Asana");

  await page.locator('#annot-host .modal [data-act="disconnect"]').click();
  await page.locator('#annot-host .modal .discard [data-act="drop"]').click();
  await expect(page.locator("#annot-host #destWhere")).toHaveText("Reports only — nothing is connected yet.");

  const sync = await worker.evaluate(() => chrome.storage.sync.get(null));
  expect(sync.destination).toBeUndefined();
  expect(sync.me.name).toBe("Test Reviewer");
});

test("the bar is set in the bundled font, fetched from nobody", async ({ context, fake, seed }) => {
  await seed({ replace: true, sync: { me: { name: "Rajin" } } });
  const page = context.pages()[0] ?? (await context.newPage());

  const offsite = [];
  page.on("request", (r) => {
    if (!r.url().startsWith(fake.url) && !r.url().startsWith("chrome-extension://")) offsite.push(r.url());
  });

  await page.goto(fake.demoUrl);
  await expect(page.locator("#annot-host .bar")).toBeVisible();

  const font = await page.evaluate(async () => {
    await document.fonts.ready;
    const faces = [...document.fonts].filter((f) => f.family.includes("Annot Inter"));
    const name = document.getElementById("annot-host").shadowRoot.querySelector(".bar #feedbackLabel");
    return {
      subsets: faces.length,
      allLoaded: faces.every((f) => f.status === "loaded"),
      // Every face is served from the extension, never from Google.
      resolved: document.fonts.check('400 14px "Annot Inter"'),
      used: getComputedStyle(name).fontFamily,
    };
  });

  expect(font.subsets).toBe(4);
  expect(font.allLoaded).toBe(true);
  expect(font.resolved).toBe(true);
  expect(font.used).toContain("Annot Inter");
  expect(offsite).toEqual([]);
});

test("the bar's text is centred on its cap height, not its line box", async ({ demo, seed }) => {
  await seed({
    sync: { me: { id: "42", name: "Rajin", email: "r@example.com", groups: [{ id: "900", name: "Test Workspace" }] } },
  });
  const page = await demo();
  await expect(page.locator("#annot-host .bar")).toBeVisible();

  const aligned = await page.evaluate(async () => {
    await document.fonts.ready;
    const root = document.getElementById("annot-host").shadowRoot;
    const sw = root.querySelector(".bar .sw").getBoundingClientRect();
    const centre = sw.top + sw.height / 2;

    // A UI face's ascent and descent are lopsided: centring the line box
    // leaves the letters visibly low. These boxes must be the cap box.
    const check = (sel, text) => {
      const el = root.querySelector(sel);
      const cs = getComputedStyle(el);
      const r = el.getBoundingClientRect();
      const ctx = document.createElement("canvas").getContext("2d");
      ctx.font = `${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
      return {
        trimmed: cs.textBoxTrim,
        capBox: Math.abs(r.height - ctx.measureText(text).actualBoundingBoxAscent) < 0.6,
        offset: Math.abs(r.top + r.height / 2 - centre),
      };
    };
    return [check(".bar #browseLabel", "Browse"), check(".bar #feedbackLabel", "Annotate")];
  });

  for (const el of aligned) {
    expect(el.trimmed).toBe("trim-both");
    expect(el.capBox).toBe(true);
    expect(el.offset).toBeLessThan(0.5);
  }
});

test("a second instance takes over instead of stacking a second bar", async ({ demo, seed, worker }) => {
  await seed();
  const page = await demo();
  await expect(page.locator("#annot-host")).toHaveCount(1);
  const token = await claimToken(worker);

  // Reloading the extension, step by step: the running instance's world dies —
  // it stands down when the newcomer claims the page — but an overlay from an
  // instance that never got to clean up is still in the DOM.
  await page.evaluate((t) => {
    document.dispatchEvent(new CustomEvent("annot:claim", { detail: t }));
    const orphan = document.createElement("div");
    orphan.id = "annot-host";
    document.documentElement.appendChild(orphan);
  }, token);
  await expect(page.locator("#annot-host")).toHaveCount(1);

  // The new instance mounts and sweeps it up, rather than adding a second bar.
  await worker.evaluate(async () => {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    await chrome.tabs.sendMessage(tab.id, { type: "start" });
  });
  await expect(page.locator("#annot-host")).toHaveCount(1);
  await expect(page.locator("#annot-host .bar")).toBeVisible();
});

test("two mounts at once still make one bar", async ({ context, seed, worker, fake }) => {
  await seed();
  const page = context.pages()[0] ?? (await context.newPage());
  // commit, not load: the content script is still mounting itself from
  // activeOrigins while the messages below arrive.
  await page.goto(fake.demoUrl, { waitUntil: "commit" });
  const tabId = await worker.evaluate(
    async (url) => (await chrome.tabs.query({})).find((t) => t.url?.startsWith(url)).id,
    fake.url,
  );

  // What a click on the toolbar icon during page load sends.
  for (let i = 0; i < 6; i++) {
    await worker.evaluate((id) => chrome.tabs.sendMessage(id, { type: "start" }).catch(() => {}), tabId);
  }
  await page.locator("#annot-host .bar").waitFor();
  await page.waitForTimeout(400);

  await expect(page.locator("#annot-host")).toHaveCount(1);
  const bars = await page.evaluate(() =>
    [...document.querySelectorAll("#annot-host")].reduce(
      (n, h) => n + (h.shadowRoot?.querySelectorAll(".bar").length || 0),
      0,
    ),
  );
  expect(bars).toBe(1);
});

test("the claim event makes a live instance stand down", async ({ demo, seed, worker }) => {
  await seed();
  const page = await demo();
  await expect(page.locator("#annot-host .bar")).toBeVisible();

  // The page shares this document, so an unsigned claim is one line of page
  // script — and it must do nothing at all.
  await page.evaluate(() => {
    document.dispatchEvent(new CustomEvent("annot:claim"));
    document.dispatchEvent(new CustomEvent("annot:claim", { detail: "guessed" }));
  });
  await expect(page.locator("#annot-host .bar")).toBeVisible();

  // A newer instance announcing itself carries the token out of storage, which
  // the page cannot read: the running one lets go of the page, listeners and
  // all, not just hides.
  const token = await claimToken(worker);
  await page.evaluate((t) => document.dispatchEvent(new CustomEvent("annot:claim", { detail: t })), token);
  await expect(page.locator("#annot-host")).toHaveCount(0);

  // Its capturing click handler is gone too, so the page works again.
  await page.locator('[data-testid="hero-cta"]').click();
  const clicked = await page.evaluate(() => document.activeElement?.getAttribute("data-testid"));
  expect(clicked).toBe("hero-cta");
});

test("the bar's ✕ switches review off for the site", async ({ demo, seed, worker, fake }) => {
  await seed();
  const page = await demo();
  await expect(page.locator("#annot-host .bar")).toBeVisible();

  await page.locator('#annot-host .bar [data-act="off"]').click();
  await expect(page.locator("#annot-host .bar")).toHaveCount(0);

  // The same switch the toolbar icon throws: the site is no longer under review.
  const active = await worker.evaluate(() => chrome.storage.local.get("activeOrigins").then((r) => r.activeOrigins));
  expect(active).not.toContain(fake.url);

  // And a reload leaves the page alone.
  await page.reload();
  await page.waitForTimeout(400);
  await expect(page.locator("#annot-host .bar")).toHaveCount(0);
});

test("the ✕ keeps a written note rather than taking it down with the bar", async ({ demo, seed }) => {
  await seed();
  const page = await demo();
  await page.locator('[data-testid="hero-heading"]').click();
  await page.locator("#annot-host .card #t").fill("Half written");

  await page.locator('#annot-host .bar [data-act="off"]').click();
  await expect(page.locator("#annot-host .card #t")).toHaveValue("Half written");
  await expect(page.locator("#annot-host .toast")).toContainText("Finish this note first, or cancel it.");
});

test("the bar says which mode it is in, and how many notes there are", async ({ demo, seed }) => {
  await seed();
  const page = await demo();
  const bar = host(page).locator(".bar");

  // Feedback is the mode review starts in, so its label is the lit one.
  await expect(bar.locator("#feedbackLabel")).toHaveClass("lab on");
  await expect(bar.locator("#browseLabel")).toHaveClass("lab off");
  // Nothing written yet, so the label is just the word.
  await expect(bar.locator("#feedbackLabel")).toHaveText("Annotate");

  await addNote(page, '[data-testid="hero-heading"]', "Headline is too long");
  // The count rides in the label — there is no chip of its own any more.
  await expect(bar.locator("#feedbackLabel")).toHaveText("Annotate (1)");
  await expect(bar.locator("#feedbackLabel")).toHaveAttribute("aria-label", "Annotate, 1 annotation");

  // Browse is the reading state, so the count is not its business.
  await bar.locator('[data-act="mode"]').click();
  await expect(bar.locator("#feedbackLabel")).toHaveText("Annotate");
  await expect(bar.locator("#browseLabel")).toHaveClass("lab on");
});

test("pressing Feedback brings the list with it, and brings it back", async ({ demo, seed }) => {
  await seed();
  const page = await demo();
  const bar = host(page).locator(".bar");
  const panel = host(page).locator(".panel");

  await bar.locator('[data-act="mode"]').click(); // into Browse
  await expect(panel).toHaveCount(0);

  // Feedback is the only way to the list now, so it opens it.
  await bar.locator('[data-act="feedback"]').click();
  await expect(bar.locator('[data-act="mode"]')).toHaveAttribute("aria-checked", "true");
  await expect(panel).toBeVisible();

  // Closed from the panel's own ✕, and pressing Feedback again brings it back.
  await panel.locator('[data-act="close"]').click();
  await expect(panel).toHaveCount(0);
  await bar.locator('[data-act="feedback"]').click();
  await expect(panel).toBeVisible();

  // And Browse leaves it where it is: the panel header is the way to Settings
  // and the history, so a mode that closed it would put both out of reach.
  await bar.locator('[data-act="browse"]').click();
  await expect(bar.locator('[data-act="mode"]')).toHaveAttribute("aria-checked", "false");
  await expect(panel).toBeVisible();
});

test("the bar is one pill on the bottom edge, with a tail at each corner", async ({ demo, seed }) => {
  await seed();
  const page = await demo();

  const shape = await page.evaluate(async () => {
    const r = document.getElementById("annot-host").shadowRoot;
    const bar = r.querySelector(".bar");
    // It rises into place; measured mid-animation it reads where it started.
    await Promise.all(bar.getAnimations().map((a) => a.finished.catch(() => {})));
    const pill = r.querySelector(".bar .pill");
    const tails = [...r.querySelectorAll(".bar .tail")];
    const cs = getComputedStyle(pill);
    const b = bar.getBoundingClientRect(),
      p = pill.getBoundingClientRect();
    return {
      plates: r.querySelectorAll(".bar .plate").length,
      chain: r.querySelectorAll(".bar .chain").length,
      radius: cs.borderRadius,
      background: cs.backgroundColor,
      height: Math.round(p.height),
      tails: tails.length,
      tailWidth: tails.map((t) => Math.round(t.getBoundingClientRect().width)),
      // It stands on the bottom of the window rather than floating over it.
      offBottom: Math.round(innerHeight - b.bottom),
      // The tails are the outer edges: the pill sits between them.
      leftOfPill: Math.round(p.left - b.left),
      rightOfPill: Math.round(b.right - p.right),
    };
  });

  // The plate chain and its union outline are gone with the old bar.
  expect(shape.plates).toBe(0);
  expect(shape.chain).toBe(0);
  expect(shape.radius).toBe("18px 18px 0px 0px");
  expect(shape.background).toBe("rgb(41, 37, 36)");
  expect(shape.height).toBe(52);
  expect(shape.tails).toBe(2);
  expect(shape.tailWidth).toEqual([13, 13]);
  expect(shape.offBottom).toBe(0);
  expect(shape.leftOfPill).toBe(13);
  expect(shape.rightOfPill).toBe(13);
});

test("an icon lights and takes a disc under it, and the viewport that is on keeps one", async ({ demo, seed }) => {
  await seed();
  const page = await demo();
  const bar = host(page).locator(".bar");

  const disc = (act) =>
    page.evaluate((a) => {
      const r = document.getElementById("annot-host").shadowRoot;
      const el = r.querySelector(`.bar [data-act="${a}"]`);
      const before = getComputedStyle(el, "::before");
      return { size: before.width, opacity: Number(before.opacity), colour: getComputedStyle(el).color };
    }, act);

  // Desktop is the viewport review starts in: it keeps a quieter disc, and it
  // is white rather than lime — the overlay has one accent and this is not it.
  const desktop = await disc("desktop");
  expect(desktop.size).toBe("38px");
  expect(desktop.opacity).toBeGreaterThan(0.4);
  expect(desktop.opacity).toBeLessThan(1);
  expect(desktop.colour).toBe("rgb(255, 255, 255)");

  // The one that is off has none until it is hovered.
  expect((await disc("mobile")).opacity).toBe(0);
  await bar.locator('[data-act="mobile"]').hover();
  await expect.poll(async () => (await disc("mobile")).opacity).toBe(1);
});

test("the bar holds its ground when the window is too narrow for it and the panel", async ({ demo, seed }) => {
  await seed();
  const page = await demo();
  await addNote(page, '[data-testid="hero-heading"]', "One");
  await expect(host(page).locator(".panel")).toBeVisible();

  // Zooming a page is narrowing it, in the units everything here is written
  // in: 200% on a 1280 window is 640 CSS pixels. The bar used to be centred in
  // what was left without being held there, so it went off the left edge and
  // under the panel.
  const measure = () =>
    page.evaluate(async () => {
      await new Promise((r) => setTimeout(r, 400));
      const r = document.getElementById("annot-host").shadowRoot;
      await Promise.all(
        [...r.querySelectorAll(".bar, .panel")]
          .flatMap((e) => e.getAnimations())
          .map((a) => a.finished.catch(() => {})),
      );
      const bar = r.querySelector(".bar").getBoundingClientRect();
      const panel = r.querySelector(".panel").getBoundingClientRect();
      return {
        left: Math.round(bar.left),
        right: Math.round(bar.right),
        panelLeft: Math.round(panel.left),
        panelWidth: Math.round(panel.width),
        browse: Math.round(r.querySelector("#browseLabel").getBoundingClientRect().width),
        browseText: r.querySelector("#browseLabel").textContent,
        feedback: Math.round(r.querySelector("#feedbackLabel").getBoundingClientRect().width),
      };
    });

  for (const [w, h] of [
    [1280, 720],
    [853, 480],
    [640, 360],
    [427, 240],
  ]) {
    await page.setViewportSize({ width: w, height: h });
    const m = await measure();
    expect(m.left, `left edge at ${w}px`).toBeGreaterThanOrEqual(0);
    expect(m.right, `clear of the panel at ${w}px`).toBeLessThanOrEqual(m.panelLeft);
    // The panel gives way too rather than taking three quarters of a small
    // window and leaving the bar nowhere to go.
    expect(m.panelWidth, `panel at ${w}px`).toBeLessThanOrEqual(Math.min(380, Math.round(w * 0.62)));
    // Whatever room is left, the way out keeps its word. Browse is the only
    // way back to clicking the prototype, and a nameless toggle beside a ✕ is
    // not a way out anybody finds.
    expect(m.browseText, `the way out at ${w}px`).toBe("Browse");
    expect(m.browse, `the way out is drawn at ${w}px`).toBeGreaterThan(0);
  }

  // And the one that gives way first is the mode that is *on*: the switch
  // beside it already says which one that is, so its word is the spare one.
  await page.setViewportSize({ width: 1280, height: 720 });
  expect((await measure()).feedback).toBeGreaterThan(0);
  await page.setViewportSize({ width: 640, height: 360 });
  expect((await measure()).feedback).toBe(0);
  await expect(host(page).locator("#browseLabel")).toBeVisible();
});

test("nothing in the bar spills out of it, however little room there is", async ({ demo, seed }) => {
  await seed();
  const page = await demo();
  await addNote(page, '[data-testid="hero-heading"]', "One");
  await expect(host(page).locator(".panel")).toBeVisible();

  const fits = () =>
    page.evaluate(async () => {
      await new Promise((r) => setTimeout(r, 400));
      const r = document.getElementById("annot-host").shadowRoot;
      const bar = r.querySelector(".bar");
      const pill = r.querySelector(".bar .pill").getBoundingClientRect();
      // A hidden control has a zero rect at 0,0; only what is drawn can spill.
      const drawn = [...r.querySelectorAll(".bar .tools .ico, .bar .mode > *")]
        .map((n) => n.getBoundingClientRect())
        .filter((b) => b.width);
      return {
        tight: bar.classList.contains("tight"),
        out: drawn.filter((b) => b.right > pill.right + 1 || b.left < pill.left - 1).length,
        // Whatever else goes, these two are what the bar is for.
        hasSwitch: !!r.querySelector('.bar [data-act="mode"]')?.getBoundingClientRect().width,
        hasOff: !!r.querySelector('.bar [data-act="off"]')?.getBoundingClientRect().width,
      };
    });

  for (const [w, h] of [
    [1280, 720],
    [640, 360],
    [520, 400],
    [400, 320],
  ]) {
    await page.setViewportSize({ width: w, height: h });
    const m = await fits();
    // What spills out of the pill lands on the label and eats its clicks.
    expect(m.out, `spilling at ${w}px`).toBe(0);
    expect(m.hasSwitch, `switch at ${w}px`).toBe(true);
    expect(m.hasOff, `✕ at ${w}px`).toBe(true);
  }

  // Wide, it holds everything; narrow, the device pair is what goes — the wall
  // wants a window it can put ten frames in.
  await page.setViewportSize({ width: 1280, height: 720 });
  expect((await fits()).tight).toBe(false);
  await expect(host(page).locator('.bar [data-act="mobile"]')).toBeVisible();
  await page.setViewportSize({ width: 400, height: 320 });
  expect((await fits()).tight).toBe(true);
  await expect(host(page).locator('.bar [data-act="mobile"]')).toBeHidden();
});

test("narrow, the label that survives is the one naming the way out", async ({ demo, seed }) => {
  await seed();
  const page = await demo();
  await addNote(page, '[data-testid="hero-heading"]', "One");
  const bar = host(page).locator(".bar");

  // Wide, both are there and the lit one carries the count.
  await expect(bar.locator("#feedbackLabel")).toHaveText("Annotate (1)");
  await expect(bar.locator("#browseLabel")).toBeVisible();

  // Narrow, the *lit* one goes. Nobody has to be told which mode they are in —
  // the switch is showing them — and Browse is the only way out of review and
  // back to clicking the prototype, so its word is the last to give.
  await page.setViewportSize({ width: 500, height: 800 });
  await page.waitForTimeout(400);
  await expect(bar.locator("#browseLabel")).toBeVisible();
  await expect(bar.locator("#browseLabel")).toHaveText("Browse");
  await expect(bar.locator("#feedbackLabel")).toBeHidden();

  // And it still does what it says.
  await bar.locator('[data-act="mode"]').click();
  await expect(bar.locator('[data-act="mode"]')).toHaveAttribute("aria-checked", "false");
  await expect(host(page).locator(".panel")).toHaveCount(0);
});

test("a label may be truncated but is never nought pixels wide", async ({ demo, seed }) => {
  await seed();
  const page = await demo();
  await addNote(page, '[data-testid="hero-heading"]', "One");
  const bar = host(page).locator(".bar");

  // `snug` is reached by the panel taking the width, so the list the lit label
  // opens is the one already standing there. What must survive is Browse: it
  // is the only way out of review, and on a phone-width window with the list
  // open it reached nought pixels — a button that is there, named, and
  // impossible to press.
  for (const width of [560, 420, 360]) {
    await page.setViewportSize({ width, height: 800 });
    await page.waitForTimeout(400);
    const m = await page.evaluate(() => {
      const r = document.getElementById("annot-host").shadowRoot;
      const bar = r.querySelector(".bar").getBoundingClientRect();
      const box = (sel) => r.querySelector(sel).getBoundingClientRect();
      const fits = (sel) => box(sel).left >= bar.left - 1 && box(sel).right <= bar.right + 1;
      return {
        browse: Math.round(box("#browseLabel").width),
        switchFits: fits('[data-act="mode"]'),
        browseFits: fits("#browseLabel"),
        offFits: fits('[data-act="off"]'),
        onScreen: bar.left >= 0 && bar.right <= innerWidth,
      };
    });
    expect(m.browse, `${width}px`).toBeGreaterThan(12);
    // ...and nothing is cut off at the pill's edge to make room for it.
    expect(m.browseFits, `${width}px`).toBe(true);
    expect(m.switchFits, `${width}px`).toBe(true);
    expect(m.offFits, `${width}px`).toBe(true);
    expect(m.onScreen, `${width}px`).toBe(true);
  }

  // With the list closed the bar has the whole window, so nothing is given up.
  await page.setViewportSize({ width: 900, height: 800 });
  await page.waitForTimeout(300);
  await host(page).locator('.panel [data-act="close"]').click();
  await page.waitForTimeout(400);
  await expect(bar.locator("#feedbackLabel")).toBeVisible();
  await expect(bar.locator("#feedbackLabel")).toHaveText("Annotate (1)");
});

test("the panel's own tools stay on the screen on a phone-width window", async ({ demo, seed }) => {
  await seed();
  const page = await demo();
  await addNote(page, '[data-testid="hero-heading"]', "One");

  // `flex: 1` does not shrink a heading below its own word, so "Annotations"
  // held the header open and carried the three tools past the right edge —
  // the ✕ with them, which is the only way to put the list away.
  for (const width of [420, 360, 320]) {
    await page.setViewportSize({ width, height: 800 });
    await page.waitForTimeout(400);
    const m = await page.evaluate(() => {
      const r = document.getElementById("annot-host").shadowRoot;
      const on = (sel) => {
        const b = r.querySelector(sel).getBoundingClientRect();
        return b.left >= 0 && b.right <= innerWidth;
      };
      return {
        x: on('.panel [data-act="close"]'),
        eye: on('.panel [data-act="marks"]'),
        clock: on('.panel [data-act="history"]'),
      };
    });
    expect(m, `${width}px`).toEqual({ x: true, eye: true, clock: true });
  }
  // And it can actually be closed from there.
  await host(page).locator('.panel [data-act="close"]').click();
  await expect(host(page).locator(".panel")).toHaveCount(0);
});

test("what has to keep clear of the panel reads its real width", async ({ demo, seed }) => {
  await seed();
  const page = await demo();
  await addNote(page, '[data-testid="hero-heading"]', "One");
  await page.setViewportSize({ width: 520, height: 400 });
  await page.waitForTimeout(400);

  const m = await page.evaluate(() => {
    const r = document.getElementById("annot-host").shadowRoot;
    const panel = r.querySelector(".panel").getBoundingClientRect();
    // The published measurement, which the CSS reads too.
    const said = getComputedStyle(r.host).getPropertyValue("--annot-panel").trim();
    const t = document.createElement("div");
    t.className = "toast shifted";
    t.textContent = "x";
    r.appendChild(t);
    const toast = t.getBoundingClientRect();
    t.remove();
    return {
      panel: Math.round(panel.width),
      panelLeft: Math.round(panel.left),
      said,
      toastLeft: Math.round(toast.left),
      toastRight: Math.round(toast.right),
    };
  });

  // The panel gives way on a small window, so 380 is no longer the answer.
  expect(m.panel).toBeLessThan(380);
  expect(m.said).toBe(`${m.panel}px`);
  // And a toast shifted for the panel is shifted by what the panel actually is.
  expect(m.toastRight).toBeLessThanOrEqual(m.panelLeft);
  expect(m.toastLeft).toBeGreaterThanOrEqual(0);
});

// Browse is the page on its own: nothing of Annot's over it and nothing beside
// it. `renderFrames` has said that from the start and `renderMarkers` did not,
// so a marker stayed — over the very button it was written on, covering it and
// opening Annot's card when the reviewer pressed the page.
test("Browse leaves nothing of Annot's over the page", async ({ demo, seed }) => {
  await seed();
  const page = await demo();
  await page.evaluate(() => {
    window.__hits = 0;
    document.addEventListener("click", () => (window.__hits += 1), true);
  });

  await page.locator('[data-testid="hero-heading"]').click();
  await host(page).locator(".card #t").fill("Written on the heading");
  await host(page).locator('.card [data-act="add"]').click();
  await expect(host(page).locator(".panel .note-row")).toHaveCount(1);

  const marker = host(page).locator(".layer .marker");
  await expect(marker).toHaveCount(1);
  const where = await marker.boundingBox();

  await host(page).locator('.bar [data-act="browse"]').click();
  await expect(host(page).locator(".panel")).toHaveCount(0);
  await expect(marker).toHaveCount(0);

  // Nothing of Annot's is on top of the page where that marker was, and
  // pressing there is the page's own press and nothing else.
  const mid = { x: where.x + where.width / 2, y: where.y + where.height / 2 };
  const before = await page.evaluate(() => window.__hits);
  await page.mouse.click(mid.x, mid.y);
  await page.waitForTimeout(300);
  expect(await page.evaluate(() => window.__hits)).toBeGreaterThan(before);
  await expect(host(page).locator(".card")).toHaveCount(0);

  // And they come back with the mode, because the mode is what carries them.
  await host(page).locator('.bar [data-act="feedback"]').click();
  await expect(host(page).locator(".panel")).toHaveCount(1);
  await expect(marker).toHaveCount(1);
});
