-- Row cấu hình Telegram mặc định.
-- SQL migration không đọc được biến môi trường, nên token/giờ từ
-- CHAMLUONG_TELEGRAM_TOKEN / CHAMLUONG_TELEGRAM_TIME được áp dụng lazy
-- trong src/worker.js (ensureInitialUser) nếu row chưa có token.
INSERT OR IGNORE INTO settings(key, data) VALUES
  ('telegram', '{"botToken":"","enabled":true,"notifyTime":"23:59"}');

INSERT OR IGNORE INTO migrations(id, applied_at) VALUES (3, datetime('now'));
