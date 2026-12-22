CREATE TABLE IF NOT EXISTS studio_operators (user_id TEXT PRIMARY KEY);
CREATE TABLE IF NOT EXISTS studio_publications (
 id TEXT NOT NULL, version INTEGER NOT NULL, title TEXT NOT NULL, body TEXT NOT NULL,
 kind TEXT NOT NULL, live INTEGER NOT NULL, updated INTEGER NOT NULL, PRIMARY KEY(id,version)
);
CREATE TABLE IF NOT EXISTS studio_feedback (
 id TEXT PRIMARY KEY, author TEXT NOT NULL, body TEXT NOT NULL, created INTEGER NOT NULL, resolved INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS studio_feedback_author ON studio_feedback(author,created);
CREATE TABLE IF NOT EXISTS studio_usage (metric TEXT PRIMARY KEY, used REAL NOT NULL, quota REAL NOT NULL, updated INTEGER NOT NULL);
