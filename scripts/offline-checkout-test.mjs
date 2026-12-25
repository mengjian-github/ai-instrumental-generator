// Offline tests only (plan offline-checkout.json): a mock provider and an
// in-memory D1, no network, no credentials, nothing shipped or persisted.
// Sales are closed on this site — checkout stays closed; these tests cover the
// price mapping, fulfillment rules and the session contract on the real modules.
import assert from "node:assert/strict";
import { priceFor, amountCents, PLANS } from "../backend/pricing.mjs";
import { fulfillStripeEvent } from "../backend/stripe-fulfill.mjs";
import { authMe, authLogout } from "../backend/auth.mjs";

// ---- in-memory D1 mock -------------------------------------------------
// Supports the subset the modules use: first(), run() with meta.changes,
// INSERT OR IGNORE (dedupe), UPDATE ... WHERE, DELETE, SELECT by equality,
// JOINs written literally (only authMe's is used; replaced below).
class MockDb {
  constructor() { this.tables = new Map(); }
  table(name) { if (!this.tables.has(name)) this.tables.set(name, []); return this.tables.get(name); }
  prepare(sql) { return new MockStmt(this, sql); }
  async batch(stmts) { for (const s of stmts) await s.run(); }
}
class MockStmt {
  constructor(db, sql) { this.db = db; this.sql = sql; this.args = []; }
  bind(...args) { this.args = args; return this; }
  async first() {
    if (/shipsite_sessions s LEFT JOIN shipsite_users u/.test(this.sql)) {
      const [hash, nowIso] = this.args;
      const s = this.db.table("shipsite_sessions").find((r) => r.token_hash === hash);
      if (!s || !(s.expires_at > nowIso)) return null;
      const u = this.db.table("shipsite_users").find((r) => r.sub === s.user_sub);
      return { user_sub: s.user_sub, user_email: s.user_email, name: u?.name ?? null, picture: u?.picture ?? null };
    }
    if (/SELECT \* FROM shipsite_orders WHERE project_id=\? AND order_id=\?/.test(this.sql)) {
      return this.db.table("shipsite_orders").find((r) => r.project_id === this.args[0] && r.order_id === this.args[1]) || null;
    }
    if (/SELECT \* FROM shipsite_orders WHERE project_id=\? AND provider_ref=\?/.test(this.sql)) {
      return this.db.table("shipsite_orders").find((r) => r.project_id === this.args[0] && r.provider_ref === this.args[1]) || null;
    }
    throw new Error("unsupported first(): " + this.sql);
  }
  async run() {
    const a = this.args;
    let changes = 0;
    if (/INSERT OR IGNORE INTO shipsite_pay_events/.test(this.sql)) {
      const rows = this.db.table("shipsite_pay_events");
      if (rows.some((r) => r.event_id === a[0])) return { meta: { changes: 0 } };
      rows.push({ event_id: a[0], event_type: a[1], processed_at: a[2] });
      return { meta: { changes: 1 } };
    }
    if (/INSERT OR IGNORE INTO shipsite_refunds/.test(this.sql)) {
      const rows = this.db.table("shipsite_refunds");
      if (rows.some((r) => r.refund_id === a[0])) return { meta: { changes: 0 } };
      rows.push({ refund_id: a[0], order_id: a[1], amount_usd_cents: a[2], processed_at: a[3] });
      return { meta: { changes: 1 } };
    }
    if (/INSERT INTO shipsite_entitlements[\s\S]*ON CONFLICT\(project_id,order_id\) DO UPDATE SET status/.test(this.sql)) {
      const rows = this.db.table("shipsite_entitlements");
      const existing = rows.find((r) => r.project_id === a[0] && r.order_id === a[1]);
      if (existing) { existing.status = a[6]; changes = 1; }
      else { rows.push({ project_id: a[0], order_id: a[1], user_sub: a[2], user_email: a[3], tier_id: a[4], billing_period: a[5], status: a[6], granted_at: a[7] }); changes = 1; }
    }
    if (/INSERT INTO shipsite_users[\s\S]*ON CONFLICT/.test(this.sql)) {
      const rows = this.db.table("shipsite_users");
      const existing = rows.find((r) => r.sub === a[0]);
      if (existing) Object.assign(existing, { email: a[1], name: a[2], picture: a[3], last_login_at: a[5] });
      else rows.push({ sub: a[0], email: a[1], name: a[2], picture: a[3], created_at: a[4], last_login_at: a[5] });
      changes = 1;
    }
    if (/INSERT INTO shipsite_sessions/.test(this.sql)) {
      this.db.table("shipsite_sessions").push({ id: a[0], token_hash: a[1], user_sub: a[2], user_email: a[3], expires_at: a[4] });
      changes = 1;
    }
    if (/UPDATE shipsite_orders SET status='paid'[\s\S]*status='pending'/.test(this.sql)) {
      const row = this.db.table("shipsite_orders").find((r) => r.project_id === a[2] && r.order_id === a[3] && r.status === "pending");
      if (!row) return { meta: { changes: 0 } };
      Object.assign(row, { status: "paid", provider_ref: a[0], updated_at: a[1] });
      changes = 1;
    }
    if (/UPDATE shipsite_orders SET status='refunded'/.test(this.sql)) {
      const row = this.db.table("shipsite_orders").find((r) => r.project_id === a[1] && r.order_id === a[2] && r.status === "paid");
      if (!row) return { meta: { changes: 0 } };
      Object.assign(row, { status: "refunded", updated_at: a[0] });
      changes = 1;
    }
    if (/UPDATE shipsite_orders SET provider_ref=/.test(this.sql)) {
      const row = this.db.table("shipsite_orders").find((r) => r.project_id === a[2] && r.order_id === a[3]);
      if (row) { row.provider_ref = a[0]; row.updated_at = a[1]; changes = 1; }
    }
    if (/DELETE FROM shipsite_pay_events/.test(this.sql)) {
      const rows = this.db.table("shipsite_pay_events");
      const before = rows.length;
      this.db.tables.set("shipsite_pay_events", rows.filter((r) => r.event_id !== a[0]));
      changes = before - this.db.table("shipsite_pay_events").length;
    }
    if (/DELETE FROM shipsite_entitlements/.test(this.sql)) {
      const rows = this.db.table("shipsite_entitlements");
      const before = rows.length;
      this.db.tables.set("shipsite_entitlements", rows.filter((r) => !(r.project_id === a[0] && r.order_id === a[1])));
      changes = before - this.db.table("shipsite_entitlements").length;
    }
    if (/DELETE FROM shipsite_sessions/.test(this.sql)) {
      const rows = this.db.table("shipsite_sessions");
      const before = rows.length;
      this.db.tables.set("shipsite_sessions", rows.filter((r) => r.token_hash !== a[0]));
      changes = before - this.db.table("shipsite_sessions").length;
    }
    if (/CREATE TABLE|CREATE INDEX/.test(this.sql)) changes = 0;
    return { meta: { changes } };
  }
}

