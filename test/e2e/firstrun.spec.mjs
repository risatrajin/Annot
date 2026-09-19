// The whole first run: one modal on the page the reviewer is already looking at.

import { test, expect } from "../fixtures.mjs";

const host = (p) => p.locator("#annot-host");

test("the first review asks who is reviewing, and saves it", async ({ context, fake, seed, worker }) => {
  await seed({ replace: true, sync: {} });
  const page = context.pages()[0] ?? (await context.newPage());
  await page.goto(fake.demoUrl);
  await page.locator("#annot-host .modal").waitFor();

  const modal = host(page).locator(".modal");
  await expect(modal.locator("h2")).toHaveText("Who is reviewing?");
  await expect(modal.locator(".fine")).toHaveText("Annotations stay in this browser until you make a report.");

  // Nothing to press until there is a name to save.
  const start = modal.locator('[data-act="start"]');
  await expect(start).toHaveText("Start reviewing");
  await expect(start).toBeDisabled();

  await modal.locator("#who").fill("Ada");
  await expect(start).toBeEnabled();
  await start.click();

  await expect(modal).toHaveCount(0);
  await expect(host(page).locator(".bar")).toBeVisible();

  const { me } = await worker.evaluate(() => chrome.storage.sync.get("me"));
  expect(me).toEqual({ name: "Ada" });
});

test("Enter submits the name", async ({ context, fake, seed, worker }) => {
  await seed({ replace: true, sync: {} });
  const page = context.pages()[0] ?? (await context.newPage());
  await page.goto(fake.demoUrl);

  await host(page).locator("#who").fill("Grace");
  await host(page).locator("#who").press("Enter");

  await expect(host(page).locator(".modal")).toHaveCount(0);
  const { me } = await worker.evaluate(() => chrome.storage.sync.get("me"));
  expect(me).toEqual({ name: "Grace" });
});

test("the name is asked for once, ever", async ({ context, fake, seed }) => {
  await seed({ replace: true, sync: {} });
  const page = context.pages()[0] ?? (await context.newPage());
  await page.goto(fake.demoUrl);
  await host(page).locator("#who").fill("Ada");
  await host(page).locator("#who").press("Enter");
  await expect(host(page).locator(".modal")).toHaveCount(0);

  // Same site again, and a different one: no modal either time.
  await page.reload();
  await expect(host(page).locator(".bar")).toBeVisible();
  await expect(host(page).locator(".modal")).toHaveCount(0);

  await page.goto(`${fake.url}/demo/index.html?second=1`);
  await expect(host(page).locator(".bar")).toBeVisible();
  await expect(host(page).locator(".modal")).toHaveCount(0);
});

test("notes carry the name that was typed", async ({ context, fake, seed }) => {
  await seed({ replace: true, sync: {} });
  const page = context.pages()[0] ?? (await context.newPage());
  await page.goto(fake.demoUrl);
  await host(page).locator("#who").fill("Ada");
  await host(page).locator("#who").press("Enter");
  await expect(host(page).locator(".bar")).toBeVisible();

  await page.locator('[data-testid="hero-heading"]').click();
  await host(page).locator(".card #t").fill("Headline is too long");
  await host(page).locator('.card [data-act="add"]').click();
  await expect(host(page).locator(".panel .note-row")).toHaveCount(1);
  // The row carries the note's number, its device and its day; who wrote it
  // is on the note itself.
  await host(page).locator(".marker").first().click();
  await expect(host(page).locator(".card .d-who")).toContainText("Ada");
});

// A 2x2 PNG, so the crop has something real to work on.
const PNG =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAAF0lEQVQIW2P8z8Dwn4EIwDiqkL4hRZ0BAF8lB/1x0K6nAAAAAElFTkSuQmCC";

