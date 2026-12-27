# Kiến trúc

```
common/   Thứ mọi game cùng cần: bộ sinh số, cấp độ máy, lỗi sai luật.
engine/   Luật và AI của Cờ Tỷ Phú. Hàm thuần, chỉ dùng common.
tienlen/  Luật và AI của Tiến Lên. Hàm thuần, chỉ dùng common.
protocol/ Tin nhắn, giới hạn và nhịp hoạt cảnh mà server và web cùng dùng.
server/   Fastify + WebSocket. Quyết định mọi kết quả online, lưu PostgreSQL.
web/      React, mỗi game một trang. Ván Cờ Tỷ Phú với máy chạy engine ngay trong trình duyệt.
e2e/      Kiểm thử bằng trình duyệt thật.
```

**Một sảnh, nhiều game.** `server/src/lobby.ts` chỉ biết phòng, ghế, kết nối và đồng hồ. Mỗi game là một `GameKind` (`server/src/kind.ts`). Thêm game thì không phải sửa sảnh, xem các bước ở [Thêm một game](#thêm-một-game).

**Một bộ luật duy nhất cho mỗi game.** `apply(state, người, nước đi)` trả về trạng thái mới và danh sách sự kiện, hoặc báo lỗi nếu sai luật. Server, ván với máy, xem lại ván và việc bật/tắt nút trên giao diện đều dùng chung hàm này.

**Server quyết định.** Client chỉ gửi ý định ("gieo", "mua"). Xúc xắc và bài do server rút từ bộ sinh số 128 bit; trạng thái bộ sinh và thứ tự bài không bao giờ gửi ra ngoài.

**Mạng yếu.** Mỗi nước đi kèm số thứ tự `v`. Bấm hai lần hoặc gửi dựa trên trạng thái cũ thì bị bỏ và client nhận trạng thái mới. Mỗi tin từ server chứa toàn bộ trạng thái (khoảng 2 KB) nên kết nối lại chỉ cần một tin. Client không nghe gì trong 12 giây thì tự nối lại.

**Vắng mặt.** Hết giờ thì server chọn nước an toàn. Hai lần liền thì máy đi thay cho đến khi người chơi quay lại. Thoát ván là đầu hàng.

**Lưu trữ.** Phòng đang chơi được chụp vào bảng `rooms` tối đa 0,3 giây sau mỗi nước đi. Ván xong chỉ lưu hạt giống, luật và danh sách nước đi; xem lại là chạy lại engine. Vì vậy khi đổi luật, phải tăng `ENGINE_VERSION` trong `server/src/store.ts` và giữ bản cũ để xem lại ván cũ.

**Xếp hạng Cờ Tỷ Phú.** Elo từng cặp, K = 32 chia cho số đối thủ, khởi điểm 1000. Khoảng điểm ghép trận nới dần 25 điểm mỗi giây chờ.

## Thêm một game

1. **Luật:** một gói riêng như `tienlen/`. Khai báo gói trong `workspaces` và lệnh `test` của `package.json`, và trong các dòng `COPY` của `Dockerfile`.
2. **Giao thức:** thêm địa chỉ WebSocket vào `WS_PATHS` (`protocol/src/index.ts`).
3. **Server:** viết một `GameKind`, rồi sửa ba chỗ trong `server/src/app.ts`: tạo `Lobby`, gắn sảnh vào `attachSocket`, và trả đúng `index.html` cho địa chỉ của game.
4. **Web:** một trang riêng như `web/tienlen/`. Thêm trang vào `input` và địa chỉ của game vào `proxy` trong `web/vite.config.ts`.
5. **App Đảo Mèo** (thư mục gốc): thêm nút vào `index.html` và một dòng vào `GAMES` trong `js/game-frame.js`. Phải có đủ cả hai: thiếu nút thì `game-frame.js` dừng giữa chừng, link mời của mọi game đều hỏng.

Đưa server lên trước rồi mới gộp phần app, để nút không mở ra trang chưa có.

## Chạy trong app Đảo Mèo

App mở game trong một khung (`js/game-frame.js` ở thư mục gốc) và gửi phiên Supabase của người chơi sang. Server (`server/src/member.ts`) kiểm tra chữ ký của phiên bằng khóa công khai của Supabase, đọc tên và ảnh từ app, rồi cấp phiên riêng của game. Tài khoản game gắn với mã tài khoản app, nên đổi tên hay đổi ảnh không làm mất điểm. Phiên game giữ trong bộ nhớ và gửi thẳng, vì trình duyệt chặn cookie của khung khác nguồn.

Game chỉ đọc hồ sơ của app, không ghi gì vào Supabase. Đưa game lên trước rồi mới gộp phần app, vì bản game cũ từ chối chạy trong khung.

## Bảo mật

| Rủi ro | Cách xử lý |
| --- | --- |
| Gian lận | Server kiểm tra mọi nước đi, client không giữ thông tin ẩn (Tiến Lên: chỉ nhận bài của chính mình) |
| Chiếm phiên | JWT trong cookie `HttpOnly`, `SameSite=Lax`, `Secure` ở production. Trong app: phiên 1 ngày, chỉ nằm trong bộ nhớ |
| Mạo danh thành viên app | Kiểm tra chữ ký, nơi cấp, đối tượng và hạn của phiên Supabase; nhận dạng bằng mã tài khoản, không bằng tên |
| Bị nhúng vào trang lạ | `frame-ancestors` chỉ cho các trang trong `APP_ORIGINS` |
| CSRF và WebSocket từ trang lạ | Kiểm tra `Origin` với mọi yêu cầu ghi và mọi kết nối WebSocket |
| XSS | React tự thoát ký tự, CSP chỉ cho script cùng nguồn |
| SQL injection | Mọi truy vấn dùng tham số |
| Dồn dập, dò mã phòng | Giới hạn theo IP và theo kết nối; vào phòng tối đa 1 lần mỗi 5 giây sau 8 lần đầu |

## Giới hạn đã biết

- Mỗi lần chỉ chạy một bản server, vì phòng nằm trong bộ nhớ của tiến trình đó. Muốn nhiều bản cần Redis để định tuyến phòng.
- Vào từ trang riêng của game thì tài khoản là khách, gắn với cookie. Xóa cookie là mất tài khoản và điểm.
- Hai tài khoản của cùng một người có thể gặp nhau trong ghép trận để cày điểm; chưa có phát hiện.
