PRAGMA foreign_keys = ON;
PRAGMA busy_timeout = 5000;

CREATE TABLE IF NOT EXISTS roles (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL UNIQUE COLLATE NOCASE,
  permissions TEXT NOT NULL,
  archived INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE COLLATE NOCASE,
  role INTEGER NOT NULL REFERENCES roles(id),
  active INTEGER NOT NULL,
  password TEXT NOT NULL
);
-- Requests cannot authenticate or hold privileges. Never reuse a reviewed ID.
CREATE TABLE IF NOT EXISTS registrations (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE COLLATE NOCASE,
  passwordHash TEXT NOT NULL,
  reference INTEGER NOT NULL,
  stamp INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS sessions (
  token TEXT PRIMARY KEY,
  user INTEGER NOT NULL REFERENCES users(id),
  expires INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS notification_settings (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  recipient TEXT NOT NULL DEFAULT ''
);
INSERT OR IGNORE INTO notification_settings (id) VALUES (1);

CREATE TABLE IF NOT EXISTS revisions (
  id INTEGER PRIMARY KEY,
  kind TEXT NOT NULL,
  entity INTEGER NOT NULL,
  actorId INTEGER REFERENCES users(id),
  actor TEXT NOT NULL,
  stamp INTEGER NOT NULL,
  before TEXT NOT NULL,
  after TEXT NOT NULL,
  source INTEGER REFERENCES revisions(id),
  passwordChanged INTEGER NOT NULL,
  changes TEXT
);
CREATE INDEX IF NOT EXISTS by_entity ON revisions(kind,entity,id);
CREATE INDEX IF NOT EXISTS by_revision_time ON revisions(stamp DESC,id DESC);

-- Only the trusted MCP adapter may attest the identity behind a new commit.
CREATE TABLE IF NOT EXISTS deployment_attributions (
  sha TEXT PRIMARY KEY NOT NULL CHECK (length(sha)=40 AND sha NOT GLOB '*[^0-9a-f]*'),
  actorId INTEGER NOT NULL REFERENCES users(id),
  actor TEXT NOT NULL,
  stamp INTEGER NOT NULL
);

-- Only public build files. Identical images, fonts and other assets are stored once.
CREATE TABLE IF NOT EXISTS assets (digest TEXT PRIMARY KEY, bytes BLOB NOT NULL);
CREATE TABLE IF NOT EXISTS builds (digest TEXT PRIMARY KEY, manifest TEXT NOT NULL);
