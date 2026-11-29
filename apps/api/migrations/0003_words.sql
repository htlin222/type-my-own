CREATE TABLE words (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  word TEXT NOT NULL,
  meaning TEXT NOT NULL DEFAULT '',
  sentence TEXT NOT NULL DEFAULT '',
  book_id TEXT,
  reps INTEGER NOT NULL DEFAULT 0,
  interval_days INTEGER NOT NULL DEFAULT 0,
  ease REAL NOT NULL DEFAULT 2.3,
  lapses INTEGER NOT NULL DEFAULT 0,
  due_at INTEGER NOT NULL,
  created_at INTEGER NOT NULL,
  UNIQUE (user_id, word)
);
CREATE INDEX words_user_due ON words(user_id, due_at);
