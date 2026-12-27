# Cờ Tỷ Phú và Tiến Lên

Hai game cho 2 đến 4 người, chung một server, chạy trên điện thoại và máy tính.

- **Cờ Tỷ Phú** (`/`): vòng quanh Việt Nam, chơi với máy, chơi online bằng mã phòng, ghép trận xếp hạng. Có tiếng Việt và tiếng Anh.
- **Tiến Lên** (`/tienlen/`): Tiến Lên miền Nam online, tập với máy, xu và shop trang trí. Xem [docs/tien-len.md](docs/tien-len.md).

Kiến trúc và lý do chọn: [docs/kien-truc.md](docs/kien-truc.md). Phần chưa làm: [docs/lo-trinh.md](docs/lo-trinh.md). Luật chơi nằm ngay trong game, mục **Luật chơi**.

## Chạy trên máy

Cần Node.js 24 trở lên.

```
npm install
npm run build
npm start
```

Mở http://localhost:8080. Không có `DATABASE_URL` thì dữ liệu nằm trong bộ nhớ và mất khi tắt server.

Khi sửa giao diện, chạy `npm run dev:server` và `npm run dev:web` ở hai cửa sổ rồi mở địa chỉ Vite in ra.

## Kiểm thử

| Lệnh | Kiểm tra gì |
| --- | --- |
| `npm run typecheck` | Kiểu dữ liệu |
| `npm test` | Luật chơi, ván máy tự đấu của cả hai game, server online, bảo mật. Đặt `TEST_DATABASE_URL` để chạy thêm phần PostgreSQL |
| `npm run e2e` | Trình duyệt thật: ván với máy, ván online, shop, mở game trong app. Cần `npm run build` trước và có Chrome (hoặc `CHANNEL=msedge`) |

GitHub Actions chạy tất cả các bước này khi có pull request đụng tới thư mục `cotyphu`.

## Triển khai

Game là **một** container Node.js phục vụ cả web lẫn WebSocket, kèm PostgreSQL. Vercel không hợp vì server phải chạy liên tục và giữ ván đấu trong bộ nhớ.

### Máy chủ riêng (VPS)

1. Chép `.env.example` thành `.env`, điền `DB_PASSWORD` và `JWT_SECRET` (tạo bằng `openssl rand -hex 32`), đặt `CLIENT_IP_HEADER=x-forwarded-for`.
2. `docker compose up -d --build`
3. Đặt HTTPS phía trước. Với Caddy chỉ cần: `ten-mien.vn { reverse_proxy localhost:8080 }`. Chặn cổng 8080 từ bên ngoài.

HTTPS là bắt buộc: ở chế độ production, cookie đăng nhập chỉ gửi qua HTTPS (trừ `localhost`).

### Miễn phí: Render và Neon

Render chạy server, Neon giữ dữ liệu. Cấu hình có sẵn trong `render.yaml` ở gốc repo.

1. Ở [neon.com](https://neon.com), tạo project vùng Singapore và chép **Connection string** (tắt *Connection pooling*).
2. Ở Render, chọn **New > Blueprint**, chọn repo này và nhánh có `render.yaml`, dán chuỗi trên vào `DATABASE_URL`.

Giới hạn (theo trang chính thức, tháng 12/2026): server ngủ sau 15 phút không ai dùng và mất khoảng một phút để thức; Render có thể khởi động lại bất cứ lúc nào; 5 GB băng thông mỗi tháng. Neon có 1 GB dữ liệu và 100 giờ tính toán (CU-hour) mỗi tháng.

### Dịch vụ khác (Railway, Fly.io...)

Tạo dịch vụ web từ `Dockerfile`, thư mục gốc `cotyphu`, thêm PostgreSQL, rồi đặt biến môi trường. Chạy đúng **một** bản (instance) và tắt tự động nhân bản.

| Biến | Bắt buộc | Ý nghĩa |
| --- | --- | --- |
| `DATABASE_URL` | Có | Chuỗi kết nối PostgreSQL |
| `JWT_SECRET` | Có | Tối thiểu 32 ký tự. Đổi giá trị này là mọi người chơi mất phiên |
| `CLIENT_IP_HEADER` | Khi có proxy | Tên header mà proxy ghi IP người chơi: `cf-connecting-ip` trên Render, `x-forwarded-for` với Caddy hoặc Nginx. Bỏ trống khi không có proxy |
| `APP_SUPABASE_URL`, `APP_SUPABASE_KEY`, `APP_ORIGINS` | Không | Cho app Đảo Mèo nhúng game và dùng chung tài khoản. Khóa là khóa anon công khai |
| `ALLOWED_ORIGINS` | Không | Tên miền khác được phép kết nối, cách nhau bằng dấu phẩy |
| `METRICS_TOKEN` | Không | Bật `/metrics` (Prometheus), gọi kèm `Authorization: Bearer <token>` |

Bảng dữ liệu tự tạo khi khởi động. Cập nhật phiên bản: server lưu các ván đang chơi khi nhận SIGTERM, bản mới nạp lại và người chơi tự kết nối lại. Sao lưu bằng `pg_dump`.
