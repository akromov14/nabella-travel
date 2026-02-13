CREATE TABLE IF NOT EXISTS leads (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  phone TEXT NOT NULL,
  destination TEXT,
  adults INTEGER,
  children INTEGER,
  comment TEXT,
  lang TEXT,
  page TEXT,
  created_at TEXT NOT NULL
);
