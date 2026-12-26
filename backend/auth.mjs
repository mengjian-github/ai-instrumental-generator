// Google sign-in with the site's own OAuth client (GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET;
// .shipsite/plan/owner-accounts.md, "Sign-in"). The site launches free-first: no page shows a
// sign-in control and anonymous tool use needs no account. These handlers are the Worker side,
// ready for the release that turns the entry on; until the client pair is set they keep the
// site's earlier answer (a redirect home), so nothing breaks on a Worker without the secrets.
// Accounts and sessions live in the site's D1 (shipsite_users, shipsite_sessions). The cookie
// contract is Shipsite's: shipsite_session (HttpOnly) plus the readable shipsite_session_hint,
// so AccountArea and QA's session fixture agree with it.

const AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth";
const TOKEN_URL = "https://oauth2.googleapis.com/token";
const TOKENINFO_URL = "https://oauth2.googleapis.com/tokeninfo";
const SESSION_COOKIE = "shipsite_session";
const HINT_COOKIE = "shipsite_session_hint";
const OAUTH_COOKIE = "shipsite_oauth";
const SESSION_SECONDS = 30 * 86400;
const OAUTH_SECONDS = 600;

const encoder = new TextEncoder();
const decoder = new TextDecoder();
const json = (value, status = 200) => Response.json(value, { status, headers: { "Cache-Control": "no-store" } });

export const googleConfigured = (env) => Boolean(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET);

const hex = (bytes) => Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
const randomToken = () => hex(crypto.getRandomValues(new Uint8Array(32)));
const sha256Hex = async (text) => hex(new Uint8Array(await crypto.subtle.digest("SHA-256", encoder.encode(text))));
const b64url = (bytes) => btoa(String.fromCharCode(...bytes)).replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "");
const unb64url = (text) => Uint8Array.from(atob(text.replaceAll("-", "+").replaceAll("_", "/")), (c) => c.charCodeAt(0));

