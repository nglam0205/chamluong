# Chấm công & Lương — Cloudflare Workers + D1

Ứng dụng chấm công / tính lương chạy trên Cloudflare Workers, dữ liệu lưu trong
Cloudflare D1 (SQLite serverless). Giao diện React được build tĩnh và phục vụ qua
Workers Assets.

## Yêu cầu

- Node.js >= 20 (khuyến nghị 22)
- Tài khoản Cloudflare + `wrangler` (đã có trong devDependencies)
- Đã đăng nhập wrangler: `npx wrangler login`

## Cấu trúc

| Đường dẫn | Mô tả |
| --- | --- |
| `src/worker.js` | Entrypoint Worker: toàn bộ API `/api/*`, phục vụ assets |
| `server/attendance.mjs` | Hàm tính công / xuất báo cáo dùng chung |
| `migrations/*.sql` | Schema & seed D1 |
| `src/` | Giao diện React (Vite) |
| `dist/` | Kết quả build giao diện, được cấu hình làm `[assets].directory` |
| `scripts/smoke.mjs` | Smoke test end-to-end bằng `fetch` |

> Lưu ý: bản Node.js cũ (`server/index.mjs`, `node:http`, `node:sqlite`, ghi file
> backup xuống đĩa) đã được thay thế hoàn toàn bởi Worker + D1.

## Cài đặt lần đầu

```bash
npm install
npm run db:create
```

Lệnh `db:create` in ra `database_id`. Mở `wrangler.toml`, thay
`REPLACE_WITH_ID_AFTER_CREATE` bằng ID đó:

```toml
[[d1_databases]]
binding = "DB"
database_name = "chamluong"
database_id = "xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx"
```

Sau đó apply migration lên D1 remote:

```bash
npm run db:migrate:remote
```

## Secrets

Không đưa token/mật khẩu vào `wrangler.toml`. Dùng `wrangler secret put`:

```bash
npx wrangler secret put CHAMLUONG_USERNAME
npx wrangler secret put CHAMLUONG_PASSWORD
```

- `CHAMLUONG_USERNAME` / `CHAMLUONG_PASSWORD`: tài khoản admin được tạo lazy ở
  request đầu tiên **nếu bảng `users` đang rỗng**. Nếu không set, mặc định là
  `admin` / `chamluong`.

Thứ tự khuyến nghị cho lần đầu: tạo D1 → apply migration remote → `npm run deploy`
để tạo Worker → `wrangler secret put ...` → mở ứng dụng. Nếu Worker chưa tồn tại,
`wrangler secret put` có thể báo lỗi; khi đó deploy trước rồi set secret và deploy
lại. Lưu ý: secret chỉ dùng để tạo user **khi bảng `users` còn rỗng**; nếu admin
đã được tạo với mật khẩu mặc định, hãy đổi mật khẩu trong giao diện (secret
`CHAMLUONG_PASSWORD` không ghi đè user đã tồn tại).

> ⚠️ **Bắt buộc:** ngay sau lần deploy đầu, đăng nhập và đổi mật khẩu admin mặc
> định tại **Cài đặt → Tài khoản & bảo mật**. Không để mật khẩu `chamluong` trên
> production.

## Chạy local

```bash
npm run build            # build giao diện vào dist/
npm run db:migrate:local # apply migrations vào D1 local (.wrangler/state)
npm run dev:worker       # wrangler dev, mặc định http://localhost:8787
```

Tuỳ chọn: sao chép `.dev.vars.example` thành `.dev.vars` để đặt biến môi trường
local (file này đã nằm trong `.gitignore`).

### Smoke test

Mở terminal khác khi `npm run dev:worker` đang chạy:

```bash
npm run smoke
```

Script tự động: login → lấy CSRF → CRUD shift → batch → template → settings →
backup → restore → đổi mật khẩu (rồi khôi phục) → logout. Có thể chạy lặp lại
nhiều lần; dữ liệu được khôi phục từ backup ở cuối mỗi lần.

Đổi địa chỉ / tài khoản test:

```bash
SMOKE_BASE_URL=http://127.0.0.1:8787 SMOKE_USERNAME=admin SMOKE_PASSWORD=... npm run smoke
```

## Deploy

```bash
npm run db:migrate:remote
npm run deploy
```

`npm run deploy` tự chạy `npm run build` trước khi `wrangler deploy`.

Sau deploy, mở URL Workers, đăng nhập, đổi mật khẩu admin ngay.

## API

Toàn bộ endpoint và hình dạng JSON giữ nguyên như bản Node.js cũ:

| Method | Endpoint | Ghi chú |
| --- | --- | --- |
| GET | `/api/auth/status` | Trả `authenticated`, `username`, `csrfToken` |
| POST | `/api/auth/login` | Set cookie `chamluong_session` |
| PUT | `/api/auth/password` | Cần đăng nhập + CSRF |
| POST | `/api/auth/logout` | Cần đăng nhập + CSRF |
| GET | `/api/data` | shifts + templates + settings |
| POST | `/api/shifts` | Tạo/cập nhật shift (upsert) |
| DELETE | `/api/shifts/:id` | Xoá shift |
| POST | `/api/shifts/batch` | Batch bằng `env.DB.batch()` (atomic) |
| DELETE | `/api/shifts` | Xoá toàn bộ shift |
| POST | `/api/templates` | Tạo/cập nhật mẫu ca |
| DELETE | `/api/templates/:id` | Xoá mẫu ca |
| PUT | `/api/settings` | Lưu settings `main` |
| GET | `/api/backup` | Trả JSON backup (không ghi đĩa) |
| POST | `/api/restore` | Restore bằng `env.DB.batch()` (atomic) |

## Backup & restore

- `GET /api/backup` chỉ trả JSON; **không còn ghi file** xuống `data/backups/`.
  Giao diện dùng `fetch` + `Blob` để tải file về máy người dùng.
- `POST /api/restore` thay thế toàn bộ shifts/templates/settings bằng dữ liệu
  backup; chạy trong một batch atomic của D1.
- Không có R2 trong bản này. Nếu cần lưu backup trên cloud, có thể bổ sung
  binding R2 và upload file trong endpoint `/api/backup` sau khi được xác nhận.

## Ghi chú kỹ thuật

- Không dùng `node:http`, `node:sqlite`, `node:fs`, `node:url` trong Worker.
- `node:crypto` (`scryptSync`, `timingSafeEqual`, `randomBytes`) chạy được nhờ
  `nodejs_compat`.
- Không có top-level I/O; user admin được tạo lazy trong `ensureInitialUser`.
- D1 không hỗ trợ `BEGIN/COMMIT` qua API chuẩn; các thao tác nhiều bước dùng
  `env.DB.batch()`.
- Schema D1 nằm trong `migrations/`, không còn `db.exec` inline.
