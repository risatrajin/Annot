// The real-account harness, driven against the fakes.
//
// `npm run smoke` is the one run that uses somebody's own Asana, Notion,
// ClickUp and Google. It is the only thing that can say whether those APIs
// behave the way `destinations/*.js` believes — and it needs credentials,
// which nobody should have to hand out only to discover that the harness
// itself was broken.
//
// So the steps live in `test/smoke/flow.mjs` and this drives them here, on
// every run, against the fakes. What that leaves unproven is exactly the part
// that needs an account, and nothing else.

import { test, expect, PAT } from "../fixtures.mjs";
import { NOTION_SECRET, CLICKUP_TOKEN } from "../fake-tools.mjs";
import { connectWithToken, twoBatches, host } from "../smoke/flow.mjs";

const MARK = "Annot smoke, against the fake";

for (const [kind, token, name] of [
  ["asana", PAT, "Asana"],
  ["notion", NOTION_SECRET, "Notion"],
  ["clickup", CLICKUP_TOKEN, "ClickUp"],
]) {
  test(`the real-account harness runs end to end against ${name}'s fake`, async ({ demo, seed, worker }) => {
    // Nothing connected: connecting is half of what the harness does.
    await seed({ replace: true, sync: { me: { name: "Annot smoke test" } } });
    const page = await demo();

    const where = await connectWithToken(page, kind, token);
    expect(where.length).toBeGreaterThan(0);

    const landed = await twoBatches(page, worker, MARK);
    expect(landed).toHaveLength(2);
    // Both under one parent, which is what the second batch is there to show.
    await expect(host(page).locator(".panel .note-row.sent")).toHaveCount(2);
  });
}
