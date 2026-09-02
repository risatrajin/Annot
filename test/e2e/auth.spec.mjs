// Auth: OAuth with PKCE as the default path, personal access token as the
// fallback, and what happens when an access token goes stale.

import { test, expect, PAT, OAUTH_CLIENT_ID } from "../fixtures.mjs";

const authOf = (popupOrWorker) => popupOrWorker.evaluate(() => chrome.storage.sync.get("auth").then((r) => r.auth));

test("connect with Asana OAuth, using PKCE", async ({ context, fake, seed, openPopup }) => {
  await seed({ replace: true, sync: {}, local: { activeOrigins: [] } });
  const page = context.pages()[0] ?? (await context.newPage());
  await page.goto(fake.demoUrl);

  const popup = await openPopup();
  await popup.locator("#oauthBtn").click();

  await expect(popup.locator("#ready")).toBeVisible();
  await expect(popup.locator("#name")).toHaveText("Test Reviewer");
  await expect(popup.locator("#how")).toContainText("Asana sign-in");

  // The authorize request asked for a code with an S256 challenge...
  const authorize = fake.state.calls.find((c) => c.path === "/-/oauth_authorize");
  expect(authorize.query.client_id).toBe(OAUTH_CLIENT_ID);
  expect(authorize.query.response_type).toBe("code");
  expect(authorize.query.code_challenge_method).toBe("S256");
  expect(authorize.query.code_challenge).toMatch(/^[\w-]{43}$/);
  expect(authorize.query.state).toBeTruthy();
  expect(authorize.query.redirect_uri).toMatch(/^https:\/\/[a-z]+\.chromiumapp\.org\//);

  // ...and the exchange proved it with the verifier. The fake rejects it otherwise.
  const exchange = fake.state.calls.find((c) => c.path === "/-/oauth_token");
  expect(exchange.form.grant_type).toBe("authorization_code");
  expect(exchange.form.code_verifier).toBe("<present>");

  const auth = await authOf(popup);
  expect(auth.kind).toBe("oauth");
  expect(auth.refresh_token).toBeTruthy();
  expect(auth.expires_at).toBeGreaterThan(Date.now());
});

test("an expired access token is refreshed before the next call", async ({ context, fake, seed, bg, openPopup }) => {
  await seed({ replace: true, sync: {}, local: { activeOrigins: [] } });
  const page = context.pages()[0] ?? (await context.newPage());
  await page.goto(fake.demoUrl);

  fake.state.accessTokenTtl = 1; // Asana hands back a token that is already stale
  const popup = await openPopup();
  await popup.locator("#oauthBtn").click();
  await expect(popup.locator("#ready")).toBeVisible();

  const before = await authOf(popup);
  fake.state.calls.length = 0;

  // Any Asana call now has to refresh first.
  const projects = await bg({ type: "projects", workspace: "900" });
  expect(projects.ok).toBe(true);

  const refresh = fake.state.calls.find((c) => c.path === "/-/oauth_token");
  expect(refresh.form.grant_type).toBe("refresh_token");

  const after = await authOf(popup);
  expect(after.token).not.toBe(before.token);
  expect(after.refresh_token).toBe(before.refresh_token);

  // The project call went out with the new token, not the dead one.
  const rest = fake.state.calls.filter((c) => c.path.startsWith("/workspaces"));
  expect(rest.length).toBeGreaterThan(0);
  for (const c of rest) expect(c.token).toBe(after.token);
});

test("a 401 mid-session refreshes once and retries", async ({ fake, seed, worker, bg }) => {
  // A token Asana has already forgotten, but whose refresh token still works.
  await seed({ replace: true, sync: {} });
  const oauth = await bg({ type: "connect-oauth" });
  expect(oauth.ok).toBe(true);

  // Kill the access token server-side without telling the extension.
  const auth = await worker.evaluate(() => chrome.storage.sync.get("auth").then((r) => r.auth));
  fake.state.tokens.delete(auth.token);
  fake.state.calls.length = 0;

  const projects = await bg({ type: "projects", workspace: "900" });
  expect(projects.ok).toBe(true);
  expect(projects.projects).toHaveLength(2);

  const paths = fake.state.calls.map((c) => c.path.split("?")[0]);
  expect(paths).toContain("/-/oauth_token");
  // First attempt 401s, refresh, second attempt succeeds.
  const workspaceCalls = fake.state.calls.filter((c) => c.path.startsWith("/workspaces"));
  expect(workspaceCalls[0].status).toBe(401);
  expect(workspaceCalls.at(-1).status).toBe(200);
});

test("a dead refresh token disconnects with an instruction, not a stack trace", async ({ fake, seed, worker, bg }) => {
  await seed({
    replace: true,
    sync: {
      auth: { kind: "oauth", token: "stale", refresh_token: "not-a-real-refresh-token", expires_at: Date.now() - 1000 },
      me: { gid: "42", name: "Test Reviewer" },
      workspace: "900",
      project: "700",
    },
  });

  const r = await bg({ type: "projects", workspace: "900" });
  expect(r.ok).toBe(false);
  expect(r.error).toContain("connect again");

  const sync = await worker.evaluate(() => chrome.storage.sync.get(null));
  expect(sync.auth).toBeUndefined();
  expect(sync.me).toBeUndefined();
});

test("a 0.1.0 personal access token in storage still works", async ({ fake, seed, worker, bg }) => {
  // Old installs kept a bare string under "token".
  await seed({ replace: true, sync: { token: PAT, me: { gid: "42", name: "Test Reviewer" }, workspace: "900" } });

  const r = await bg({ type: "projects", workspace: "900" });
  expect(r.ok).toBe(true);
  expect(r.projects).toHaveLength(2);

  const sync = await worker.evaluate(() => chrome.storage.sync.get(null));
  expect(sync.auth).toEqual({ kind: "pat", token: PAT });
  expect(sync.token).toBeUndefined();
});

test("disconnect revokes the OAuth token with Asana", async ({ fake, seed, worker, bg }) => {
  await seed({ replace: true, sync: {} });
  await bg({ type: "connect-oauth" });
  const auth = await worker.evaluate(() => chrome.storage.sync.get("auth").then((r) => r.auth));

  await bg({ type: "disconnect" });

  const revoke = fake.state.calls.find((c) => c.path === "/-/oauth_revoke");
  expect(revoke.form.token).toBe(auth.token);
  const sync = await worker.evaluate(() => chrome.storage.sync.get(null));
  expect(sync.auth).toBeUndefined();
});

test("settings never hands the credential out of background.js", async ({ seed, bg }) => {
  await seed();
  const s = await bg({ type: "settings" });
  expect(s.connected).toBe(true);
  expect(s.authKind).toBe("pat");
  expect(JSON.stringify(s)).not.toContain(PAT);
});
