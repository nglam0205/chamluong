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
