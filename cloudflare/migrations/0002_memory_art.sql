-- Separate from account privileges and learning history.
CREATE TABLE IF NOT EXISTS art_publishers (user_id TEXT PRIMARY KEY);
CREATE TABLE IF NOT EXISTS reader_art (
  scope TEXT NOT NULL, term TEXT NOT NULL, revision TEXT NOT NULL,
  signature TEXT NOT NULL, previous TEXT, previous_signature TEXT,
  PRIMARY KEY(scope,term)
);
