# Kiến trúc

```
engine/   Luật chơi và AI. Hàm thuần, không phụ thuộc gì.
protocol/ Tin nhắn, giới hạn và nhịp hoạt cảnh mà server và web cùng dùng.
server/   Fastify + WebSocket. Quyết định mọi kết quả online, lưu PostgreSQL.
web/      React. Ván với máy chạy engine ngay trong trình duyệt.
e2e/      Kiểm thử bằng trình duyệt thật.
```

**Một bộ luật duy nhất.** `apply(state, người, nước đi)` trả về trạng thái mới và danh sách sự kiện, hoặc báo lỗi nếu sai luật. Server, ván với máy, xem lại ván và việc bật/tắt nút trên giao diện đều dùng chung hàm này.

**Server quyết định.** Client chỉ gửi ý định ("gieo", "mua"). Xúc xắc và bài do server rút từ bộ sinh số 128 bit; trạng thái bộ sinh và thứ tự bài không bao giờ gửi ra ngoài.

**Mạng yếu.** Mỗi nước đi kèm số thứ tự `v`. Bấm hai lần hoặc gửi dựa trên trạng thái cũ thì bị bỏ và client nhận trạng thái mới. Mỗi tin từ server chứa toàn bộ trạng thái (khoảng 2 KB) nên kết nối lại chỉ cần một tin. Client không nghe gì trong 12 giây thì tự nối lại.

**Vắng mặt.** Hết giờ thì server chọn nước an toàn. Hai lần liền thì máy đi thay cho đến khi người chơi quay lại. Thoát ván là đầu hàng.

**Lưu trữ.** Phòng đang chơi được chụp vào bảng `rooms` tối đa 0,3 giây sau mỗi nước đi. Ván xong chỉ lưu hạt giống, luật và danh sách nước đi; xem lại là chạy lại engine. Vì vậy khi đổi luật, phải tăng `ENGINE_VERSION` trong `server/src/store.ts` và giữ bản cũ để xem lại ván cũ.

**Xếp hạng.** Elo từng cặp, K = 32 chia cho số đối thủ, khởi điểm 1000. Khoảng điểm ghép trận nới dần 25 điểm mỗi giây chờ.

## Bảo mật

| Rủi ro | Cách xử lý |
| --- | --- |
| Gian lận | Server kiểm tra mọi nước đi, client không giữ thông tin ẩn |
| Chiếm phiên | JWT trong cookie `HttpOnly`, `SameSite=Lax`, `Secure` ở production |
| CSRF và WebSocket từ trang lạ | Kiểm tra `Origin` với mọi yêu cầu ghi và mọi kết nối WebSocket |
| XSS | React tự thoát ký tự, CSP chỉ cho script cùng nguồn |
| SQL injection | Mọi truy vấn dùng tham số |
| Dồn dập, dò mã phòng | Giới hạn theo IP và theo kết nối; vào phòng tối đa 1 lần mỗi 5 giây sau 8 lần đầu |

## Giới hạn đã biết

- Mỗi lần chỉ chạy một bản server, vì phòng nằm trong bộ nhớ của tiến trình đó. Muốn nhiều bản cần Redis để định tuyến phòng.
- Tài khoản là khách, gắn với cookie. Xóa cookie là mất tài khoản và điểm.
- Hai tài khoản của cùng một người có thể gặp nhau trong ghép trận để cày điểm; chưa có phát hiện.
