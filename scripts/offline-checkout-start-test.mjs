// Offline tests only: an in-memory D1 and a mocked provider, no network, no
// real credentials, nothing shipped or persisted. They exercise the checkout
// start route (GET /api/pay/checkout) on the real module: every approved tier,
// a provider decline, a provider timeout, an untrusted session answer, an order
// that cannot be stored, a reference that cannot be persisted, an analytics
// write that fails, a probe request and a page trying to spoof the event.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { api } from "../backend/api.mjs";
import { PLANS } from "../backend/pricing.mjs";

const ORIGIN = "https://site.test";
const PROJECT = "prj_offline_test";
const CREDENTIAL = "offline-test-credential";
const VERSION = "ver_offline0001";
const ERROR_URL = ORIGIN + "/pricing/?checkout_error=1";
const TOKEN = "offline-session-token";
const TOKEN_HASH = createHash("sha256").update(TOKEN).digest("hex");
const PRICE_VARS = {
  "creator-month": "STRIPE_PRICE_CREATOR_MONTH",
  "creator-year": "STRIPE_PRICE_CREATOR_YEAR",
  "studio-month": "STRIPE_PRICE_STUDIO_MONTH",
  "studio-year": "STRIPE_PRICE_STUDIO_YEAR",
};

class MockDb {
  constructor() { this.tables = new Map(); this.log = []; this.fail = new Set(); }
  table(name) { if (!this.tables.has(name)) this.tables.set(name, []); return this.tables.get(name); }
  prepare(sql) { return new MockStmt(this, sql); }
}
class MockStmt {
  constructor(db, sql) { this.db = db; this.sql = sql; this.args = []; }
  bind(...args) { this.args = args; return this; }
  guard(tag) { if (this.db.fail.has(tag)) throw new Error("d1_" + tag + "_failure"); }
  async first() {
    if (/FROM shipsite_sessions s WHERE s\.token_hash=\?/.test(this.sql)) {
      const [hash, nowIso] = this.args;
      const s = this.db.table("shipsite_sessions").find((r) => r.token_hash === hash);
      return s && s.expires_at > nowIso ? { user_sub: s.user_sub, user_email: s.user_email } : null;
    }
    throw new Error("unsupported first(): " + this.sql);
  }
  async run() {
    const a = this.args;
    const db = this.db;
    if (/INSERT INTO shipsite_orders/.test(this.sql)) {
      this.guard("order_insert");
      db.log.push("order_insert");
      db.table("shipsite_orders").push({
        order_id: a[0], project_id: a[1], user_sub: a[2], user_email: a[3], tier_id: a[4],
        billing_period: a[5], amount_usd_cents: a[6], currency: a[7], status: a[8],
        provider_ref: a[9], created_at: a[10], updated_at: a[11],
      });
      return { meta: { changes: 1 } };
    }
    if (/UPDATE shipsite_orders SET provider_ref=\?/.test(this.sql)) {
      this.guard("provider_ref");
      const row = db.table("shipsite_orders").find((r) => r.project_id === a[2] && r.order_id === a[3] && r.status === "pending");
      if (!row || db.fail.has("provider_ref_no_row")) return { meta: { changes: 0 } };
      db.log.push("provider_ref");
      row.provider_ref = a[0]; row.updated_at = a[1];
      return { meta: { changes: 1 } };
    }
    if (/UPDATE shipsite_orders SET status='failed'/.test(this.sql)) {
      this.guard("order_fail");
      db.log.push("order_failed");
      const row = db.table("shipsite_orders").find((r) => r.project_id === a[1] && r.order_id === a[2] && r.status === "pending");
      if (row) { row.status = "failed"; row.updated_at = a[0]; }
      return { meta: { changes: row ? 1 : 0 } };
    }
    if (/INSERT OR IGNORE INTO shipsite_events/.test(this.sql)) {
      this.guard("event_insert");
      db.log.push("event_insert");
      db.table("shipsite_events").push({ id: a[0], name: a[1], path: a[2], props: a[3], sid: a[4], occurred_at: a[5] });
      return { meta: { changes: 1 } };
    }
    throw new Error("unsupported run(): " + this.sql);
  }
}

