// Auth: OAuth with PKCE as the default path, personal access token as the
// fallback, and what happens when an access token goes stale.

import { test, expect, PAT, OAUTH_CLIENT_ID } from "../fixtures.mjs";

const stored = (page) => page.evaluate(() => chrome.storage.sync.get(null));
const authOf = async (page) => (await stored(page)).destination?.auth;

/** A destination chosen but not yet connected, which is where connect starts. */
const chosen = (kind = "asana") => ({
  replace: true,
  sync: { destination: { kind, auth: null, container: null } },
  local: { activeOrigins: [] },
});

test("connect with Asana OAuth, using PKCE", async ({ fake, seed, bg, worker }) => {
  await seed(chosen());

  const r = await bg({ type: "connect", method: "oauth" });
  expect(r.ok).toBe(true);
  expect(r.me.name).toBe("Test Reviewer");
  const popup = { evaluate: (fn) => worker.evaluate(fn) };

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
  expect(auth.method).toBe("oauth");
  expect(auth.refresh_token).toBeTruthy();
  expect(auth.expires_at).toBeGreaterThan(Date.now());
});

test("an expired access token is refreshed before the next call", async ({ fake, seed, bg, worker }) => {
  await seed(chosen());

  fake.state.accessTokenTtl = 1; // Asana hands back a token that is already stale
  expect((await bg({ type: "connect", method: "oauth" })).ok).toBe(true);
  const popup = { evaluate: (fn) => worker.evaluate(fn) };

  const before = await authOf(popup);
  fake.state.calls.length = 0;

  // Any call now has to refresh first.
  const containers = await bg({ type: "containers" });
  expect(containers.ok).toBe(true);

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
  await seed(chosen());
  expect((await bg({ type: "connect", method: "oauth" })).ok).toBe(true);

  // Kill the access token server-side without telling the extension.
  const auth = await worker.evaluate(() => chrome.storage.sync.get("destination").then((r) => r.destination.auth));
  fake.state.tokens.delete(auth.token);
  fake.state.calls.length = 0;

  const containers = await bg({ type: "containers" });
  expect(containers.ok).toBe(true);
  expect(containers.containers).toHaveLength(2);

  expect(fake.state.calls.map((c) => c.path.split("?")[0])).toContain("/-/oauth_token");
  const workspaceCalls = fake.state.calls.filter((c) => c.path.startsWith("/workspaces"));
  expect(workspaceCalls[0].status).toBe(401);
  expect(workspaceCalls.at(-1).status).toBe(200);
});

test("a dead refresh token disconnects with an instruction, not a stack trace", async ({ seed, worker, bg }) => {
  await seed({
    replace: true,
    sync: {
      destination: {
        kind: "asana",
        auth: {
          method: "oauth",
          token: "stale",
          refresh_token: "not-a-real-refresh-token",
          expires_at: Date.now() - 1000,
        },
        container: { id: "700", name: "Prototype feedback", group: { id: "900", name: "Test Workspace" } },
      },
      me: { id: "42", name: "Test Reviewer", groups: [{ id: "900", name: "Test Workspace" }] },
    },
  });

  const r = await bg({ type: "containers" });
  expect(r.ok).toBe(false);
  // It says where to fix it. There is no popup to send anyone to.
  expect(r.error).toBe("Your Asana sign-in expired. Connect again in Settings → Destinations.");

  // The credential is gone but the chosen destination is remembered, so
  // Settings asks for a sign-in rather than starting from scratch. The
  // reviewer's name outlives the tool: reports are still signed with it.
  const sync = await worker.evaluate(() => chrome.storage.sync.get(null));
  expect(sync.destination).toEqual({ kind: "asana", auth: null, container: null });
  expect(sync.me).toEqual({ name: "Test Reviewer" });
});

test("a 0.1.0 personal access token in storage still works", async ({ seed, worker, bg }) => {
  // Old installs kept a bare string under "token", with the project alongside.
  await seed({
    replace: true,
    sync: {
      token: PAT,
      me: { gid: "42", name: "Test Reviewer" },
      workspace: "900",
      workspaces: [{ gid: "900", name: "Test Workspace" }],
      project: "700",
      projectName: "Prototype feedback",
    },
  });

  const r = await bg({ type: "containers" });
  expect(r.ok).toBe(true);
  expect(r.containers).toHaveLength(2);

  const sync = await worker.evaluate(() => chrome.storage.sync.get(null));
  expect(sync.destination).toEqual({
    kind: "asana",
    auth: { method: "pat", token: PAT },
    container: { id: "700", name: "Prototype feedback", group: { id: "900", name: "" } },
  });
  expect(sync.token).toBeUndefined();
  expect(sync.project).toBeUndefined();
  expect(sync.me.groups).toEqual([{ id: "900", name: "Test Workspace" }]);
});

test("a 0.2.0 sync.auth in storage is migrated too", async ({ seed, worker, bg }) => {
  await seed({
    replace: true,
    sync: {
      auth: { kind: "pat", token: PAT },
      me: { gid: "42", name: "Test Reviewer" },
      workspace: "900",
      workspaces: [{ gid: "900", name: "Test Workspace" }],
      project: "700",
      projectName: "Prototype feedback",
    },
  });

  expect((await bg({ type: "containers" })).ok).toBe(true);
  const sync = await worker.evaluate(() => chrome.storage.sync.get(null));
  expect(sync.destination.kind).toBe("asana");
  expect(sync.destination.auth).toEqual({ method: "pat", token: PAT });
  expect(sync.auth).toBeUndefined();
});

test("disconnect revokes the OAuth token and forgets the destination", async ({ fake, seed, worker, bg }) => {
  await seed(chosen());
  await bg({ type: "connect", method: "oauth" });
  const auth = await worker.evaluate(() => chrome.storage.sync.get("destination").then((r) => r.destination.auth));

  await bg({ type: "disconnect" });

  const revoke = fake.state.calls.find((c) => c.path === "/-/oauth_revoke");
  expect(revoke.form.token).toBe(auth.token);
  const sync = await worker.evaluate(() => chrome.storage.sync.get(null));
  expect(sync.destination).toBeUndefined();
});

test("settings never hands the credential out of background.js", async ({ seed, bg }) => {
  await seed();
  const s = await bg({ type: "settings" });
  expect(s.connected).toBe(true);
  expect(s.kind).toBe("asana");
  expect(s.authMethod).toBe("pat");
  expect(JSON.stringify(s)).not.toContain(PAT);
});
