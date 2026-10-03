// The OAuth half of a destination adapter: PKCE, the authorization window, the
// token endpoint and renewal.
//
// This was written twice — once in asana.js and once in gdocs.js — and the two
// copies differed in twelve lines out of eighty: a scope, a client secret
// Google issues that is explicitly not one, two parameters without which
// Google sends no refresh token, and the name in the error. Everything that
// actually protects the exchange was identical, and security code that exists
// twice is security code where a fix can land in one copy.
//
// What stays in each adapter is what is that destination's own: which key its
// "no app registered" error is, and how it reads an error coming back from its
// own authorize endpoint — Asana signals an enterprise admin approval there,
// and Google has nothing of the kind.
//
// Nothing here is routed through `ctx.http`: a token endpoint is not an API
// call, and it is the one request that must not carry the credential being
// replaced.

/** Every word a reviewer reads out of this file. See `t` in content.js. */
const t = (key, ...subs) => {
  try {
    return chrome.i18n.getMessage(key, subs.length ? subs.map(String) : undefined) || key;
  } catch {
    // No runtime to ask: the suite imports these in Node to read what they
    // offer, and a key is what `t` falls back to everywhere else too.
    return key;
  }
};

export const b64url = (bytes) =>
  btoa(String.fromCharCode(...new Uint8Array(bytes)))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");

export const randomString = () => b64url(crypto.getRandomValues(new Uint8Array(32)));

/** A PKCE verifier and its S256 challenge. */
export async function pkcePair() {
  const verifier = randomString();
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier));
  return { verifier, challenge: b64url(digest) };
}

/** An error the UI can branch on without matching prose. */
export function coded(message, code) {
  const err = new Error(message);
  err.code = code;
  return err;
}

/**
 * The token endpoint. `config.oauthClientSecret`, where a destination has one,
 * is the "secret" an installed-app client is issued — which ships inside the
 * app and so is not one. PKCE is what actually protects this exchange. It is a
 * config field rather than a constant so the repo ships without it, and so no
 * adapter file ever holds a credential.
 */
export async function exchange(config, params) {
  const body = new URLSearchParams({ client_id: config.oauthClientId, ...params });
  if (config.oauthClientSecret) body.set("client_secret", config.oauthClientSecret);
  const res = await fetch(config.oauthTokenUrl, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded", Accept: "application/json" },
    body,
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(json.error_description || json.error || `${res.status} ${res.statusText}`);
    err.status = res.status;
    throw err;
  }
  return json;
}

/** What the core stores as `auth`, from whatever the token endpoint returned. */
export const fromTokens = (tokens, previous) => ({
  method: "oauth",
  token: tokens.access_token,
  refresh_token: tokens.refresh_token || previous?.refresh_token || null,
  expires_at: Date.now() + (Number(tokens.expires_in) || 3600) * 1000,
});

/**
 * The whole sign-in: open the window, check what came back, trade the code.
 *
 *   name     the destination's own name, for the one error that quotes it
 *   noApp    what to say when this build has no app registered
 *   noCode   what to say when the redirect came back without a code
 *   extra    authorize-URL parameters this destination needs
 *   onError  reads that destination's own authorize error, and may throw;
 *            returning lets the shared handling take it
 */
export async function oauthConnect(ctx, { name, noApp, noCode, extra = {}, onError }) {
  const config = ctx.config;
  if (!config.oauthClientId) throw new Error(noApp);
  const redirect_uri = chrome.identity.getRedirectURL();
  const { verifier, challenge } = await pkcePair();
  const state = randomString();
  const url = `${config.oauthAuthorizeUrl}?${new URLSearchParams({
    client_id: config.oauthClientId,
    redirect_uri,
    response_type: "code",
    state,
    code_challenge: challenge,
    code_challenge_method: "S256",
    ...extra,
  })}`;

  // Never shown: the overlay reads `code` and says its own thing. It is the
  // Error's message because an Error has to have one.
  const cancelled = () => coded(`${name} sign-in was closed before it finished.`, "cancelled");

  let landed;
  try {
    landed = await chrome.identity.launchWebAuthFlow({ url, interactive: true });
  } catch (e) {
    if (/closed|cancel/i.test(e?.message || "")) throw cancelled();
    throw new Error(e.message);
  }
  if (!landed) throw cancelled();

  const params = new URL(landed).searchParams;
  const error = params.get("error");
  if (error) {
    const detail = params.get("error_description") || error;
    onError?.({ error, detail, cancelled });
    if (/denied|cancel/i.test(error)) throw cancelled();
    throw new Error(t("destSaid", name, detail));
  }
  // The state we sent, or this redirect is not the one we opened.
  if (params.get("state") !== state) throw new Error(t("oauthCameBackWrong"));
  const code = params.get("code");
  if (!code) throw new Error(noCode);

  return fromTokens(
    await exchange(config, { grant_type: "authorization_code", code, redirect_uri, code_verifier: verifier }),
  );
}

/**
 * Renewal, which every OAuth destination does the same way. A 4xx means the
 * refresh token is dead and there is nothing to renew; anything else may be
 * transient and is the core's to retry.
 */
export async function oauthRefresh(ctx) {
  const auth = ctx.auth;
  if (auth?.method !== "oauth" || !auth.refresh_token) return null;
  try {
    return fromTokens(
      await exchange(ctx.config, { grant_type: "refresh_token", refresh_token: auth.refresh_token }),
      auth,
    );
  } catch (e) {
    if (!e.status || (e.status >= 400 && e.status < 500)) return null;
    throw e;
  }
}
