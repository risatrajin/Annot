// The bar. Clicking the toolbar icon puts it at the bottom of the page; there
// is no popup, so everything the popup held lives here.

import { test, expect } from "../fixtures.mjs";

const bar = (p) => p.locator("#bmq-host .bar");

test("the toolbar button opens the bar, and closes it again", async ({ context, fake, seed, worker }) => {
  await seed({ replace: true, sync: { me: { name: "Rajin" } }, local: { activeOrigins: [] } });
  const page = context.pages()[0] ?? (await context.newPage());
  await page.goto(fake.demoUrl);
  await expect(page.locator("#bmq-host")).toHaveCount(0);

  // No default_popup means chrome.action.onClicked fires instead of a dropdown.
  const manifest = await worker.evaluate(() => chrome.runtime.getManifest());
  expect(manifest.action.default_popup).toBeUndefined();

  // The real handler, not a stand-in for it.
  const click = () => worker.evaluate(async () => {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    await self.BMQ.toggleReview(tab);
  });

  await click();
  await expect(page.locator("#bmq-host .bar")).toBeVisible();
  let stored = await worker.evaluate(() => chrome.storage.local.get("activeOrigins"));
  expect(stored.activeOrigins).toContain(fake.url);

  // Clicking it again closes it and forgets the site.
  await click();
  await expect(page.locator("#bmq-host")).toHaveCount(0);
  stored = await worker.evaluate(() => chrome.storage.local.get("activeOrigins"));
  expect(stored.activeOrigins).not.toContain(fake.url);

  // And a third click brings it back, so the two directions are symmetrical.
  await click();
  await expect(page.locator("#bmq-host .bar")).toBeVisible();
});

test("the bar shows who is reviewing and how many notes there are", async ({ demo, seed }) => {
  await seed({ sync: { me: { id: "42", name: "Rajin", email: "r@example.com", groups: [{ id: "900", name: "Test Workspace" }] } } });
  const page = await demo();

  await expect(bar(page)).toBeVisible();
  await expect(page.locator("#bmq-host #barName")).toHaveText("Rajin");
  await expect(page.locator("#bmq-host #barAv svg")).toBeVisible();
  await expect(page.locator('#bmq-host .bar [data-act="panel"]')).toBeVisible();

  await page.locator('[data-testid="hero-heading"]').click();
  await page.locator("#bmq-host .card #t").fill("First note");
  await page.locator('#bmq-host .card [data-act="add"]').click();
  await expect(page.locator("#bmq-host .panel .item")).toHaveCount(1);
});

test("Browse and Feedback switch review off and on", async ({ demo, seed }) => {
  await seed();
  const page = await demo();
  const sw = page.locator('#bmq-host [data-act="mode"]');

  // Feedback is the live state: hovering highlights.
  await expect(sw).toHaveAttribute("aria-checked", "true");
  await page.locator('[data-testid="hero-heading"]').hover();
  await expect(page.locator("#bmq-host .hover")).toBeVisible();

  await sw.click();
  await expect(sw).toHaveAttribute("aria-checked", "false");
  await page.locator("#hero-copy").hover();
  await expect(page.locator("#bmq-host .hover")).toBeHidden();

  // And clicking the page no longer opens a composer.
  await page.locator("#hero-copy").click();
  await expect(page.locator("#bmq-host .card")).toHaveCount(0);

  await sw.click();
  await expect(sw).toHaveAttribute("aria-checked", "true");
  await page.locator("#hero-copy").click();
  await expect(page.locator("#bmq-host .card")).toBeVisible();
});

