// Notes and settings written by every earlier Annot still have to load. Storage
// is the reviewer's own and nothing migrates it for them in bulk — a note
// written in August is opened in September by whatever ships that month, so
// each shape this project has ever written is seeded here and walked.

import { test, expect } from "../fixtures.mjs";

const host = (p) => p.locator("#annot-host");

/**
 * The note as each build wrote it, oldest first. Only the fields that build
 * actually had: the point is what is *missing*, so nothing here may be padded
 * out with a later one.
 */
const SHAPES = (url) => {
  const base = (title) => ({
    id: "n-" + title.toLowerCase().replace(/\W+/g, "-"),
    title,
    desc: "Written by that build.",
    labels: ["Bug"],
    element: "Heading",
    selector: '[data-testid="hero-heading"]',
    rel_x: 0.5,
    rel_y: 0.5,
    abs_x: 40,
    abs_y: 40,
    screenshot: null,
    meta: { browser: "Chrome/1", viewport: "1280x720" },
    page_url: url,
    page_title: "Acme",
    author_name: "Rajin",
    created: Date.now() - 9e5,
    sent: null,
  });
  return [
    // 3c59934 — the first shape. Everything after labels[] arrived later.
    base("First shape"),
    // a100d63 — priority and the resolve fields.
    { ...base("With priority"), priority: "must", resolved: false, resolvedBy: null, resolvedAt: null },
    // efbbd58 — a second screenshot taken later.
    {
      ...base("With a retake"),
      priority: null,
      resolved: true,
      resolvedBy: "Someone",
      resolvedAt: Date.now() - 8e5,
      after: null,
      afterAt: null,
    },
    // 289a72b — when it was last edited.
    { ...base("With an edit"), priority: "nice", resolved: false, edited: Date.now() - 7e5 },
    // 554e3bc — the device it was written on.
    { ...base("Written on a phone"), priority: null, resolved: false, device: "iPhone 17 Pro" },
    // 1435ab6 — a pasted picture, and a per-note crop that was taken back out
    // again when the crop became one setting. A note still carries it.
    { ...base("With a pasted picture"), ref: null, crop: "screen", device: null, priority: null, resolved: false },
    // aef40b1 — the box the element had, so copies of a screen can be told
    // apart, plus the wording it was anchored by.
    {
      ...base("With an anchor"),
      priority: null,
      resolved: false,
      abs_w: 220,
      abs_h: 40,
      tag: "H1",
      anchorText: "Ship faster",
    },
    // 0238df9 — the build it was written against.
    { ...base("With a version"), priority: null, resolved: false, version: "v3", abs_w: 220, abs_h: 40 },
    // ffbb5b5 — resolving comes out. This is today's shape.
    {
      ...base("Today's shape"),
      ref: null,
      device: null,
      priority: "should",
      version: "v4",
      tag: "H1",
      anchorText: "Ship faster",
      abs_w: 220,
      abs_h: 40,
      after: null,
    },
  ];
};

test("a note from every shape this project has written still loads", async ({ demo, seed, fake }) => {
  const url = `${fake.url}/demo/index.html`;
  const shapes = SHAPES(url);
  await seed({ local: { [`notes:${fake.url}`]: shapes } });
  const page = await demo();

  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
  });

  await host(page).locator('.bar [data-act="feedback"]').click();
  const rows = host(page).locator(".panel .note-row");
  await expect(rows).toHaveCount(shapes.length);
  await expect(host(page).locator(".panel .note-row .t")).toHaveText(shapes.map((n) => n.title));

  // They were all written on the same heading, so they are drawn as the one
  // marker that says how many — which is itself the proof that every shape
  // was anchored, not skipped. All but the one written on a phone: a note
  // written on a device is marked on that device and on nothing else.
  const onPage = shapes.filter((n) => !n.device);
  await expect(host(page).locator(".marker.many")).toHaveText(String(onPage.length));
  // And it is that one that is missing, not some other.
  await expect(host(page).locator(".marker.many")).not.toHaveAttribute("title", /Written on a phone/);
  for (let i = 0; i < shapes.length; i++) {
    await rows.nth(i).locator(".open").click();
    await expect(host(page).locator(".card h4")).toHaveText(shapes[i].title);
    await host(page).locator('.card [data-act="close"]').click();
  }

  // And the report renders every one of them.
  const tab = page.context().waitForEvent("page");
  await host(page).locator('.panel [data-act="report"]').click();
  const report = await tab;
  await report.waitForLoadState();
  await expect(report.locator("section.note")).toHaveCount(shapes.length);

  expect(errors).toEqual([]);
});

test("a note an older build labelled is still labelled, and can be relabelled", async ({
  demo,
  seed,
  fake,
  worker,
}) => {
  const url = `${fake.url}/demo/index.html`;
  await seed({ local: { [`notes:${fake.url}`]: [SHAPES(url)[0]] } });
  const page = await demo();
  await host(page).locator('.bar [data-act="feedback"]').click();

  // The first shape has labels[], so its tile is the one Bug gave it.
  await expect(host(page).locator(".panel .note-row .tile img")).toHaveCount(1);
  await host(page).locator(".panel .note-row .tile").click();
  await expect(host(page).locator('.pmenu [data-l="Bug"]')).toHaveAttribute("aria-checked", "true");
  await host(page).locator('.pmenu [data-l="Idea"]').click();

  const saved = await worker.evaluate(() =>
    chrome.storage.local.get(null).then((all) => all[Object.keys(all).find((k) => k.startsWith("notes:"))]),
  );
  expect(saved[0].labels).toEqual(["Bug", "Idea"]);
  // Writing to it does not invent the fields that build never had.
  expect("priority" in saved[0]).toBe(false);
  expect("version" in saved[0]).toBe(false);
});

// The credential shapes — 0.1.0's bare sync.token and 0.2.0's sync.auth — are
// walked in auth.spec.mjs, which owns connecting and reconnecting. One owner
// per behaviour: two places asserting the same migration is two places to
// forget when it changes.

test("preferences an older build wrote are read, and the ones it dropped ignored", async ({ demo, seed, bg }) => {
  await seed({
    sync: {
      // 0.3.0 offered Chrome's own on-device model as a third mode.
      prefs: { writing: { mode: "builtin", provider: "anthropic" }, speech: { lang: "en-GB" } },
      // A build before Settings existed kept this, and nothing reads it now.
      onboarding: { done: true, step: 3 },
    },
  });
  await demo();
  const settings = await bg({ type: "settings" });
  // "builtin" is not a mode any more, and an unknown one must not leave
  // writing help switched on with nothing behind it.
  expect(settings.prefs.writing.mode).toBe("off");
  expect(settings.prefs.writing.hasKey).toBe(false);
  expect("key" in settings.prefs.writing).toBe(false);
  // A recogniser build's language is not a shortcut, and is not read as one.
  expect(settings.prefs.speech.shortcut ?? "").toBe("");
});
