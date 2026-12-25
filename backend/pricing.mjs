// Approved pricing contract (.shipsite/plan/offline-checkout.json, pricing.md),
// used by checkout price lookup and by fulfillment validation. Sales are closed
// on this free-first site: nothing here starts a checkout; it only maps an
// approved tier + period to the price it would charge with.
export const PLANS = [
  { planId: "creator", interval: "month", amountUsd: 9 },
  { planId: "creator-year", interval: "year", amountUsd: 90 },
  { planId: "studio", interval: "month", amountUsd: 15 },
  { planId: "studio-year", interval: "year", amountUsd: 150 },
];

const PRICE_VAR = (planId, interval) => {
  // creator/month → STRIPE_PRICE_CREATOR_MONTH; creator-year/year →
  // STRIPE_PRICE_CREATOR_YEAR (the plan id already ends with its period).
  const base = planId.endsWith(`-${interval}`) ? planId : `${planId}-${interval}`;
  return `STRIPE_PRICE_${base.replaceAll("-", "_").toUpperCase()}`;
};

// Exact mapping only: an unknown plan, a period the plan is not sold in, or a
// tier whose price id the environment does not carry is rejected, never guessed.
export function priceFor(env, planId, interval) {
  const plan = PLANS.find((p) => p.planId === planId);
  if (!plan) throw Object.assign(new Error("unknown_plan"), { code: "unknown_plan" });
  if (plan.interval !== interval) throw Object.assign(new Error("wrong_interval"), { code: "wrong_interval" });
  const priceId = env ? env[PRICE_VAR(plan.planId, plan.interval)] : null;
  if (typeof priceId !== "string" || !priceId) throw Object.assign(new Error("missing_price"), { code: "missing_price" });
  return { plan, priceId };
}

export function amountCents(planId) {
  const plan = PLANS.find((p) => p.planId === planId);
  return plan ? Math.round(plan.amountUsd * 100) : null;
}

// Every checkout session, subscription and one-off payment this site creates
// carries the same three metadata keys (owner-accounts.md): they are what
// fulfillStripeEvent matches the event against.
export function checkoutMetadata(env, orderId, tierId, extra = {}) {
  const projectId = env.SHIPSITE_PROJECT_ID;
  if (!projectId) throw new Error("missing_project_id");
  return { shipsite_project_id: projectId, order_id: orderId, shipsite_tier_id: tierId, ...extra };
}
