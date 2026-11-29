CREATE TABLE users (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  settings TEXT NOT NULL DEFAULT '{}',
  xp INTEGER NOT NULL DEFAULT 0,
  is_public INTEGER NOT NULL DEFAULT 1,
  created_at INTEGER NOT NULL
);

CREATE TABLE books (
  id TEXT PRIMARY KEY,
  owner_id TEXT NOT NULL REFERENCES users(id),
  title TEXT NOT NULL,
  author TEXT NOT NULL DEFAULT '',
  language TEXT NOT NULL DEFAULT '',
  source TEXT NOT NULL,
  source_ref TEXT,
  genre TEXT,
  summary TEXT,
  char_count INTEGER NOT NULL,
  chapter_count INTEGER NOT NULL,
  original_name TEXT,
  shared INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);
CREATE INDEX books_owner ON books(owner_id);
CREATE INDEX books_shared ON books(shared);

CREATE TABLE progress (
  user_id TEXT NOT NULL,
  book_id TEXT NOT NULL,
  chapter INTEGER NOT NULL DEFAULT 0,
  paragraph INTEGER NOT NULL DEFAULT 0,
  position_chars INTEGER NOT NULL DEFAULT 0,
  updated_at INTEGER NOT NULL,
  finished_at INTEGER,
  PRIMARY KEY (user_id, book_id)
);
CREATE INDEX progress_book ON progress(book_id);

CREATE TABLE sessions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  book_id TEXT NOT NULL,
  started_at INTEGER NOT NULL,
  duration_ms INTEGER NOT NULL,
  chars INTEGER NOT NULL,
  keystrokes INTEGER NOT NULL,
  errors INTEGER NOT NULL,
  wpm REAL NOT NULL,
  xp INTEGER NOT NULL,
  day TEXT NOT NULL
);
CREATE INDEX sessions_user_day ON sessions(user_id, day);
CREATE INDEX sessions_user_started ON sessions(user_id, started_at);

CREATE TABLE ngrams (
  user_id TEXT NOT NULL,
  gram TEXT NOT NULL,
  count INTEGER NOT NULL DEFAULT 0,
  errors INTEGER NOT NULL DEFAULT 0,
  ms INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (user_id, gram)
);

CREATE TABLE highlights (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  book_id TEXT NOT NULL,
  chapter INTEGER NOT NULL,
  paragraph INTEGER NOT NULL,
  start INTEGER NOT NULL,
  "end" INTEGER NOT NULL,
  quote TEXT NOT NULL,
  note TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL
);
CREATE INDEX highlights_user_book ON highlights(user_id, book_id);

CREATE TABLE follows (
  follower_id TEXT NOT NULL,
  followee_id TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (follower_id, followee_id)
);
