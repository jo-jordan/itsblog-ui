-- AI 日报: news items gathered from RSS/Atom feeds twice a day, the owner's
-- favourites and a log of every refresh. Statements are idempotent.

CREATE TABLE IF NOT EXISTS news_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  url TEXT NOT NULL UNIQUE,
  source TEXT NOT NULL,
  -- Language the item is shown in (zh, en) and the one it was written in
  lang TEXT NOT NULL,
  original_lang TEXT NOT NULL,
  title TEXT NOT NULL,
  summary TEXT NOT NULL DEFAULT '',
  -- Original title/summary of an item that was (or still is to be) translated
  original_title TEXT,
  original_summary TEXT,
  translated INTEGER NOT NULL DEFAULT 1,
  image TEXT,
  image_checked INTEGER NOT NULL DEFAULT 0,
  category TEXT NOT NULL DEFAULT 'industry',
  published_at TEXT NOT NULL,
  -- Calendar day of published_at in Asia/Shanghai, the archive's bucket
  day TEXT NOT NULL,
  fetched_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_news_day ON news_items(day, published_at);
CREATE INDEX IF NOT EXISTS idx_news_pending ON news_items(translated, image_checked);

CREATE TABLE IF NOT EXISTS news_favorites (
  item_id INTEGER PRIMARY KEY REFERENCES news_items(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS news_runs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  trigger TEXT NOT NULL,
  started_at TEXT NOT NULL,
  finished_at TEXT,
  added INTEGER NOT NULL DEFAULT 0,
  -- JSON array of { source, error } for feeds that failed
  errors TEXT NOT NULL DEFAULT '[]'
);
