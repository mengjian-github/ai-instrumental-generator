-- Google sign-in with the site's own OAuth client (owner-accounts.md, Sign-in).
-- Accounts and sessions live in the site's D1; shipsite_sessions matches the QA
-- fixture contract (id, token_hash = SHA-256 hex of the cookie token, user_sub,
-- user_email, expires_at ISO).
CREATE TABLE IF NOT EXISTS shipsite_users (
  sub TEXT PRIMARY KEY,
  email TEXT NOT NULL,
  name TEXT,
  picture TEXT,
  created_at TEXT NOT NULL,
  last_login_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS shipsite_sessions (
  id TEXT PRIMARY KEY,
  token_hash TEXT NOT NULL UNIQUE,
  user_sub TEXT NOT NULL,
  user_email TEXT NOT NULL,
  expires_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS sessions_expiry ON shipsite_sessions(expires_at);