test("the switch is the designed one: the knob travels and the indicator morphs", async ({ demo, seed }) => {
  await seed();
  const page = await demo();
  const sw = page.locator('#bmq-host [data-act="mode"]');
  // Measured inside the switch: hiding the count re-lays the bar out, so page
  // coordinates are not comparable between the two states.
  const box = async (sel) => {
    const [outer, inner] = await Promise.all([sw.boundingBox(), page.locator(`#bmq-host [data-act="mode"] ${sel}`).boundingBox()]);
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

test("the comment count opens the notes panel, and belongs to Feedback only", async ({ demo, seed }) => {
  await seed();
  const page = await demo();
  await expect(page.locator("#bmq-host .panel")).toHaveCount(0);
  await page.locator('#bmq-host [data-act="panel"]').click();
  await expect(page.locator("#bmq-host .panel")).toBeVisible();

  // Browse is the reading state: the count goes with the mode.
  await page.locator('#bmq-host [data-act="mode"]').click();
  await expect(page.locator("#bmq-host .bar")).toHaveAttribute("data-mode", "browse");
  await expect(page.locator('#bmq-host .bar [data-act="panel"]')).toBeHidden();

  await page.locator('#bmq-host [data-act="mode"]').click();
  await expect(page.locator('#bmq-host .bar [data-act="panel"]')).toBeVisible();
});

test("the gear opens settings: rename, and where notes go", async ({ demo, seed, worker }) => {
  await seed();
  const page = await demo();

  await page.locator('#bmq-host [data-act="settings"]').click();
  const modal = page.locator("#bmq-host .modal");
  await expect(modal.locator("h2")).toHaveText("Settings");
  await expect(modal.locator("#destWhere")).toContainText("Notes go to Asana · Prototype feedback");
  await expect(modal.locator("#setName")).toHaveValue("Test Reviewer");

  // The name saves as soon as the field is left; there is no Save button.
  await modal.locator("#setName").fill("Rajin");
  await modal.locator("#setName").blur();
  await expect(page.locator("#bmq-host #barName")).toHaveText("Rajin");

  const { me } = await worker.evaluate(() => chrome.storage.sync.get("me"));
  expect(me.name).toBe("Rajin");
});

test("settings says Reports only when no tool is connected, and Esc closes it", async ({ demo, seed }) => {
  await seed({ replace: true, sync: { me: { name: "Rajin" } } });
  const page = await demo();

  await page.locator('#bmq-host [data-act="settings"]').click();
  await expect(page.locator("#bmq-host #destWhere")).toHaveText("Reports only. Nothing is connected.");
  // Nothing to disconnect from.
  await expect(page.locator('#bmq-host .modal [data-act="disconnect"]')).toHaveCount(0);

  await page.locator("#bmq-host #setName").press("Escape");
  await expect(page.locator("#bmq-host .modal")).toHaveCount(0);
});

test("disconnecting from settings keeps the reviewer", async ({ demo, seed, worker }) => {
  await seed();
  const page = await demo();

  await page.locator('#bmq-host [data-act="settings"]').click();
  await page.locator('#bmq-host .modal [data-act="disconnect"]').click();

  // Disconnecting drops a credential, so it asks first — and Cancel means it.
  await expect(page.locator("#bmq-host .modal .discard")).toContainText("Disconnect Asana?");
  await page.locator('#bmq-host .modal .discard [data-act="stay"]').click();
  await expect(page.locator("#bmq-host #destWhere")).toContainText("Notes go to Asana");

  await page.locator('#bmq-host .modal [data-act="disconnect"]').click();
  await page.locator('#bmq-host .modal .discard [data-act="drop"]').click();
  await expect(page.locator("#bmq-host #destWhere")).toHaveText("Reports only. Nothing is connected.");

  const sync = await worker.evaluate(() => chrome.storage.sync.get(null));
  expect(sync.destination).toBeUndefined();
  expect(sync.me.name).toBe("Test Reviewer");
});

test("the bar is set in the bundled font, fetched from nobody", async ({ context, fake, seed }) => {
  await seed({ replace: true, sync: { me: { name: "Rajin" } } });
  const page = context.pages()[0] ?? (await context.newPage());

  const offsite = [];
  page.on("request", (r) => { if (!r.url().startsWith(fake.url) && !r.url().startsWith("chrome-extension://")) offsite.push(r.url()); });

  await page.goto(fake.demoUrl);
  await expect(page.locator("#bmq-host .bar")).toBeVisible();

  const font = await page.evaluate(async () => {
    await document.fonts.ready;
    const faces = [...document.fonts].filter((f) => f.family.includes("Plus Jakarta"));
    const name = document.getElementById("bmq-host").shadowRoot.querySelector(".bar .nm");
    return {
      subsets: faces.length,
      allLoaded: faces.every((f) => f.status === "loaded"),
      // Every face is served from the extension, never from Google.
      resolved: document.fonts.check('500 18px "BMQ Plus Jakarta Sans"'),
      used: getComputedStyle(name).fontFamily,
    };
  });

  expect(font.subsets).toBe(4);
  expect(font.allLoaded).toBe(true);
  expect(font.resolved).toBe(true);
  expect(font.used).toContain("BMQ Plus Jakarta Sans");
  expect(offsite).toEqual([]);
});

test("the bar's text is centred on its cap height, not its line box", async ({ demo, seed }) => {
  await seed({ sync: { me: { id: "42", name: "Rajin", email: "r@example.com", groups: [{ id: "900", name: "Test Workspace" }] } } });
  const page = await demo();
  await expect(page.locator("#bmq-host .bar")).toBeVisible();

  const aligned = await page.evaluate(async () => {
    await document.fonts.ready;
    const root = document.getElementById("bmq-host").shadowRoot;
    const sw = root.querySelector(".bar .sw").getBoundingClientRect();
    const centre = sw.top + sw.height / 2;

    // Plus Jakarta's ascent and descent are lopsided: centring the line box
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
    return [check(".bar #browseLabel", "Browse"), check(".bar #feedbackLabel", "Feedback"), check(".bar .nm", "Rajin")];
  });

  for (const el of aligned) {
    expect(el.trimmed).toBe("trim-both");
    expect(el.capBox).toBe(true);
    expect(el.offset).toBeLessThan(0.5);
  }
});

test("clicking the name edits it in place", async ({ demo, seed, worker }) => {
  await seed({ sync: { me: { id: "42", name: "Rajin", email: "r@example.com", groups: [{ id: "900", name: "Test Workspace" }] } } });
  const page = await demo();
  const host = page.locator("#bmq-host");

  await expect(host.locator("#barName")).toHaveText("Rajin");
  const avatarBefore = await host.locator("#barAv svg").innerHTML();

  await host.locator("#barName").click();
  const input = host.locator(".nm-edit");
  await expect(input).toBeFocused();
  await expect(input).toHaveValue("Rajin");

  // The avatar previews the new name while it is being typed.
  await input.fill("Ada Lovelace");
  expect(await host.locator("#barAv svg").innerHTML()).not.toBe(avatarBefore);

  // The field grows with the name: no scrolled-off first letter.
  const fits = await input.evaluate((el) => el.scrollWidth <= el.clientWidth + 1 && el.scrollLeft === 0);
  expect(fits).toBe(true);

  await input.press("Enter");
  await expect(host.locator(".nm-edit")).toHaveCount(0);
  await expect(host.locator("#barName")).toHaveText("Ada Lovelace");

  const { me } = await worker.evaluate(() => chrome.storage.sync.get("me"));
  expect(me.name).toBe("Ada Lovelace");
  // Renaming must not cost the rest of the identity.
  expect(me.email).toBe("r@example.com");
});

test("Escape abandons a rename, and clicking away keeps it", async ({ demo, seed, worker }) => {
  await seed({ sync: { me: { id: "42", name: "Rajin", email: "r@example.com", groups: [{ id: "900", name: "Test Workspace" }] } } });
  const page = await demo();
  const host = page.locator("#bmq-host");

  await host.locator("#barName").click();
  await host.locator(".nm-edit").fill("Someone else");
  await host.locator(".nm-edit").press("Escape");
  await expect(host.locator("#barName")).toHaveText("Rajin");
  await expect(host.locator("#barAv svg")).toHaveAttribute("aria-label", "Rajin");

  // Blur commits, the way an inline edit is expected to.
  await host.locator("#barName").click();
  await host.locator(".nm-edit").fill("Grace Hopper");
  await host.locator('.bar [data-act="panel"]').click();
  await expect(host.locator("#barName")).toHaveText("Grace Hopper");

  const { me } = await worker.evaluate(() => chrome.storage.sync.get("me"));
  expect(me.name).toBe("Grace Hopper");
});

test("an emptied name is refused rather than saved", async ({ demo, seed, worker }) => {
  await seed({ sync: { me: { id: "42", name: "Rajin", email: "r@example.com", groups: [{ id: "900", name: "Test Workspace" }] } } });
  const page = await demo();
  const host = page.locator("#bmq-host");

  await host.locator("#barName").click();
  await host.locator(".nm-edit").fill("   ");
  await host.locator(".nm-edit").press("Enter");

  await expect(host.locator("#barName")).toHaveText("Rajin");
  const { me } = await worker.evaluate(() => chrome.storage.sync.get("me"));
  expect(me.name).toBe("Rajin");
});

test("desktop and mobile switch the page width, and hover lifts the icons", async ({ demo, seed }) => {
  await seed();
  const page = await demo();
  const host = page.locator("#bmq-host");
  const desktop = host.locator('[data-act="desktop"]');
  const mobile = host.locator('[data-act="mobile"]');

  // Desktop is the state the page is already in.
  await expect(desktop).toHaveAttribute("aria-pressed", "true");
  await expect(mobile).toHaveAttribute("aria-pressed", "false");
  const full = await page.evaluate(() => document.documentElement.getBoundingClientRect().width);
  expect(full).toBeGreaterThan(700);

  await mobile.click();
  await expect(mobile).toHaveAttribute("aria-pressed", "true");
  await expect(desktop).toHaveAttribute("aria-pressed", "false");
  const narrow = await page.evaluate(() => document.documentElement.getBoundingClientRect().width);
  expect(Math.round(narrow)).toBe(393);
  // The page really reflowed, not just got a frame drawn round it.
  const heroWidth = await page.locator("#hero-copy").evaluate((el) => el.getBoundingClientRect().width);
  expect(heroWidth).toBeLessThan(393);

  await desktop.click();
  expect(await page.evaluate(() => document.documentElement.getBoundingClientRect().width)).toBe(full);
  expect(await page.evaluate(() => document.documentElement.className)).not.toContain("bmq-mobile");

  // The selected viewport is lime, the other is muted, and hover lifts it.
  // Colour is transitioned, so let it settle before reading it.
  const colour = async (l) => { await page.waitForTimeout(200); return l.evaluate((el) => getComputedStyle(el).color); };
  expect(await colour(desktop)).toBe("rgb(153, 255, 93)");
  expect(await colour(mobile)).toBe("rgb(133, 133, 133)");
  await mobile.hover();
  expect(await colour(mobile)).toBe("rgb(244, 244, 244)");
});

test("switching to mobile and back leaves the page as it was found", async ({ demo, seed, worker }) => {
  await seed();
  const page = await demo();
  const before = await page.evaluate(() => document.documentElement.getAttribute("style") || "");

  await page.locator('#bmq-host [data-act="mobile"]').click();
  expect(await page.evaluate(() => document.documentElement.className)).toContain("bmq-mobile");

  // Closing BMQ from the toolbar must undo it too, not leave the page narrow.
  await worker.evaluate(async () => {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    await self.BMQ.toggleReview(tab);
  });
  await expect(page.locator("#bmq-host")).toHaveCount(0);

  expect(await page.evaluate(() => document.documentElement.className)).not.toContain("bmq-mobile");
  expect(await page.evaluate(() => !!document.getElementById("bmq-viewport"))).toBe(false);
  expect(await page.evaluate(() => document.documentElement.getAttribute("style") || "")).toBe(before);
});

test("the bar is one union outline: round chips, r10 plates, necked joins", async ({ demo, seed }) => {
  await seed({ sync: { me: { id: "42", name: "Rajin", email: "r@example.com", groups: [{ id: "900", name: "Test Workspace" }] } } });
  const page = await demo();
  const host = page.locator("#bmq-host");
  const chain = host.locator(".chain");
  await expect(chain).toBeVisible();

  const read = () => page.evaluate(() => {
    const root = document.getElementById("bmq-host").shadowRoot;
    const svg = root.querySelector(".bar .chain");
    const radii = [...svg.querySelector("path").getAttribute("d").matchAll(/A ([\d.]+) /g)].map((m) => Number(m[1]));
    const plates = [...root.querySelectorAll(".bar .plate")].filter((p) => p.offsetWidth);
    const last = plates[plates.length - 1];
    return {
      chips: radii.filter((r) => r === 26).length,
      corners: radii.filter((r) => r === 10).length,
      necks: radii.filter((r) => r > 0 && r < 8).length,
      backgrounds: plates.map((p) => getComputedStyle(p).backgroundColor),
      width: Number(svg.getAttribute("width")),
      right: last.offsetLeft + last.offsetWidth,
      widths: plates.map((p) => p.offsetWidth),
    };
  });

  const feedback = await read();
  // The end chips are circles and the middle plates are r10 rectangles — not
  // pills, which is what makes the silhouette read as the file's union.
  expect(feedback.chips).toBe(4); // two discs, top and bottom
  expect(feedback.corners).toBe(12); // three plates, four corners each
  expect(feedback.necks).toBe(16); // four joins, a fillet each side, both edges
  for (const bg of feedback.backgrounds) expect(bg).toBe("rgba(0, 0, 0, 0)");
  expect(feedback.width).toBe(feedback.right);
  // Plate widths match the file: chip, name, tools, mode, chip.
  expect(feedback.widths).toEqual([52, 69, 130, 238, 52]);

  // The outline is measured, not fixed: a longer name stretches it.
  await host.locator("#barName").click();
  await host.locator(".nm-edit").fill("Margaret Hamilton");
  await host.locator(".nm-edit").press("Enter");
  await expect(host.locator("#barName")).toHaveText("Margaret Hamilton");
  const wider = await read();
  expect(wider.width).toBeGreaterThan(feedback.width);
  expect(wider.necks).toBe(16);

  // Browse drops the note chip, and a join goes with it.
  await host.locator('[data-act="mode"]').click();
  await expect(host.locator(".bar")).toHaveAttribute("data-mode", "browse");
  const browse = await read();
  expect(browse.width).toBeLessThan(wider.width);
  expect(browse.chips).toBe(2); // one disc left
  expect(browse.necks).toBe(12); // three joins
});

/** The token a real second instance reads out of storage before it claims. */
const claimToken = (worker) => worker.evaluate(() => chrome.storage.local.get("bmqClaim").then((r) => r.bmqClaim));

test("a second instance takes over instead of stacking a second bar", async ({ demo, seed, worker }) => {
  await seed();
  const page = await demo();
  await expect(page.locator("#bmq-host")).toHaveCount(1);
  const token = await claimToken(worker);

  // Reloading the extension, step by step: the running instance's world dies —
  // it stands down when the newcomer claims the page — but an overlay from an
  // instance that never got to clean up is still in the DOM.
  await page.evaluate((t) => {
    document.dispatchEvent(new CustomEvent("bmq:claim", { detail: t }));
    const orphan = document.createElement("div");
    orphan.id = "bmq-host";
    document.documentElement.appendChild(orphan);
  }, token);
  await expect(page.locator("#bmq-host")).toHaveCount(1);

  // The new instance mounts and sweeps it up, rather than adding a second bar.
  await worker.evaluate(async () => {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    await chrome.tabs.sendMessage(tab.id, { type: "start" });
  });
  await expect(page.locator("#bmq-host")).toHaveCount(1);
  await expect(page.locator("#bmq-host .bar")).toBeVisible();
});

test("two mounts at once still make one bar", async ({ context, seed, worker, fake }) => {
  await seed();
  const page = context.pages()[0] ?? (await context.newPage());
  // commit, not load: the content script is still mounting itself from
  // activeOrigins while the messages below arrive.
  await page.goto(fake.demoUrl, { waitUntil: "commit" });
  const tabId = await worker.evaluate(async (url) => (await chrome.tabs.query({})).find((t) => t.url?.startsWith(url)).id, fake.url);

  // What a click on the toolbar icon during page load sends.
  for (let i = 0; i < 6; i++) {
    await worker.evaluate((id) => chrome.tabs.sendMessage(id, { type: "start" }).catch(() => {}), tabId);
  }
  await page.locator("#bmq-host .bar").waitFor();
  await page.waitForTimeout(400);

  await expect(page.locator("#bmq-host")).toHaveCount(1);
  const bars = await page.evaluate(() => [...document.querySelectorAll("#bmq-host")]
    .reduce((n, h) => n + (h.shadowRoot?.querySelectorAll(".bar").length || 0), 0));
  expect(bars).toBe(1);
});

test("the claim event makes a live instance stand down", async ({ demo, seed, worker }) => {
  await seed();
  const page = await demo();
  await expect(page.locator("#bmq-host .bar")).toBeVisible();

  // The page shares this document, so an unsigned claim is one line of page
  // script — and it must do nothing at all.
  await page.evaluate(() => {
    document.dispatchEvent(new CustomEvent("bmq:claim"));
    document.dispatchEvent(new CustomEvent("bmq:claim", { detail: "guessed" }));
  });
  await expect(page.locator("#bmq-host .bar")).toBeVisible();

  // A newer instance announcing itself carries the token out of storage, which
  // the page cannot read: the running one lets go of the page, listeners and
  // all, not just hides.
  const token = await claimToken(worker);
  await page.evaluate((t) => document.dispatchEvent(new CustomEvent("bmq:claim", { detail: t })), token);
  await expect(page.locator("#bmq-host")).toHaveCount(0);

  // Its capturing click handler is gone too, so the page works again.
  await page.locator('[data-testid="hero-cta"]').click();
  const clicked = await page.evaluate(() => document.activeElement?.getAttribute("data-testid"));
  expect(clicked).toBe("hero-cta");
});

test("the outline lands on the pixel grid, and carries the union's shadows", async ({ demo, seed }) => {
  await seed({ sync: { me: { id: "42", name: "Rajin", email: "r@example.com", groups: [{ id: "900", name: "Test Workspace" }] } } });
  const page = await demo();
  await page.waitForTimeout(200);

  const crisp = await page.evaluate(() => {
    const root = document.getElementById("bmq-host").shadowRoot;
    const bar = root.querySelector(".bar");
    const svg = root.querySelector(".chain");
    const d = svg.querySelector("path").getAttribute("d");
    // The long horizontal edges — a plate's top and bottom. A fraction on one
    // of those is a grey fringe down the whole length of the bar. The notch
    // endpoints in between are curve junctions and are fractional by nature.
    const edges = [...d.matchAll(/L ([\d.]+) ([\d.]+)/g)]
      .map((m) => ({ x: Number(m[1]), y: Number(m[2]) }))
      .filter((c) => c.y === 0 || c.y === 52);
    return {
      barLeft: bar.getBoundingClientRect().left,
      edgeCount: edges.length,
      wholePixels: edges.every((c) => Number.isInteger(c.x)),
      shadow: getComputedStyle(svg).filter,
    };
  });

  // The bar centres on a whole pixel: half of an odd width would put every
  // edge in the overlay between two device pixels.
  expect(Number.isInteger(crisp.barLeft)).toBe(true);
  expect(crisp.edgeCount).toBeGreaterThan(0);
  expect(crisp.wholePixels).toBe(true);
  // Both shadows from the file's filter, not one and not none.
  expect(crisp.shadow).toContain("drop-shadow");
  expect(crisp.shadow.match(/drop-shadow/g)).toHaveLength(2);
});

test("the bar's plates carry no border of their own", async ({ demo, seed }) => {
  await seed();
  const page = await demo();
  await expect(page.locator("#bmq-host .bar")).toBeVisible();

  // The round plates were once class "chip", which is also the composer's
  // label pill — and that rule put a 1px #c9ccc6 border on every one of them.
  // The outline is the only thing that should draw an edge here.
  const edges = await page.evaluate(() =>
    [...document.getElementById("bmq-host").shadowRoot.querySelectorAll(".bar .plate")].map((p) => {
      const cs = getComputedStyle(p);
      return { border: cs.borderTopWidth, bg: cs.backgroundColor, shadow: cs.boxShadow };
    }));

  expect(edges.length).toBeGreaterThan(0);
  for (const e of edges) {
    expect(e.border).toBe("0px");
    expect(e.bg).toBe("rgba(0, 0, 0, 0)");
    expect(e.shadow).toBe("none");
  }
});

test("the notes chip carries the count", async ({ demo, seed }) => {
  await seed();
  const page = await demo();
  const badge = page.locator("#bmq-host #barCount");
  const chip = page.locator('#bmq-host .bar [data-act="panel"]');

  // Nothing to count yet, so nothing is shown.
  await expect(badge).toBeHidden();
  await expect(chip).toHaveAttribute("aria-label", "Notes, 0 notes");

  const add = async (target, title) => {
    await page.locator(target).click();
    await page.locator("#bmq-host .card #t").fill(title);
    await page.locator('#bmq-host .card [data-act="add"]').click();
  };
  await add('[data-testid="hero-heading"]', "One");
  await expect(badge).toHaveText("1");
  await expect(chip).toHaveAttribute("aria-label", "Notes, 1 note");
  await add("#pricing-copy", "Two");
  await expect(badge).toHaveText("2");

  // It follows the list down again.
  await page.locator('#bmq-host .panel [data-act="clear"]').click();
  await expect(badge).toBeHidden();
  await page.locator('#bmq-host .panel #hint [data-act="undo"]').click();
  await expect(badge).toHaveText("2");

  // The chip belongs to Feedback, and so does its count.
  await page.locator('#bmq-host .bar [data-act="mode"]').click();
  await expect(chip).toBeHidden();
});

test("mobile asks which phone, and remembers the answer", async ({ demo, seed, worker }) => {
  await seed();
  const page = await demo();
  const width = () => page.evaluate(() => document.documentElement.getBoundingClientRect().width);

  await page.locator('#bmq-host .bar [data-act="mobile"]').click();
  // It narrows the page straight away, and offers the widths over the bar.
  expect(Math.round(await width())).toBe(393);
  const picker = page.locator("#bmq-host .sizes");
  await expect(picker).toBeVisible();
  await expect(picker.locator(".size")).toHaveCount(10);
  await expect(picker.locator('.size[aria-pressed="true"] .nm')).toHaveText("iPhone 15");

  await picker.locator('.size[data-w="360"]').click();
  await expect(picker).toHaveCount(0);
  // The width follows a preference write, so let it land.
  await expect.poll(async () => Math.round(await width())).toBe(360);
  expect((await worker.evaluate(() => chrome.storage.sync.get("prefs"))).prefs.viewport.width).toBe(360);

  // Desktop puts the page back and takes the picker with it.
  await page.locator('#bmq-host .bar [data-act="desktop"]').click();
  expect(Math.round(await width())).toBe(1280);
  await expect(page.locator("#bmq-host .sizes")).toHaveCount(0);

  // And the answer is remembered for the next time.
  await page.locator('#bmq-host .bar [data-act="mobile"]').click();
  await expect.poll(async () => Math.round(await width())).toBe(360);
  await expect(page.locator('#bmq-host .sizes .size[aria-pressed="true"] .nm')).toHaveText("Galaxy S24");
});

test("a note says which width it was written at", async ({ demo, seed, worker }) => {
  await seed();
  const page = await demo();
  await page.locator('#bmq-host .bar [data-act="mobile"]').click();
  await page.locator('#bmq-host .sizes .size[data-w="440"]').click();
  await expect(page.locator("#bmq-host .fold .lab")).toContainText("iPhone 16 Pro Max");

  await page.locator('[data-testid="hero-heading"]').click();
  await page.locator("#bmq-host .card #t").fill("At the widest phone");
  await page.locator('#bmq-host .card [data-act="add"]').click();
  await expect(page.locator("#bmq-host .panel .item")).toHaveCount(1);

  const saved = await worker.evaluate(() => chrome.storage.local.get(null).then((all) => all[Object.keys(all).find((k) => k.startsWith("notes:"))]));
  expect(saved[0].meta.viewport).toContain("440x956");
  expect(saved[0].meta.viewport).toContain("iPhone 16 Pro Max");
  expect(saved[0].meta.viewport).toContain("mobile");
});

test("the picker closes on Escape and on a click elsewhere", async ({ demo, seed }) => {
  await seed();
  const page = await demo();
  const picker = page.locator("#bmq-host .sizes");

  await page.locator('#bmq-host .bar [data-act="mobile"]').click();
  await expect(picker).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(picker).toHaveCount(0);

  // Pressing mobile again while already there reopens it, rather than doing
  // nothing: it is where the widths live.
  await page.locator('#bmq-host .bar [data-act="mobile"]').click();
  await expect(picker).toBeVisible();
  await page.locator('[data-testid="hero-heading"]').click();
  await expect(picker).toHaveCount(0);
});

test("the height an extension cannot apply is drawn as the fold", async ({ demo, seed }) => {
  await seed();
  const page = await demo();
  const fold = page.locator("#bmq-host .fold");

  await expect(fold).toHaveCount(0);
  await page.locator('#bmq-host .bar [data-act="mobile"]').click();
  await page.locator('#bmq-host .sizes .size[data-w="375"]').click();

  // The window is the height it is; the device's height is a line on the page.
  await expect(fold).toHaveCount(1);
  await expect(fold.locator(".lab")).toHaveText("iPhone SE fold · 667px");
  const box = await fold.evaluate((n) => ({ top: n.style.top, width: n.style.width }));
  expect(box).toEqual({ top: "667px", width: "375px" });

  // The list says both numbers, and why only one of them is applied.
  await page.locator('#bmq-host .bar [data-act="mobile"]').click();
  await expect(page.locator('#bmq-host .sizes .size[data-w="375"] .px')).toHaveText("375 × 667");
  await expect(page.locator("#bmq-host .sizes-f")).toContainText("the height is drawn as the fold");
  await expect(page.locator('#bmq-host .sizes [data-act="wall"]')).toContainText("every screen");

  await page.locator('#bmq-host .bar [data-act="desktop"]').click();
  await expect(fold).toHaveCount(0);
});