function makeEnv(overrides = {}) {
  const db = new MockDb();
  db.table("shipsite_sessions").push({
    token_hash: TOKEN_HASH, user_sub: "user_offline", user_email: "buyer@example.test",
    expires_at: new Date(Date.now() + 3600_000).toISOString(),
  });
  const env = {
    DB: db, SHIPSITE_PROJECT_ID: PROJECT, SHIPSITE_ENVIRONMENT: "preview",
    PAYMENT_TEST_SECRET_KEY: CREDENTIAL, SHIPSITE_EVENT_VERSION: VERSION, ...overrides,
  };
  for (const v of Object.values(PRICE_VARS)) env[v] = "price_" + v.toLowerCase();
  return env;
}

function checkoutRequest(plan, extraHeaders = {}) {
  return new Request(ORIGIN + "/api/pay/checkout?plan=" + encodeURIComponent(plan), {
    headers: { cookie: "shipsite_session=" + TOKEN, ...extraHeaders },
  });
}

// A session answer Stripe would give for this order: built from the request
// body so the test cannot accidentally accept a session for another order.
function sessionFromBody(body) {
  const p = new URLSearchParams(body);
  const orderId = p.get("client_reference_id");
  return {
    id: "cs_offline_" + orderId,
    object: "checkout.session",
    client_reference_id: orderId,
    mode: p.get("mode"),
    livemode: false,
    metadata: {
      shipsite_project_id: p.get("metadata[shipsite_project_id]"),
      order_id: p.get("metadata[order_id]"),
      shipsite_tier_id: p.get("metadata[shipsite_tier_id]"),
    },
    url: "https://checkout.stripe.com/c/pay/cs_offline_" + orderId,
  };
}

function installProvider(answer) {
  const calls = [];
  globalThis.fetch = async (url, init) => {
    const href = String(url);
    assert.equal(href, "https://api.stripe.com/v1/checkout/sessions", "only the provider session endpoint may be called");
    assert.equal(init.headers.Authorization, "Bearer " + CREDENTIAL);
    calls.push(href);
    if (answer === "decline") return new Response(JSON.stringify({ error: { message: "card_declined" } }), { status: 402 });
    if (answer === "timeout") throw new DOMException("The operation was aborted due to timeout", "TimeoutError");
    if (answer === "garbage") return new Response("not json", { status: 200 });
    const session = typeof answer === "function" ? answer(init.body) : sessionFromBody(init.body);
    return new Response(JSON.stringify(session), { status: 200, headers: { "Content-Type": "application/json" } });
  };
  return calls;
}

const events = (env) => env.DB.table("shipsite_events");
const orders = (env) => env.DB.table("shipsite_orders");
const assertNotCounted = (env) => {
  assert.equal(events(env).length, 0, "no handoff may be counted");
  assert.equal(orders(env).filter((o) => o.provider_ref).length, 0, "no session reference may be stored");
};

let passed = 0;
async function test(name, fn) {
  await fn();
  passed += 1;
  console.log("ok - " + name);
}

// 1. Every approved tier: the handoff is counted once, after the session
//    reference is stored, for a session that answers for this exact order.
for (const plan of PLANS) {
  await test(`tier ${plan.planId}: redirect, stored reference, then one event`, async () => {
    const env = makeEnv();
    const calls = installProvider();
    const res = await api(checkoutRequest(plan.planId), env);
    assert.equal(res.status, 303);
    const order = orders(env)[0];
    assert.ok(order, "an order is stored before the provider is called");
    assert.equal(order.tier_id, plan.planId);
    assert.equal(order.billing_period, plan.interval);
    assert.equal(order.amount_usd_cents, Math.round(plan.amountUsd * 100));
    assert.equal(order.currency, "usd");
    assert.equal(order.user_sub, "user_offline");
    assert.equal(order.status, "pending");
    assert.equal(order.provider_ref, "cs_offline_" + order.order_id);
    assert.match(order.order_id, /^ord_[0-9a-f]{24}$/);
    assert.equal(res.headers.get("location"), "https://checkout.stripe.com/c/pay/cs_offline_" + order.order_id);
    assert.equal(res.headers.get("cache-control"), "no-store");
    assert.deepEqual(calls.length, 1);
    assert.deepEqual(env.DB.log, ["order_insert", "provider_ref", "event_insert"]);
    assert.equal(events(env).length, 1);
    const ev = events(env)[0];
    assert.match(ev.id, /^evs_[0-9a-f]{16}$/);
    assert.equal(ev.name, "checkout_started");
    assert.equal(ev.path, "/pricing/");
    assert.equal(ev.sid, null);
    const props = JSON.parse(ev.props);
    assert.equal(props.order_id, order.order_id);
    assert.equal(props.plan, plan.planId);
    assert.equal(props.period, plan.interval);
    assert.equal(props.site_version_id, VERSION);
    assert.equal(Object.keys(props).length, 4);
  });
}

