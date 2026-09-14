// One test per destination, against the real API, with the reviewer's own
// credential. Each one is skipped unless its credential is in the environment,
// so a run with one token set proves one destination and says nothing about
// the other three.
//
// What each proves, in the order the core does it: connect, list the places
// notes can land, find or create the parent, create an item, put a tag on it,
// attach the picture. Then it sends a *second* batch into the same place,
// which is the one thing a fake cannot be trusted on.
//
// The steps themselves are in `flow.mjs`, and `test/e2e/smoke.spec.mjs` drives
// the same ones against the fakes on every `npm test` — so a failure here is a
// failure of the API or the adapter, never of this harness.

import { test, MARK } from "./fixtures.mjs";
import { connectWithToken, connectWithOAuth, twoBatches } from "./flow.mjs";

const cases = [
  { kind: "asana", name: "Asana", env: "ASANA_PAT" },
  { kind: "notion", name: "Notion", env: "NOTION_SECRET" },
  { kind: "clickup", name: "ClickUp", env: "CLICKUP_TOKEN" },
];

for (const { kind, name, env } of cases) {
  test(`${name}, for real`, async ({ ready, demo, worker }, testInfo) => {
    test.skip(!process.env[env], `${env} is not set — see docs/SMOKE.md`);
    testInfo.setTimeout(300_000);
    await ready();
    const page = await demo();

    const where = await connectWithToken(page, kind, process.env[env]);
    console.log(`  ${name}: connected, notes land in “${where}”`);

    const [first, second] = await twoBatches(page, worker, MARK);
    console.log(`  ${name}: ${first}`);
    console.log(`  ${name}: ${second}`);
    console.log(`  ${name}: both under one parent — look for “Prototype review: 127.0.0.1” and delete it when done`);
  });
}

test("Google Docs, for real", async ({ ready, demo, worker }, testInfo) => {
  test.skip(!process.env.GOOGLE_OAUTH_CLIENT_ID, "GOOGLE_OAUTH_CLIENT_ID is not set — see docs/SMOKE.md");
  test.skip(process.env.HEADLESS === "1", "Google has no token path: the sign-in needs a window");
  testInfo.setTimeout(420_000);
  await ready();
  const page = await demo();

  console.log("\n  → Sign in to Google in the window that just opened. Waiting up to three minutes.\n");
  const where = await connectWithOAuth(page, "gdocs");
  console.log(`  Google Docs: connected, the document lands in “${where}”`);

  // A document is the case with no id to store: the entry is found again by
  // its own heading and the `Annot ref:` line inside it, and the second batch
  // has to append to the same document rather than start another.
  const urls = await twoBatches(page, worker, MARK);
  console.log(`  Google Docs: ${urls[0]}`);
  console.log("  Google Docs: one document, two headings — delete it from Drive when done");
});
