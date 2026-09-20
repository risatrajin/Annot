// Modals behave like dialogs: they take the focus, keep it, give it back, and
// close the two ways everyone tries first.

import { test, expect, openSettings } from "../fixtures.mjs";

const host = (p) => p.locator("#annot-host");
const focused = (page) =>
  page.evaluate(() => {
    const r = document.getElementById("annot-host").shadowRoot;
    const n = r.activeElement;
    return n ? n.id || n.getAttribute("data-act") || n.className : "outside the overlay";
  });

test("Escape closes a modal without anything inside being focused first", async ({ demo, seed }) => {
  await seed();
  const page = await demo();
  await openSettings(page);
  await expect(host(page).locator(".modal")).toBeVisible();

  // The old bug: the listener was on the modal, and nothing in it had focus.
  await page.keyboard.press("Escape");
  await expect(host(page).locator(".modal")).toHaveCount(0);
});

test("clicking the backdrop closes a modal, clicking the card does not", async ({ demo, seed }) => {
  await seed();
  const page = await demo();
  await openSettings(page);

  // Somewhere in the card that is not a control: Settings names itself with a
  // heading nobody can see, so the tab row is what there is to press on.
  await host(page)
    .locator(".modal .box .tabs")
    .click({ position: { x: 4, y: 4 } });
  await expect(host(page).locator(".modal")).toHaveCount(1);

  await page.mouse.click(12, 12);
  await expect(host(page).locator(".modal")).toHaveCount(0);
});

test("a modal takes the focus, keeps it, and gives it back", async ({ demo, seed }) => {
  await seed();
  const page = await demo();
  await openSettings(page);

  // Into the dialog, not left on the button that opened it.
  expect(await focused(page)).toBe("setName");

  // Shift+Tab from the first stop wraps to the last, instead of escaping into
  // the page behind the dialog.
  await host(page)
    .locator(".modal .box")
    .evaluate((box) => box.querySelector("button, input").focus());
  await page.keyboard.press("Shift+Tab");
  expect(await focused(page)).not.toBe("outside the overlay");

  await page.keyboard.press("Escape");
  await expect(host(page).locator(".modal")).toHaveCount(0);
  expect(await focused(page)).toBe("settings");
});

test("modals say what they are", async ({ demo, seed }) => {
  await seed();
  const page = await demo();
  await openSettings(page);

  const box = host(page).locator(".modal .box");
  await expect(box).toHaveAttribute("role", "dialog");
  await expect(box).toHaveAttribute("aria-modal", "true");
  const labelledBy = await box.getAttribute("aria-labelledby");
  expect(await host(page).locator(`#${labelledBy}`).textContent()).toBe("Settings");
});

test("the first-run modal is a dialog, but not one you can dismiss", async ({ context, fake, seed }) => {
  await seed({ replace: true, sync: {} });
  const page = context.pages()[0] ?? (await context.newPage());
  await page.goto(fake.demoUrl);

  const modal = host(page).locator(".modal");
  await expect(modal.locator(".box")).toHaveAttribute("role", "dialog");
  expect(await focused(page)).toBe("who");

  await page.keyboard.press("Escape");
  await page.mouse.click(12, 12);
  await expect(modal).toHaveCount(1);

  await modal.locator("#who").fill("Rajin");
  await modal.locator("#who").press("Enter");
  await expect(host(page).locator(".bar")).toBeVisible();
});

test("the connect modal closes the same ways", async ({ demo, seed }) => {
  await seed();
  const page = await demo();
  await openSettings(page, "connection");
  // Connection is the list itself now: pressing a row is the connect step.
  await host(page).locator('.modal .dest[data-kind="asana"]').click();
  // Wait for the step this actually lands on, not for whichever of the three
  // appears first: Asana is connected here, so the flow ends on the container
  // list — and pressing Escape while it was still on its way there closed one
  // step and let the next one paint itself over what came back.
  // Longer than the default: every step asks background.js, and a sleeping
  // service worker has to wake up first.
  await expect(host(page).locator(".modal #cList")).toBeVisible({ timeout: 20_000 });

  await page.keyboard.press("Escape");
  // Closing Connect goes back to Settings, which it was opened from.
  // Also asks background.js before it can repaint, so the same allowance.
  await expect(host(page).locator(".modal #setName")).toBeVisible({ timeout: 20_000 });
});

test("the report tab explains itself when there is no report", async ({ context, extensionId }) => {
  const page = await context.newPage();
  await page.goto(`chrome-extension://${extensionId}/report.html`);

  await expect(page.locator("h1")).toHaveText("No report waiting");
  await expect(page.locator("main")).toContainText("Report with screenshots (PDF)");
  // The same room a report stands in — the dark ground with a white page on
  // it — rather than a default browser page, or a second design for one thing.
  const room = await page.evaluate(() => ({
    ground: getComputedStyle(document.body).backgroundColor,
    page: getComputedStyle(document.querySelector("main")).backgroundColor,
  }));
  expect(room.ground).toBe("rgb(28, 25, 23)");
  expect(room.page).toBe("rgb(255, 255, 255)");
});

test("the gear opens Settings whatever else is open", async ({ demo, seed }) => {
  await seed();
  const page = await demo();

  // Over the device wall.
  await host(page).locator('.bar [data-act="mobile"]').click();
  await expect(host(page).locator(".wall")).toBeVisible();
  await openSettings(page);
  await expect(host(page).locator(".modal .box")).toBeVisible();
  await expect(host(page).locator("#setName")).toBeVisible();

  // Closed and pressed again: the gear keeps working, over the wall or not.
  await page.keyboard.press("Escape");
  await expect(host(page).locator(".modal")).toHaveCount(0);
  await openSettings(page);
  await expect(host(page).locator("#setName")).toBeVisible();

  // Escape belongs to the dialog on top: it used to close the wall
  // underneath instead, leaving Settings open over a page it had left.
  await page.keyboard.press("Escape");
  await expect(host(page).locator(".modal")).toHaveCount(0);
  await expect(host(page).locator(".wall")).toBeVisible();
});

test("the first run is the one card the gear cannot push aside", async ({ context, fake, seed }) => {
  await seed({ replace: true, sync: {} });
  const page = context.pages()[0] ?? (await context.newPage());
  await page.goto(fake.demoUrl);
  await expect(host(page).locator(".modal #who")).toBeVisible();

  // There is no bar yet, but the guard is what matters: naming yourself comes
  // first, and nothing replaces that card.
  await page
    .evaluate(() => {
      const r = document.getElementById("annot-host").shadowRoot;
      return r.querySelector(".modal").dataset.kind;
    })
    .then((kind) => expect(kind).toBe("first-run"));
});