const env = (extra = {}) => ({
  SHIPSITE_PROJECT_ID: "prj_94814080-688",
  SHIPSITE_ENVIRONMENT: "production",
  STRIPE_PRICE_CREATOR_MONTH: "price_creator_month",
  STRIPE_PRICE_CREATOR_YEAR: "price_creator_year",
  STRIPE_PRICE_STUDIO_MONTH: "price_studio_month",
  STRIPE_PRICE_STUDIO_YEAR: "price_studio_year",
  ...extra,
});

// No outbound request may be made by the code under test.
let networkCalls = 0;
globalThis.fetch = async (...args) => { networkCalls++; throw new Error("network_use_forbidden: " + args[0]); };

// ---- price mapping (contract from .shipsite/plan/offline-checkout.json) ----
assert.deepEqual(PLANS.map((p) => [p.planId, p.interval, p.amountUsd]), [
  ["creator", "month", 9], ["creator-year", "year", 90], ["studio", "month", 15], ["studio-year", "year", 150],
]);
assert.equal(priceFor(env(), "creator", "month").priceId, "price_creator_month");
assert.equal(priceFor(env(), "studio-year", "year").priceId, "price_studio_year");
assert.equal(amountCents("creator"), 900);
for (const [plan, interval, code] of [
  ["pro", "month", "unknown_plan"],
  ["creator", "year", "wrong_interval"],
  ["studio", "month", "missing_price"],
]) {
  assert.throws(() => priceFor(plan === "studio" ? env({ STRIPE_PRICE_STUDIO_MONTH: "" }) : env(), plan, interval),
    (e) => e.code === code, `${plan}/${interval} must reject with ${code}`);
}

