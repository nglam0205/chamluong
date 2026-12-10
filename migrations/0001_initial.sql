-- Schema gốc của ứng dụng Chấm công.
-- D1 tự quản lý journal/WAL nên không cần PRAGMA journal_mode.
-- Không bật PRAGMA foreign_keys để tránh lỗi khi chạy migration trên D1.

CREATE TABLE IF NOT EXISTS migrations (
  id INTEGER PRIMARY KEY,
  applied_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY,
  username TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS sessions (
  id TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  csrf_token TEXT NOT NULL,
  expires_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS shifts (
  id TEXT PRIMARY KEY,
  data TEXT NOT NULL,
  date TEXT NOT NULL,
  start TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS templates (
  id TEXT PRIMARY KEY,
  data TEXT NOT NULL,
  start TEXT NOT NULL,
  name TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  data TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS telegram_chats (
  chat_id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  username TEXT,
  registered_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_shifts_order ON shifts(date, start);
CREATE INDEX IF NOT EXISTS idx_templates_order ON templates(start, name);
CREATE INDEX IF NOT EXISTS idx_sessions_expires ON sessions(expires_at);

INSERT OR IGNORE INTO migrations(id, applied_at) VALUES (1, datetime('now'));
