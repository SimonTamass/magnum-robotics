-- Apply once with the schema owner's credentials. The HTTP process has no DDL rights.
CREATE TABLE IF NOT EXISTS inquiries (
  id TEXT PRIMARY KEY NOT NULL,
  created_ms BIGINT NOT NULL,
  challenge_nonce TEXT NOT NULL UNIQUE,
  payload TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS inquiries_created ON inquiries (created_ms);

CREATE TABLE IF NOT EXISTS inquiry_outbox (
  inquiry_id TEXT NOT NULL REFERENCES inquiries(id) ON DELETE CASCADE,
  recipient TEXT NOT NULL CHECK (recipient IN ('magnum', 'customer')),
  attempts INTEGER NOT NULL DEFAULT 0,
  due_ms BIGINT NOT NULL,
  sent_ms BIGINT,
  PRIMARY KEY (inquiry_id, recipient)
);
CREATE INDEX IF NOT EXISTS inquiry_due ON inquiry_outbox (due_ms) WHERE sent_ms IS NULL;

-- Short-lived, keyed digests only. Never persist addresses in the abuse counters.
CREATE TABLE IF NOT EXISTS inquiry_limits (
  bucket TEXT PRIMARY KEY NOT NULL,
  expires_ms BIGINT NOT NULL,
  hits INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS inquiry_limits_expire ON inquiry_limits (expires_ms);
