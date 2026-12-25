-- Stripe fulfillment (owner-accounts.md, "Payments"): orders persisted before the
-- checkout redirect, entitlements granted only from a verified event matched to
-- that exact order, and dedupe of event ids across /api/pay/webhook and the
-- platform relay (lib/shipsite-relay.mjs writes shipsite_relay_events).
CREATE TABLE IF NOT EXISTS shipsite_orders (
  order_id TEXT NOT NULL,
  project_id TEXT NOT NULL,
  user_sub TEXT,
  user_email TEXT,
  tier_id TEXT NOT NULL,
  billing_period TEXT NOT NULL,
  amount_usd_cents INTEGER NOT NULL,
  currency TEXT NOT NULL DEFAULT 'usd',
  status TEXT NOT NULL DEFAULT 'pending',
  provider_ref TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  PRIMARY KEY (project_id, order_id)
);
CREATE INDEX IF NOT EXISTS orders_provider_ref ON shipsite_orders(project_id, provider_ref);

CREATE TABLE IF NOT EXISTS shipsite_entitlements (
  project_id TEXT NOT NULL,
  order_id TEXT NOT NULL,
  user_sub TEXT,
  user_email TEXT,
  tier_id TEXT NOT NULL,
  billing_period TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'active',
  granted_at TEXT NOT NULL,
  PRIMARY KEY (project_id, order_id)
);
CREATE INDEX IF NOT EXISTS entitlements_user ON shipsite_entitlements(project_id, user_sub);

-- Event-id dedupe shared by the site webhook and the relay mount: a retried
-- delivery is acknowledged with {received:true} and no side effects.
CREATE TABLE IF NOT EXISTS shipsite_pay_events (
  event_id TEXT PRIMARY KEY,
  event_type TEXT NOT NULL,
  processed_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS shipsite_relay_events (
  event_id TEXT PRIMARY KEY,
  event_type TEXT NOT NULL,
  processed_at_ms INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS shipsite_refunds (
  refund_id TEXT PRIMARY KEY,
  order_id TEXT NOT NULL,
  amount_usd_cents INTEGER NOT NULL DEFAULT 0,
  processed_at TEXT NOT NULL
);