// 2. Provider decline: back to pricing, the order is marked failed, nothing counted.
await test("provider decline counts nothing", async () => {
  const env = makeEnv();
  installProvider("decline");
  const res = await api(checkoutRequest("creator"), env);
  assert.equal(res.status, 303);
  assert.equal(res.headers.get("location"), ERROR_URL);
  assert.equal(orders(env)[0].status, "failed");
  assertNotCounted(env);
});

// 3. Provider timeout (the bounded call aborts): same path as a decline.
await test("provider timeout counts nothing", async () => {
  const env = makeEnv();
  installProvider("timeout");
  const res = await api(checkoutRequest("studio-year"), env);
  assert.equal(res.headers.get("location"), ERROR_URL);
  assert.equal(orders(env)[0].status, "failed");
  assertNotCounted(env);
});

// 3b. An answer that is not a session object counts nothing.
await test("unparsable provider answer counts nothing", async () => {
  const env = makeEnv();
  installProvider("garbage");
  const res = await api(checkoutRequest("creator"), env);
  assert.equal(res.headers.get("location"), ERROR_URL);
  assertNotCounted(env);
});

// 4. Untrusted session answers: a foreign hosted URL, a session for another
//    order, another mode, another environment, another project, another tier,
//    or a session id that is not one.
const untrusted = {
  "a foreign hosted URL": (s) => ({ ...s, url: "https://checkout.stripe.example.evil/c/pay/x" }),
  "an insecure hosted URL": (s) => ({ ...s, url: "http://checkout.stripe.com/c/pay/x" }),
  "a missing hosted URL": (s) => ({ ...s, url: undefined }),
  "a session for another order": (s) => ({ ...s, client_reference_id: "ord_" + "0".repeat(24), metadata: { ...s.metadata, order_id: "ord_" + "0".repeat(24) } }),
  "another mode": (s) => ({ ...s, mode: "payment" }),
  "another environment": (s) => ({ ...s, livemode: true }),
  "another project": (s) => ({ ...s, metadata: { ...s.metadata, shipsite_project_id: "prj_other" } }),
  "another tier": (s) => ({ ...s, metadata: { ...s.metadata, shipsite_tier_id: "studio" } }),
  "a session id that is not one": (s) => ({ ...s, id: "not-a-session" }),
  "no session at all": () => null,
};
for (const [label, mutate] of Object.entries(untrusted)) {
  await test(`untrusted answer: ${label} counts nothing`, async () => {
    const env = makeEnv();
    installProvider((body) => mutate(sessionFromBody(body)));
    const res = await api(checkoutRequest("creator"), env);
    assert.equal(res.status, 303);
    assert.equal(res.headers.get("location"), ERROR_URL);
    assert.equal(orders(env)[0].status, "failed");
    assertNotCounted(env);
  });
}

// 5. The order cannot be stored: the provider is never called, nothing counted.
await test("order that cannot be stored starts no session", async () => {
  const env = makeEnv();
  env.DB.fail.add("order_insert");
  const calls = installProvider();
  const res = await api(checkoutRequest("creator"), env);
  assert.equal(res.headers.get("location"), ERROR_URL);
  assert.equal(calls.length, 0);
  assert.equal(orders(env).length, 0);
  assert.equal(events(env).length, 0);
});