// ---- fulfillment rules --------------------------------------------------
const req = (path, { method = "POST", headers = {}, body = "" } = {}) =>
  new Request("https://aiinstrumentalgenerator.com" + path, { method, headers, body });

async function seededDb() {
  const db = new MockDb();
  db.table("shipsite_orders").push({
    project_id: "prj_94814080-688", order_id: "ord_123", user_sub: "sub_1", user_email: "buyer@example.com",
    tier_id: "creator", billing_period: "month", amount_usd_cents: 900, currency: "usd",
    status: "pending", provider_ref: null, created_at: "now", updated_at: "now",
  });
  return db;
}
const event = (type, object, id = "evt_1") => ({ id, type, livemode: true, data: { object } });
const checkoutEvent = (overrides = {}, id = "evt_1") => event("checkout.session.completed", {
  metadata: { shipsite_project_id: "prj_94814080-688", order_id: "ord_123", shipsite_tier_id: "creator" },
  client_reference_id: "ord_123", amount_total: 900, currency: "usd", payment_status: "paid",
  payment_intent: "pi_1", ...overrides,
}, id);

// 1. Grant, then duplicate event id: acknowledged with no second grant.
let db = await seededDb();
assert.deepEqual(await fulfillStripeEvent(checkoutEvent(), env({ DB: db })), { received: true });
assert.equal(db.table("shipsite_orders")[0].status, "paid");
assert.equal(db.table("shipsite_entitlements").length, 1);
assert.deepEqual(await fulfillStripeEvent(checkoutEvent(), env({ DB: db })), { received: true });
assert.equal(db.table("shipsite_entitlements").length, 1);
// Same event id via the relay path (same fulfill): deduped too.
assert.deepEqual(await fulfillStripeEvent(checkoutEvent({}, "evt_1"), env({ DB: db })), { received: true });
assert.equal(db.table("shipsite_entitlements").length, 1);

// 2. Amount/currency/tier mismatch: order stays ungranted, event id released for retry.
db = await seededDb();
await assert.rejects(() => fulfillStripeEvent(checkoutEvent({ amount_total: 500 }), env({ DB: db })), /amount_mismatch/);
assert.equal(db.table("shipsite_orders")[0].status, "pending");
assert.equal(db.table("shipsite_pay_events").length, 0);

// 3. Foreign project and livemode mismatch: acknowledged, no side effects.
db = await seededDb();
assert.deepEqual(await fulfillStripeEvent(checkoutEvent({ metadata: { shipsite_project_id: "prj_other", order_id: "ord_123" } }), env({ DB: db })), { received: true });
assert.equal(db.table("shipsite_orders")[0].status, "pending");
assert.deepEqual(await fulfillStripeEvent(event("checkout.session.completed", { metadata: { order_id: "ord_123" }, amount_total: 900, currency: "usd", payment_status: "paid", livemode: true }), env({ DB: db, SHIPSITE_ENVIRONMENT: "preview" })), { received: true });
assert.equal(db.table("shipsite_orders")[0].status, "pending");
// Preview environment + test-mode event grants (mode isolation respected).
db = await seededDb();
const testEvent = checkoutEvent({}, "evt_t"); testEvent.livemode = false;
assert.deepEqual(await fulfillStripeEvent(testEvent, env({ DB: db, SHIPSITE_ENVIRONMENT: "preview" })), { received: true });
assert.equal(db.table("shipsite_orders")[0].status, "paid");