test("a picture can be chosen on the first run, and it survives the name", async ({ context, fake, seed, worker }) => {
  await seed({ replace: true, sync: {} });
  const page = context.pages()[0] ?? (await context.newPage());
  await page.goto(fake.demoUrl);
  const modal = host(page).locator(".modal");
  await modal.waitFor();

  // Until one is chosen, the avatar is the drawn one and there is nothing to
  // remove.
  await expect(modal.locator("#avPreview svg")).toBeVisible();
  await expect(modal.locator('[data-act="drop-avatar"]')).toBeHidden();

  await modal
    .locator("#whoFile")
    .setInputFiles({ name: "me.png", mimeType: "image/png", buffer: Buffer.from(PNG.split(",")[1], "base64") });
  await expect(modal.locator("#avPreview img")).toBeVisible();
  await expect(modal.locator('[data-act="drop-avatar"]')).toBeVisible();
  // Typing a name does not paint the drawn avatar back over it.
  await modal.locator("#who").fill("Ada");
  await expect(modal.locator("#avPreview img")).toBeVisible();

  await modal.locator('[data-act="start"]').click();
  await expect(host(page).locator(".bar")).toBeVisible();

  // Stored with the name, and on screen without a reload: `set-reviewer` used
  // to hand back the name alone, which took the picture off the overlay's copy
  // of `me` until the page was loaded again.
  const me = await worker.evaluate(() => chrome.storage.sync.get("me").then((r) => r.me));
  expect(me.name).toBe("Ada");
  expect(me.avatar.startsWith("data:image/")).toBe(true);

  await page.locator('[data-testid="hero-heading"]').click();
  await host(page).locator(".card #t").fill("Written by someone with a face");
  await host(page).locator('.card [data-act="add"]').click();
  await host(page).locator(".panel .note-row .open").click();
  await expect(host(page).locator(".card.detail .d-who .av img")).toBeVisible();
});

test("a picture chosen on the first run can be taken off again", async ({ context, fake, seed }) => {
  await seed({ replace: true, sync: {} });
  const page = context.pages()[0] ?? (await context.newPage());
  await page.goto(fake.demoUrl);
  const modal = host(page).locator(".modal");
  await modal.waitFor();

  await modal
    .locator("#whoFile")
    .setInputFiles({ name: "me.png", mimeType: "image/png", buffer: Buffer.from(PNG.split(",")[1], "base64") });
  await expect(modal.locator("#avPreview img")).toBeVisible();
  await modal.locator('[data-act="drop-avatar"]').click();
  await expect(modal.locator("#avPreview svg")).toBeVisible();
  await expect(modal.locator('[data-act="drop-avatar"]')).toBeHidden();
});

test("the first run is one column down the middle", async ({ context, fake, seed }) => {
  await seed({ replace: true, sync: {} });
  const page = context.pages()[0] ?? (await context.newPage());
  await page.goto(fake.demoUrl);
  const modal = host(page).locator(".modal");
  await modal.waitFor();

  // It was a heading over a grey strip with the avatar on the left, its own
  // caption beside it, and an Upload button next to that: three places to
  // look for one thing. The camera sits on the picture it changes, which is
  // what Settings already does for exactly this.
  await expect(modal.locator('[data-act="pick"].shoot')).toBeVisible();
  await expect(modal.locator(".preview")).toHaveCount(0);
  await expect(modal.locator(".box")).not.toContainText("Upload a picture");

  const laid = await page.evaluate(() => {
    const r = document.getElementById("annot-host").shadowRoot;
    const mid = (s) => {
      const b = r.querySelector(s).getBoundingClientRect();
      return Math.round(b.x + b.width / 2);
    };
    const box = r.querySelector(".modal .box").getBoundingClientRect();
    const face = r.querySelector(".modal .face").getBoundingClientRect();
    const field = r.querySelector(".modal #who").getBoundingClientRect();
    return {
      centre: Math.round(box.x + box.width / 2),
      face: mid(".modal .face"),
      heading: mid(".modal h2"),
      field: mid(".modal #who"),
      button: mid('.modal [data-act="start"]'),
      // The name is under the picture, not beside it.
      nameBelow: field.top > face.bottom,
      heads: parseFloat(getComputedStyle(r.querySelector(".modal h2")).fontSize),
    };
  });
  for (const part of ["face", "heading", "field", "button"]) {
    expect(Math.abs(laid[part] - laid.centre), `${part} is off centre`).toBeLessThanOrEqual(1);
  }
  expect(laid.nameBelow, "the name is not under the picture").toBe(true);
  // Smaller than the 24px every other card's heading is.
  expect(laid.heads).toBeLessThan(24);
});
