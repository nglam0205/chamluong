-- 5 mẫu ca mặc định của ứng dụng.
INSERT OR IGNORE INTO templates(id, data, start, name) VALUES
  ('tpl-morning',   '{"id":"tpl-morning","name":"Ca sáng","type":"morning","start":"06:00","end":"12:00"}',   '06:00', 'Ca sáng'),
  ('tpl-afternoon', '{"id":"tpl-afternoon","name":"Ca chiều","type":"afternoon","start":"13:00","end":"18:00"}', '13:00', 'Ca chiều'),
  ('tpl-evening',   '{"id":"tpl-evening","name":"Ca tối","type":"evening","start":"18:00","end":"22:00"}',   '18:00', 'Ca tối'),
  ('tpl-night',     '{"id":"tpl-night","name":"Ca đêm","type":"night","start":"22:00","end":"06:00"}',       '22:00', 'Ca đêm'),
  ('tpl-office',    '{"id":"tpl-office","name":"Hành chính","type":"office","start":"08:00","end":"17:00"}',  '08:00', 'Hành chính');

INSERT OR IGNORE INTO migrations(id, applied_at) VALUES (2, datetime('now'));