// 4. Unverified payment status: no grant.
db = await seededDb();
assert.deepEqual(await fulfillStripeEvent(checkoutEvent({ payment_status: "unpaid" }, "evt_4"), env({ DB: db })), { received: true });
assert.equal(db.table("shipsite_orders")[0].status, "pending");

// 5. Refund: full refund revokes, duplicate refund id deduped, partial keeps it.
db = await seededDb();
await fulfillStripeEvent(checkoutEvent({}, "evt_5"), env({ DB: db }));
assert.deepEqual(await fulfillStripeEvent(event("charge.refunded", { amount: 900, amount_refunded: 900, payment_intent: "pi_1", refund: { id: "re_1" } }, "evt_5r"), env({ DB: db })), { received: true });
assert.equal(db.table("shipsite_orders")[0].status, "refunded");
assert.equal(db.table("shipsite_entitlements").length, 0);
assert.deepEqual(await fulfillStripeEvent(event("charge.refunded", { amount: 900, amount_refunded: 900, payment_intent: "pi_1", refund: { id: "re_1" } }, "evt_5r2"), env({ DB: db })), { received: true });
db = await seededDb();
await fulfillStripeEvent(checkoutEvent({}, "evt_6"), env({ DB: db }));
await fulfillStripeEvent(event("charge.refunded", { amount: 900, amount_refunded: 400, payment_intent: "pi_1", id: "re_2" }, "evt_6r"), env({ DB: db }));
assert.equal(db.table("shipsite_orders")[0].status, "paid");
assert.equal(db.table("shipsite_entitlements").length, 1);

// 6. Subscription: cancel revokes the entitlement.
db = await seededDb();
await fulfillStripeEvent(checkoutEvent({ subscription: "sub_9" }, "evt_7"), env({ DB: db }));
assert.equal(db.table("shipsite_entitlements").length, 1);
await fulfillStripeEvent(event("customer.subscription.deleted", { id: "sub_9", status: "canceled" }, "evt_7c"), env({ DB: db }));
assert.equal(db.table("shipsite_entitlements").length, 0);

// ---- session contract (standard shipsite_sessions fixture) --------------
const sha = async (s) => Buffer.from(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s))).toString("hex");
db = new MockDb();
db.table("shipsite_users").push({ sub: "sub_1", email: "buyer@example.com", name: "Buyer", picture: "p", created_at: "now", last_login_at: "now" });
db.table("shipsite_sessions").push({ id: "sess_abc", token_hash: await sha("tok_1"), user_sub: "sub_1", user_email: "buyer@example.com", expires_at: new Date(Date.now() + 86400000).toISOString() });
const me = await authMe(req("/api/auth/me", { headers: { cookie: "shipsite_session=tok_1" } }), env({ DB: db }));
assert.deepEqual(await me.json(), { signedIn: true, user: { email: "buyer@example.com", name: "Buyer", picture: "p" }, plan: "free", subscription: false });
assert.equal(me.status, 200);
const unauth = await authMe(req("/api/auth/me"), env({ DB: db }));
assert.equal(unauth.status, 401);
const expired = new MockDb();
expired.table("shipsite_sessions").push({ id: "sess_x", token_hash: await sha("tok_2"), user_sub: "sub_1", user_email: "buyer@example.com", expires_at: "2000-01-01T00:00:00.000Z" });
assert.equal((await authMe(req("/api/auth/me", { headers: { cookie: "shipsite_session=tok_2" } }), env({ DB: expired }))).status, 401);
const out = await authLogout(req("/api/auth/logout", { headers: { cookie: "shipsite_session=tok_1", "x-requested-with": "fetch" } }), env({ DB: db }));
assert.equal(out.status, 200);
assert.equal(db.table("shipsite_sessions").length, 0);
assert.ok((out.headers.get("set-cookie") || "").includes("shipsite_session="));

assert.equal(networkCalls, 0, "the code under test must not touch the network");
console.log("offline checkout + fulfillment + session tests: all passed, 0 network calls");
