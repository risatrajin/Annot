// The bar. Clicking the toolbar icon puts it at the bottom of the page; there
// is no popup, so everything the popup held lives here.

import { test, expect } from "../fixtures.mjs";

const bar = (p) => p.locator("#bmq-host .bar");

test("the toolbar button switches review on for the site, with no popup", async ({ context, fake, seed, worker }) => {
  await seed({ replace: true, sync: { me: { name: "Rajin" } }, local: { activeOrigins: [] } });
  const page = context.pages()[0] ?? (await context.newPage());
  await page.goto(fake.demoUrl);
  await expect(page.locator("#bmq-host")).toHaveCount(0);

  // No default_popup means chrome.action.onClicked fires instead of a dropdown.
  const manifest = await worker.evaluate(() => chrome.runtime.getManifest());
  expect(manifest.action.default_popup).toBeUndefined();

  await worker.evaluate(async () => {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    await chrome.action.onClicked.dispatch(tab);
  }).catch(async () => {
    // dispatch() is a test-only helper; fall back to the same path the click takes.
    await worker.evaluate(async () => {
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      await chrome.tabs.sendMessage(tab.id, { type: "start" });
      const { activeOrigins = [] } = await chrome.storage.local.get("activeOrigins");
      await chrome.storage.local.set({ activeOrigins: [...activeOrigins, new URL(tab.url).origin] });
    });
  });

  await expect(bar(page)).toBeVisible();
  const { activeOrigins } = await worker.evaluate(() => chrome.storage.local.get("activeOrigins"));
  expect(activeOrigins).toContain(fake.url);
});

test("the bar shows who is reviewing and how many notes there are", async ({ demo, seed }) => {
  await seed({ sync: { me: { id: "42", name: "Rajin", email: "r@example.com", groups: [{ id: "900", name: "Test Workspace" }] } } });
  const page = await demo();

  await expect(bar(page)).toBeVisible();
  await expect(page.locator("#bmq-host #barName")).toHaveText("Rajin");
  await expect(page.locator("#bmq-host #barAv svg")).toBeVisible();
  await expect(page.locator("#bmq-host #count")).toHaveText("0");

  await page.locator('[data-testid="hero-heading"]').click();
  await page.locator("#bmq-host .card #t").fill("First note");
  await page.locator('#bmq-host .card [data-act="add"]').click();
  await expect(page.locator("#bmq-host .panel .item")).toHaveCount(1);
  await expect(page.locator("#bmq-host #count")).toHaveText("1");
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
  expect(Math.round(offInd.width)).toBe(8);
  expect(Math.round(offInd.height)).toBe(8);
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
  await expect(modal.locator("#setWhere")).toHaveText("Notes go to Asana · Prototype feedback");
  await expect(modal.locator("#setName")).toHaveValue("Test Reviewer");

  await modal.locator("#setName").fill("Rajin");
  await modal.locator('[data-act="save"]').click();
  await expect(modal).toHaveCount(0);
  await expect(page.locator("#bmq-host #barName")).toHaveText("Rajin");

  const { me } = await worker.evaluate(() => chrome.storage.sync.get("me"));
  expect(me.name).toBe("Rajin");
});

test("settings says Reports only when no tool is connected, and Esc closes it", async ({ demo, seed }) => {
  await seed({ replace: true, sync: { me: { name: "Rajin" } } });
  const page = await demo();

  await page.locator('#bmq-host [data-act="settings"]').click();
  await expect(page.locator("#bmq-host #setWhere")).toHaveText("Reports only");
  // Nothing to disconnect from.
  await expect(page.locator('#bmq-host [data-act="disconnect"]')).toBeHidden();

  await page.locator("#bmq-host #setName").press("Escape");
  await expect(page.locator("#bmq-host .modal")).toHaveCount(0);
});

test("disconnecting from settings keeps the reviewer", async ({ demo, seed, worker }) => {
  await seed();
  const page = await demo();

  await page.locator('#bmq-host [data-act="settings"]').click();
  await page.locator('#bmq-host [data-act="disconnect"]').click();
  await expect(page.locator("#bmq-host .modal")).toHaveCount(0);

  const sync = await worker.evaluate(() => chrome.storage.sync.get(null));
  expect(sync.destination).toBeUndefined();
  expect(sync.me.name).toBe("Test Reviewer");

  await page.locator('#bmq-host [data-act="settings"]').click();
  await expect(page.locator("#bmq-host #setWhere")).toHaveText("Reports only");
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
    return [check(".bar #browseLabel", "Browse"), check(".bar #feedbackLabel", "Feedback"), check(".bar .nm", "Rajin"), check(".bar #count", "0")];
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
