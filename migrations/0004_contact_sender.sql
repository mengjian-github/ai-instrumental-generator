-- Scope the inbox anti-spam budget per sender (IP + email), not per bare IP:
-- visitors sharing one NAT/runner IP must not spend each other's daily quota.
-- A loose IP-level flood cap is kept alongside the per-sender limits.
ALTER TABLE inbox_guard ADD COLUMN ip TEXT NOT NULL DEFAULT '';
CREATE INDEX IF NOT EXISTS guard_ip ON inbox_guard(ip,ts);
