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

-- Kept outside the snapshot JSON so an ordinary content restore never
-- inherits the original connection or changes the origin of a new edit.
CREATE TABLE IF NOT EXISTS mcp_revisions (
  revision INTEGER PRIMARY KEY REFERENCES revisions(id),
  account INTEGER NOT NULL REFERENCES users(id),
  proposal INTEGER NOT NULL UNIQUE,
  submitted INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS mcp_clients (
  client TEXT PRIMARY KEY NOT NULL,
  redirects TEXT NOT NULL,
  method TEXT NOT NULL,
  secretHash TEXT,
  stamp INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS mcp_grants (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  client TEXT NOT NULL REFERENCES mcp_clients(client),
  account INTEGER REFERENCES users(id),
  redirect TEXT NOT NULL,
  resource TEXT NOT NULL,
  challenge TEXT NOT NULL,
  state TEXT,
  writable INTEGER NOT NULL,
  requestHash TEXT UNIQUE,
  codeHash TEXT UNIQUE,
  accessHash TEXT UNIQUE,
  refreshHash TEXT UNIQUE,
  accessUntil INTEGER,
  stamp INTEGER NOT NULL,
  expires INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS by_mcp_account ON mcp_grants(account,expires);
-- No row for a legacy grant. New grants can browse public pages, but only
-- explicit approval with the content permission allows proposing edits.
CREATE TABLE IF NOT EXISTS mcp_content_access (
  connection INTEGER PRIMARY KEY REFERENCES mcp_grants(id) ON DELETE CASCADE,
  writable INTEGER NOT NULL CHECK (writable IN (0,1))
);
CREATE TABLE IF NOT EXISTS mcp_used_refresh (
  digest TEXT PRIMARY KEY NOT NULL,
  connection INTEGER NOT NULL REFERENCES mcp_grants(id) ON DELETE CASCADE
);
CREATE TABLE IF NOT EXISTS mcp_proposals (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  connection INTEGER NOT NULL REFERENCES mcp_grants(id) ON DELETE CASCADE,
  version INTEGER NOT NULL REFERENCES revisions(id),
  intro TEXT NOT NULL,
  stamp INTEGER NOT NULL,
  expires INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS mcp_edits (
  proposal INTEGER PRIMARY KEY REFERENCES mcp_proposals(id) ON DELETE CASCADE,
  edits TEXT NOT NULL CHECK (json_type(edits)='array' AND json_array_length(edits)>0)
);
CREATE TRIGGER IF NOT EXISTS reset_mcp_user AFTER UPDATE ON users
WHEN OLD.password<>NEW.password OR OLD.active<>NEW.active OR OLD.role<>NEW.role OR OLD.email<>NEW.email
BEGIN
  DELETE FROM mcp_grants WHERE account=OLD.id;
END;
CREATE TRIGGER IF NOT EXISTS reset_mcp_role AFTER UPDATE ON roles
WHEN OLD.permissions<>NEW.permissions OR OLD.archived<>NEW.archived
BEGIN
  DELETE FROM mcp_grants WHERE account IN (SELECT id FROM users WHERE role=OLD.id);
END;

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
CREATE TABLE IF NOT EXISTS content_snapshots (digest TEXT PRIMARY KEY, fields TEXT NOT NULL);