// 6. The session reference cannot be persisted: the handoff is not counted and
//    the buyer is not sent to a session this site could not verify later.
await test("reference that cannot be persisted counts nothing", async () => {
  for (const mode of ["throws", "no row"]) {
    const env = makeEnv();
    // "throws": the write fails; "no row": the write reports that it changed
    // nothing (the row the order was stored in is gone or no longer pending).
    if (mode === "throws") env.DB.fail.add("provider_ref");
    else env.DB.fail.add("provider_ref_no_row");
    installProvider();
    const res = await api(checkoutRequest("creator"), env);
    assert.equal(res.headers.get("location"), ERROR_URL, mode);
    assert.equal(events(env).length, 0, mode);
  }
});

// 7. Analytics failure must not interrupt checkout.
await test("analytics failure does not interrupt the handoff", async () => {
  const env = makeEnv();
  env.DB.fail.add("event_insert");
  installProvider();
  const res = await api(checkoutRequest("creator"), env);
  assert.equal(res.status, 303);
  assert.equal(res.headers.get("location"), "https://checkout.stripe.com/c/pay/cs_offline_" + orders(env)[0].order_id);
  assert.ok(orders(env)[0].provider_ref);
});

// 8. A probe request gets no shortcut: an untrusted answer is still not counted,
//    and a valid one is counted the same way as a visitor's.
await test("probe request follows the same rules", async () => {
  const bad = makeEnv();
  installProvider((body) => ({ ...sessionFromBody(body), url: "https://checkout.stripe.example.evil/x" }));
  const badRes = await api(checkoutRequest("creator", { "x-shipsite-probe": "1" }), bad);
  assert.equal(badRes.headers.get("location"), ERROR_URL);
  assertNotCounted(bad);

  const good = makeEnv();
  installProvider();
  const goodRes = await api(checkoutRequest("creator", { "x-shipsite-probe": "1" }), good);
  assert.equal(goodRes.status, 303);
  assert.match(goodRes.headers.get("location"), /^https:\/\/checkout\.stripe\.com\//);
  assert.equal(events(good).length, 1);
});

// 9. Page spoofing: a page cannot write the handoff event itself.
await test("a page cannot spoof the handoff event", async () => {
  const env = makeEnv();
  const res = await api(new Request(ORIGIN + "/api/_site/events", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ name: "checkout_started", path: "/pricing/", props: { order_id: "ord_" + "2".repeat(24) } }),
  }), env);
  assert.equal(res.status, 400);
  assert.equal(events(env).length, 0);
  assert.equal(orders(env).length, 0);
});

// 10. Requests that are not an approved checkout: no session, no order, no event.
await test("unknown tier, missing price, no session and missing project start nothing", async () => {
  const env = makeEnv();
  const calls = installProvider();
  const unknown = await api(checkoutRequest("enterprise"), env);
  assert.equal(unknown.status, 400);
  const missingPrice = makeEnv();
  delete missingPrice[PRICE_VARS["creator-month"]];
  const noPrice = await api(checkoutRequest("creator"), missingPrice);
  // An approved tier whose price id the environment does not carry is a
  // misconfiguration: the contract answers "missing_price" and starts nothing.
  assert.equal(noPrice.status, 400);
  assert.match(await noPrice.text(), /missing_price/);
  const noSession = await api(new Request(ORIGIN + "/api/pay/checkout?plan=creator"), makeEnv());
  assert.equal(noSession.status, 303);
  assert.match(noSession.headers.get("location"), /^\/api\/auth\/google\/start\?returnTo=/);
  const noProject = makeEnv({ SHIPSITE_PROJECT_ID: "" });
  const projectless = await api(checkoutRequest("creator"), noProject);
  assert.equal(projectless.status, 303);
  assert.equal(projectless.headers.get("location"), ERROR_URL);
  assert.equal(calls.length, 0);
  for (const e of [env, missingPrice, noProject]) { assert.equal(orders(e).length, 0); assert.equal(events(e).length, 0); }
});

console.log(`\n${passed} offline checkout-start tests passed (no network, no credentials)`);
