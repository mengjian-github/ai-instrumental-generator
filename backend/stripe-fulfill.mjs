// Stripe fulfillment shared by the site's /api/pay/webhook and the platform
// relay mount in worker.mjs (options.fulfill). The event arrives ALREADY
// VERIFIED (Stripe-Signature here, shipsite-relay there): no signature or
// relay-secret check lives in this module. Rules (owner-accounts.md):
//   - mode isolation: a livemode that does not match this Worker's environment
//     never grants anything;
//   - project isolation: events tagged with another project's
//     shipsite_project_id are acknowledged without side effects, never granted;
//   - dedupe by Stripe event id (shipsite_pay_events) across webhook and relay,
//     and by order/business effect (the status transition on shipsite_orders);
//   - the order is matched by order_id / client_reference_id metadata to the
//     row persisted before the redirect; tier, amount and currency must match;
//   - refunds dedupe by refund id, revoke only on a full refund;
//   - subscriptions keep and revoke entitlements by status;
//   - {received:true} only after the DB writes commit; throw on failure.
import { amountCents, PLANS } from "./pricing.mjs";

const encoder = new TextEncoder();
const json = (body, status = 200) =>
  Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
const now = () => new Date().toISOString();
const hex = (bytes) => Array.from(bytes, (n) => n.toString(16).padStart(2, "0")).join("");

function timingSafeEqual(a, b) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

