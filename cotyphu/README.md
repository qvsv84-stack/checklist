# Cờ Tỷ Phú

Game cờ tỷ phú vòng quanh Việt Nam cho 2 đến 4 người: chơi với máy, chơi online bằng mã phòng, ghép trận xếp hạng. Có tiếng Việt và tiếng Anh, chạy trên điện thoại và máy tính.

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
| `npm test` | Luật chơi, 1.200 ván máy tự đấu, server online, bảo mật. Đặt `TEST_DATABASE_URL` để chạy thêm phần PostgreSQL |
| `npm run e2e` | Trình duyệt thật: tutorial, ván với máy, ván online hai người có rớt mạng. Cần `npm run build` trước và có Chrome (hoặc `CHANNEL=msedge`) |

GitHub Actions chạy tất cả các bước này khi có pull request đụng tới thư mục `cotyphu`.

## Triển khai

Game là **một** container Node.js phục vụ cả web lẫn WebSocket, kèm PostgreSQL. Vercel không hợp vì server phải chạy liên tục và giữ ván đấu trong bộ nhớ.

### Máy chủ riêng (VPS)

1. Chép `.env.example` thành `.env`, điền `DB_PASSWORD` và `JWT_SECRET` (tạo bằng `openssl rand -hex 32`), đặt `TRUST_PROXY=1`.
2. `docker compose up -d --build`
3. Đặt HTTPS phía trước. Với Caddy chỉ cần: `ten-mien.vn { reverse_proxy localhost:8080 }`. Chặn cổng 8080 từ bên ngoài.

HTTPS là bắt buộc: ở chế độ production, cookie đăng nhập chỉ gửi qua HTTPS (trừ `localhost`).

### Dịch vụ có sẵn (Render, Railway, Fly.io...)

Tạo dịch vụ web từ `Dockerfile`, thư mục gốc `cotyphu`, thêm PostgreSQL, rồi đặt biến môi trường. Chạy đúng **một** bản (instance) và tắt tự động nhân bản.

| Biến | Bắt buộc | Ý nghĩa |
| --- | --- | --- |
| `DATABASE_URL` | Có | Chuỗi kết nối PostgreSQL |
| `JWT_SECRET` | Có | Tối thiểu 32 ký tự. Đổi giá trị này là mọi người chơi mất phiên |
| `TRUST_PROXY` | Khi có proxy | `1` để lấy đúng IP. Chỉ bật khi proxy tự ghi `X-Forwarded-For` |
| `ALLOWED_ORIGINS` | Không | Tên miền khác được phép kết nối, cách nhau bằng dấu phẩy |
| `METRICS_TOKEN` | Không | Bật `/metrics` (Prometheus), gọi kèm `Authorization: Bearer <token>` |

Bảng dữ liệu tự tạo khi khởi động. Cập nhật phiên bản: server lưu các ván đang chơi khi nhận SIGTERM, bản mới nạp lại và người chơi tự kết nối lại. Sao lưu bằng `pg_dump`.
