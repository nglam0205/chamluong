# Chấm công

Ứng dụng chạy độc lập bằng một tiến trình Node.js. Không cần web server riêng.

```bash
npm install
npm run build
node dist/index.js
```

Mở `http://localhost:3000` trong trình duyệt. Dữ liệu SQLite được tạo tại
`data/chamluong.sqlite`; các bản sao lưu JSON do API tạo được giữ tại
`data/backups/`.

Lần chạy đầu tạo tài khoản cục bộ `admin` với mật khẩu `chamluong`. Để đặt
thông tin khác ngay từ đầu, truyền biến môi trường trước lần chạy đầu:

```bash
CHAMLUONG_USERNAME=ten_cua_ban CHAMLUONG_PASSWORD=mat_khau_cua_ban node dist/index.js
```

Tùy chọn `PORT` đổi cổng (mặc định `3000`) và `CHAMLUONG_DATA_DIR` đổi nơi lưu dữ liệu.

Khi đăng nhập, chọn **Nhớ đăng nhập trên thiết bị này** để giữ phiên trong tối đa 10 năm.
Mật khẩu và đăng xuất nằm trong mục **Tài khoản & bảo mật** của trang Cài đặt.

## Bot Telegram

Ứng dụng có bot Telegram để nhận thông báo chấm công và tra cứu bảng công,
bảng lương ngay trong chat.

1. Mở Telegram, nhắn **@BotFather**, gửi `/newbot` và làm theo hướng dẫn để lấy
   **bot token**.
2. Trong ứng dụng, mở **Cài đặt → Bot Telegram**, dán token và bấm
   **Lưu & kết nối**.
3. Mở bot vừa tạo, gửi lệnh `/start MÃ_ĐĂNG_KÝ` (mã hiển thị trong ứng dụng).
   Mỗi tài khoản chỉ cần đăng ký một lần.

Bot tự gửi bảng công vào **23:59** hằng ngày (đổi được trong Cài đặt). Giờ này
tính theo múi giờ của máy chủ; đặt biến `TZ=Asia/Ho_Chi_Minh` nếu cần.

Các lệnh hỗ trợ trong chat:

| Lệnh | Chức năng |
| --- | --- |
| `/start <mã>` | Đăng ký nhận thông báo |
| `/homnay` | Bảng công hôm nay |
| `/thang [MM/YYYY]` | Bảng công tháng, giống chức năng xuất text |
| `/luong [MM/YYYY]` | Tóm tắt lương + file CSV chi tiết |
| `/excel [MM/YYYY]` | Xuất bảng lương Excel |
| `/huy` | Hủy đăng ký |
| `/help` | Xem trợ giúp |

Có thể cấu hình bot từ biến môi trường ở lần chạy đầu:

```bash
CHAMLUONG_TELEGRAM_TOKEN=123456:ABC... CHAMLUONG_TELEGRAM_TIME=23:59 node dist/index.js
```

Token được lưu trong SQLite trên máy chủ và không gửi lại cho trình duyệt.
Mã đăng ký giúp người lạ không thể đăng ký nhận dữ liệu chấm công của bạn.