/** Site webhook: verify STRIPE_WEBHOOK_SECRET, then fulfill. */
export async function stripeWebhook(request, env) {
  const secret = env.STRIPE_WEBHOOK_SECRET;
  if (!secret) return json({ error: "invalid_signature" }, 400);
  const raw = await request.text();
  const sig = request.headers.get("stripe-signature") || "";
  const parts = Object.fromEntries(sig.split(",").map((p) => p.split("=", 2)));
  const t = parts.t;
  if (!t || !parts.v1 || !Number.isFinite(Number(t)) || Math.abs(Date.now() / 1000 - Number(t)) > 300)
    return json({ error: "invalid_signature" }, 400);
  const key = await crypto.subtle.importKey("raw", encoder.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const expected = hex(new Uint8Array(await crypto.subtle.sign("HMAC", key, encoder.encode(`${t}.${raw}`))));
  if (!timingSafeEqual(expected, parts.v1)) return json({ error: "invalid_signature" }, 400);
  let event;
  try { event = JSON.parse(raw); } catch { return json({ error: "invalid_signature" }, 400); }
  try {
    const outcome = await fulfillStripeEvent(event, env);
    if (!outcome) return json({ error: "fulfillment_failed" }, 500);
    return json(outcome);
  } catch {
    return json({ error: "fulfillment_failed" }, 500);
  }
}

export async function fulfillStripeEvent(event, env) {
  if (!event || typeof event !== "object" || !event.id || !event.type) return false;
  const live = env.SHIPSITE_ENVIRONMENT !== "preview";
  if (typeof event.livemode === "boolean" && event.livemode !== live) return { received: true }; // mode isolation: acknowledged, no side effects
  const type = String(event.type);
  if (type === "shipsite.relay.probe") return { received: true };

  // Event-id dedupe across webhook and relay. If the row cannot be written the
  // delivery is not acknowledged: the provider retries.
  const seen = await env.DB.prepare("INSERT OR IGNORE INTO shipsite_pay_events(event_id,event_type,processed_at) VALUES(?,?,?)")
    .bind(String(event.id).slice(0, 120), type.slice(0, 120), now()).run();
  if (!seen.meta.changes) return { received: true };

  try {
    await applyStripeEffect(event, env, type);
    return { received: true };
  } catch (error) {
    // Release the event id so a retry can process it.
    try { await env.DB.prepare("DELETE FROM shipsite_pay_events WHERE event_id=?").bind(String(event.id).slice(0, 120)).run(); } catch {}
    throw error;
  }
}

async function applyStripeEffect(event, env, type) {
  const project = env.SHIPSITE_PROJECT_ID;
  if (!project) throw new Error("missing_project_id");
  const object = (event.data && event.data.object) || {};
  const meta = object.metadata || {};
  if (meta.shipsite_project_id && meta.shipsite_project_id !== project) return; // foreign project: no side effects
  const orderId = String(meta.order_id || object.client_reference_id || "").slice(0, 80);

  const findOrder = async (id) =>
    id ? env.DB.prepare("SELECT * FROM shipsite_orders WHERE project_id=? AND order_id=?").bind(project, id).first() : null;
  const findByRef = async (ref) =>
    ref ? env.DB.prepare("SELECT * FROM shipsite_orders WHERE project_id=? AND provider_ref=?").bind(project, ref).first() : null;
  const grant = async (order, providerRef, active = true) => {
    await env.DB.prepare(
      `INSERT INTO shipsite_entitlements(project_id,order_id,user_sub,user_email,tier_id,billing_period,status,granted_at)
       VALUES(?,?,?,?,?,?,?,?)
       ON CONFLICT(project_id,order_id) DO UPDATE SET status=excluded.status`
    ).bind(project, order.order_id, order.user_sub || null, order.user_email || null,
      order.tier_id, order.billing_period, active ? "active" : "revoked", now()).run();
    if (providerRef) {
      await env.DB.prepare("UPDATE shipsite_orders SET provider_ref=?,updated_at=? WHERE project_id=? AND order_id=?")
        .bind(String(providerRef).slice(0, 120), now(), project, order.order_id).run();
    }
  };
  const revoke = async (order) => {
    await env.DB.prepare("DELETE FROM shipsite_entitlements WHERE project_id=? AND order_id=?").bind(project, order.order_id).run();
  };

  if (type === "checkout.session.completed" || type === "checkout.session.async_payment_succeeded") {
    const order = await findOrder(orderId);
    if (!order) throw new Error("order_not_found");
    // Reject a conflicting tier, amount or currency: leave the order ungranted.
    if (meta.shipsite_tier_id && meta.shipsite_tier_id !== order.tier_id) throw new Error("tier_mismatch");
    const expected = amountCents(order.tier_id);
    if (expected == null || order.amount_usd_cents !== expected) throw new Error("amount_mismatch");
    const currency = String(object.currency || "").toLowerCase();
    if (currency && order.currency !== currency) throw new Error("currency_mismatch");
    const paid = Math.round(Number(object.amount_total ?? object.amount ?? -1));
    if (paid !== expected) throw new Error("amount_mismatch");
    if (object.payment_status && !["paid", "no_payment_required"].includes(object.payment_status)) return; // unverified: no grant
    const claim = await env.DB.prepare(
      "UPDATE shipsite_orders SET status='paid',provider_ref=?,updated_at=? WHERE project_id=? AND order_id=? AND status='pending'"
    ).bind(String(object.payment_intent || object.subscription || object.id || "").slice(0, 120), now(), project, order.order_id).run();
    if (!claim.meta.changes) return; // already granted: business-effect dedupe
    await grant(order, object.subscription || object.payment_intent || object.id);
    return;
  }

  if (type === "charge.refunded") {
    const refundId = String((object.refund && (object.refund.id || object.refund)) || object.id || "").slice(0, 120);
    if (!refundId) throw new Error("missing_refund_id");
    const order = await findByRef(String(object.payment_intent || object.charge || "").slice(0, 120));
    if (!order) return; // not this project's charge: acknowledge, no side effects
    const amount = Math.round(Number(object.amount_refunded ?? object.amount ?? 0));
    const seenRefund = await env.DB.prepare("INSERT OR IGNORE INTO shipsite_refunds(refund_id,order_id,amount_usd_cents,processed_at) VALUES(?,?,?,?)")
      .bind(refundId, order.order_id, amount, now()).run();
    if (!seenRefund.meta.changes) return; // refund-id dedupe
    if (typeof object.amount === "number" && amount < object.amount) return; // partial: keep the entitlement
    await env.DB.prepare("UPDATE shipsite_orders SET status='refunded',updated_at=? WHERE project_id=? AND order_id=? AND status='paid'")
      .bind(now(), project, order.order_id).run();
    await revoke(order);
    return;
  }

  if (type.startsWith("customer.subscription.")) {
    const order = (await findOrder(orderId)) || (await findByRef(String(object.id || "").slice(0, 120)));
    if (!order) return;
    if (["active", "trialing"].includes(object.status)) await grant(order, object.id);
    else if (["canceled", "unpaid", "incomplete_expired"].includes(object.status)) await revoke(order);
    return;
  }
  // Unrelated notification: acknowledge without side effects.
}
