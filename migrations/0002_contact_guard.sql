CREATE TABLE IF NOT EXISTS inbox_guard (id TEXT PRIMARY KEY, fingerprint TEXT NOT NULL, digest TEXT NOT NULL, ts INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS guard_time ON inbox_guard(ts);
CREATE INDEX IF NOT EXISTS guard_network ON inbox_guard(fingerprint,ts);
CREATE INDEX IF NOT EXISTS guard_digest ON inbox_guard(digest,ts);