// The OAuth flow state (state, nonce, returnTo) travels in a short-lived cookie sealed with
// an HMAC keyed by the client secret: no extra table, and it survives the round trip to Google.
async function hmacKey(env) {
  return crypto.subtle.importKey("raw", encoder.encode(env.GOOGLE_CLIENT_SECRET), { name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"]);
}
async function seal(env, payload) {
  const body = b64url(encoder.encode(JSON.stringify(payload)));
  const signature = await crypto.subtle.sign("HMAC", await hmacKey(env), encoder.encode(body));
  return body + "." + b64url(new Uint8Array(signature));
}
async function openSealed(env, value) {
  if (typeof value !== "string" || !value.includes(".")) return null;
  const [body, signature] = value.split(".");
  try {
    const valid = await crypto.subtle.verify("HMAC", await hmacKey(env), unb64url(signature), encoder.encode(body));
    if (!valid) return null;
    const payload = JSON.parse(decoder.decode(unb64url(body)));
    return payload && typeof payload === "object" ? payload : null;
  } catch { return null; }
}

function cookie(req, name) {
  for (const part of (req.headers.get("cookie") || "").split(";")) {
    const i = part.indexOf("=");
    if (i > 0 && part.slice(0, i).trim() === name) return part.slice(i + 1).trim();
  }
  return null;
}
const setCookie = (name, value, { maxAge, path = "/", httpOnly = false } = {}) =>
  `${name}=${value}; Path=${path}; Max-Age=${maxAge}; SameSite=Lax${httpOnly ? "; HttpOnly" : ""}; Secure`;

// Only a same-site page path may be returned to after sign-in: never another origin, never an API route.
function safeReturnTo(value) {
  if (typeof value !== "string" || !value.startsWith("/") || value.startsWith("//") || value.startsWith("/\\")) return "/";
  // The checkout and billing-portal flows need to come back to their own API
  // route after Google sign-in (same origin, GET only), everything else /api/.
  if (value.startsWith("/api/")) return /^\/api\/pay\/(checkout|portal)(\?.*)?$/.test(value) ? value : "/";
  return value;
}

export function authConfig(env) {
  const ready = googleConfigured(env);
  return json({ enabled: ready, google: ready, sign_in_ready: ready, providers: ready ? ["google"] : [] });
}

export async function googleStart(req, env) {
  const url = new URL(req.url);
  if (!googleConfigured(env)) return Response.redirect(url.origin + "/", 303);
  const state = randomToken();
  const nonce = randomToken();
  const sealed = await seal(env, { state, nonce, returnTo: safeReturnTo(url.searchParams.get("returnTo")), exp: Date.now() + OAUTH_SECONDS * 1000 });
  const params = new URLSearchParams({
    client_id: env.GOOGLE_CLIENT_ID,
    redirect_uri: url.origin + "/api/auth/google/callback",
    response_type: "code",
    scope: "openid email profile",
    state,
    nonce,
    access_type: "online",
    prompt: "select_account",
  });
  const headers = new Headers({ Location: AUTH_URL + "?" + params.toString(), "Cache-Control": "no-store" });
  headers.append("Set-Cookie", setCookie(OAUTH_COOKIE, sealed, { maxAge: OAUTH_SECONDS, path: "/api/auth/google", httpOnly: true }));
  return new Response(null, { status: 302, headers });
}

// Google verifies the id_token's signature at its tokeninfo endpoint, on oauth2.googleapis.com
// (the host the backend contract approves; Google's JWKS host is not in the contract, and
// Google's own client libraries fetch their keys from that same unapproved host). The site then
// checks the claims itself: issuer, audience, expiry and this flow's nonce.
// https://developers.google.com/identity/openid-connect/openid-connect (tokeninfo endpoint)
async function verifyIdToken(idToken, env, nonce) {
  const response = await fetch(TOKENINFO_URL, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded", accept: "application/json" },
    body: new URLSearchParams({ id_token: String(idToken) }),
  });
  const claims = await response.json().catch(() => null);
  if (!response.ok || !claims || claims.error) throw new Error("id_token_rejected");
  if (!["https://accounts.google.com", "accounts.google.com"].includes(claims.iss)) throw new Error("bad_issuer");
  if (claims.aud !== env.GOOGLE_CLIENT_ID) throw new Error("bad_audience");
  const exp = Number(claims.exp); // tokeninfo returns numeric claims as strings
  if (!Number.isFinite(exp) || exp < Math.floor(Date.now() / 1000) - 60) throw new Error("expired");
  if (claims.nonce !== nonce) throw new Error("bad_nonce");
  if (!claims.sub || !claims.email) throw new Error("missing_claims");
  return claims;
}

export async function googleCallback(req, env) {
  const url = new URL(req.url);
  if (!googleConfigured(env)) return Response.redirect(url.origin + "/", 303);
  const flow = await openSealed(env, cookie(req, OAUTH_COOKIE));
  const clearOauth = setCookie(OAUTH_COOKIE, "", { maxAge: 0, path: "/api/auth/google", httpOnly: true });
  // The visitor declined at Google: back to the page they came from, no session.
  if (url.searchParams.get("error")) {
    const headers = new Headers({ Location: url.origin + safeReturnTo(flow?.returnTo), "Cache-Control": "no-store" });
    headers.append("Set-Cookie", clearOauth);
    return new Response(null, { status: 303, headers });
  }
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  if (!code || !state) return json({ error: "invalid_request" }, 400);
  if (!flow || flow.state !== state || typeof flow.exp !== "number" || flow.exp < Date.now()) return json({ error: "invalid_state" }, 400);
  let tokens;
  try {
    const response = await fetch(TOKEN_URL, {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded", accept: "application/json" },
      body: new URLSearchParams({ code, client_id: env.GOOGLE_CLIENT_ID, client_secret: env.GOOGLE_CLIENT_SECRET, redirect_uri: url.origin + "/api/auth/google/callback", grant_type: "authorization_code" }),
    });
    tokens = await response.json().catch(() => null);
    if (!response.ok || !tokens?.id_token) return json({ error: "token_exchange_failed" }, 502);
  } catch { return json({ error: "token_exchange_failed" }, 502); }
  let claims;
  try { claims = await verifyIdToken(tokens.id_token, env, flow.nonce); }
  catch { return json({ error: "id_token_invalid" }, 400); }
  const now = new Date().toISOString();
  await env.DB.prepare(`INSERT INTO shipsite_users(sub,email,name,picture,created_at,last_login_at) VALUES(?,?,?,?,?,?)
    ON CONFLICT(sub) DO UPDATE SET email=excluded.email,name=excluded.name,picture=excluded.picture,last_login_at=excluded.last_login_at`)
    .bind(claims.sub, claims.email, claims.name ?? null, claims.picture ?? null, now, now).run();
  const token = randomToken();
  const expiresAt = new Date(Date.now() + SESSION_SECONDS * 1000).toISOString();
  await env.DB.prepare("INSERT INTO shipsite_sessions(id,token_hash,user_sub,user_email,expires_at) VALUES(?,?,?,?,?)")
    .bind("sess_" + randomToken().slice(0, 24), await sha256Hex(token), claims.sub, claims.email, expiresAt).run();
  const headers = new Headers({ Location: url.origin + safeReturnTo(flow.returnTo), "Cache-Control": "no-store" });
  headers.append("Set-Cookie", setCookie(SESSION_COOKIE, token, { maxAge: SESSION_SECONDS, httpOnly: true }));
  headers.append("Set-Cookie", setCookie(HINT_COOKIE, "1", { maxAge: SESSION_SECONDS }));
  headers.append("Set-Cookie", clearOauth);
  return new Response(null, { status: 303, headers });
}

export async function authMe(req, env) {
  const token = cookie(req, SESSION_COOKIE);
  if (!token) return json({ signedIn: false }, 401);
  const row = await env.DB.prepare(`SELECT s.user_sub, s.user_email, u.name, u.picture
    FROM shipsite_sessions s LEFT JOIN shipsite_users u ON u.sub = s.user_sub
    WHERE s.token_hash = ? AND s.expires_at > ?`)
    .bind(await sha256Hex(token), new Date().toISOString()).first();
  if (!row) return json({ signedIn: false }, 401);
  const ent = await env.DB
    .prepare(`SELECT tier_id, billing_period FROM shipsite_entitlements
      WHERE project_id = ? AND user_sub = ? AND status = 'active'
      ORDER BY granted_at DESC LIMIT 1`)
    .bind(env.SHIPSITE_PROJECT_ID, row.user_sub)
    .first()
    .catch(() => null);
  const tier = ent && ent.tier_id ? ent.tier_id : "free";
  return json({ signedIn: true, user: { email: row.user_email, name: row.name ?? null, picture: row.picture ?? null }, plan: tier, subscription: tier !== "free" });
}

export async function authLogout(req, env) {
  const token = cookie(req, SESSION_COOKIE);
  if (token) await env.DB.prepare("DELETE FROM shipsite_sessions WHERE token_hash = ?").bind(await sha256Hex(token)).run();
  const headers = new Headers({ "Cache-Control": "no-store" });
  headers.append("Set-Cookie", setCookie(SESSION_COOKIE, "", { maxAge: 0, httpOnly: true }));
  headers.append("Set-Cookie", setCookie(HINT_COOKIE, "", { maxAge: 0 }));
  // A fetch keeps the JSON answer; a browser navigation lands back on the home page.
  if (req.headers.get("x-requested-with") !== "fetch" && (req.headers.get("accept") || "").includes("text/html")) {
    headers.set("Location", new URL(req.url).origin + "/");
    return new Response(null, { status: 303, headers });
  }
  return Response.json({ ok: true }, { status: 200, headers });
}
