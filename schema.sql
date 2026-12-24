-- ScndHand site analytics (Cloudflare D1). Apply with:
--   npx wrangler d1 execute scndhand-stats --remote --file=schema.sql
CREATE TABLE IF NOT EXISTS site_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ','now')),
  type TEXT NOT NULL CHECK (type IN ('view','click')),
  path TEXT NOT NULL,
  label TEXT,
  href TEXT,
  referrer_host TEXT,
  visitor TEXT NOT NULL,
  device TEXT,
  country TEXT,
  city TEXT,
  network TEXT,
  visit_n INTEGER,
  campaign TEXT
);
CREATE INDEX IF NOT EXISTS site_events_created ON site_events (created_at);
CREATE INDEX IF NOT EXISTS site_events_visitor ON site_events (visitor, created_at);

-- Bots: logged on the server (they rarely run JavaScript). Full IP kept for bots only.
CREATE TABLE IF NOT EXISTS bot_hits (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ','now')),
  bot TEXT NOT NULL,
  category TEXT NOT NULL,
  path TEXT NOT NULL,
  blocked INTEGER NOT NULL DEFAULT 0,
  user_agent TEXT,
  ip TEXT,
  country TEXT,
  network TEXT
);
CREATE INDEX IF NOT EXISTS bot_hits_created ON bot_hits (created_at);

-- App usage, only from people who said yes in the app (Settings → Features). Anonymous: a
-- random install code (not tied to a name or email), app version, system and what was used.
-- Never call content, names, emails, titles or IP addresses.
CREATE TABLE IF NOT EXISTS app_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ','now')),
  install TEXT NOT NULL,
  version TEXT,
  os TEXT,
  lang TEXT,
  event TEXT NOT NULL,
  detail TEXT,
  value REAL,
  country TEXT
);
CREATE INDEX IF NOT EXISTS app_events_created ON app_events (created_at);
CREATE INDEX IF NOT EXISTS app_events_install ON app_events (install, created_at);

-- People who set up the app: the name and email they typed on the welcome screen (the app says so there).
-- Lets Francisco add them as Google sign-in users and contact them.
CREATE TABLE IF NOT EXISTS signups (
  email TEXT PRIMARY KEY,
  name TEXT,
  os TEXT,
  version TEXT,
  lang TEXT,
  country TEXT,
  news INTEGER DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ','now')),
  last_seen TEXT
);
