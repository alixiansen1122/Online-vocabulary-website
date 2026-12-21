CREATE TABLE accounts (
  user_id TEXT PRIMARY KEY, login TEXT NOT NULL UNIQUE, salt TEXT NOT NULL,
  verifier TEXT NOT NULL, admin INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);
CREATE TABLE sessions (
  token_hash TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES accounts(user_id), expires INTEGER NOT NULL
);
CREATE INDEX session_expiry ON sessions(expires);
CREATE TABLE user_states (
  user_id TEXT PRIMARY KEY REFERENCES accounts(user_id), state_json TEXT NOT NULL,
  version INTEGER NOT NULL, updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  backup_version INTEGER NOT NULL DEFAULT 0, backup_day TEXT NOT NULL DEFAULT ''
);
CREATE TABLE custom_books (
  user_id TEXT NOT NULL REFERENCES accounts(user_id), id TEXT NOT NULL, title TEXT NOT NULL,
  word_count INTEGER NOT NULL, object_key TEXT NOT NULL, updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (user_id, id)
);
CREATE TABLE history (
  seq INTEGER PRIMARY KEY AUTOINCREMENT, user_id TEXT NOT NULL REFERENCES accounts(user_id),
  day TEXT NOT NULL, part INTEGER NOT NULL, events TEXT, object_key TEXT,
  totals TEXT NOT NULL, count INTEGER NOT NULL,
  UNIQUE (user_id, day, part), CHECK ((events IS NULL) <> (object_key IS NULL))
);
CREATE INDEX history_cursor ON history(user_id, seq);
CREATE INDEX history_archive ON history(day) WHERE object_key IS NULL;
