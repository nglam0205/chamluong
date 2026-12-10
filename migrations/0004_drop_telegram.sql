-- Xoá hoàn toàn dữ liệu Telegram khỏi ứng dụng.
DROP TABLE IF EXISTS telegram_chats;
DELETE FROM settings WHERE key = 'telegram';

INSERT OR IGNORE INTO migrations(id, applied_at) VALUES (4, datetime('now'));
