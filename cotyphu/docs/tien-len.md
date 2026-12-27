# Tiến Lên: vì sao làm lại và nhật ký quyết định

Bản cũ (`js/tienlen.js`, 504 dòng) chạy hoàn toàn trong trình duyệt và ghi thẳng vào Supabase. Danh sách dưới đây ghi cách sửa trước, vấn đề được giải quyết ở dưới.

- **Server giữ bài và quyết định mọi nước đi.** Trình duyệt chỉ gửi ý định và chỉ nhận bài của chính mình.
  - Máy của chủ phòng xáo bài, chia bài rồi ghi vào `tl_hands`; ai cũng đọc được bài của người khác.
  - Mỗi trình duyệt tự ghi trạng thái, điểm và thứ hạng vào `tl_rooms`.
  - `commit()` thử lại 4 lần, mỗi lần chờ 120 ms, vì nhiều máy cùng ghi một dòng.
  - `tick()` ở mọi máy cùng canh giờ, cùng xử người mất mạng, và có các mốc chờ lệch nhau (`-5000`, `8000`, `4000`) để đỡ giẫm lên nhau.
  - Tên tài khoản lấy từ `localStorage` hoặc `prompt()`, nên mạo danh được.
- **Một sảnh online cho mọi game.** `server/src/lobby.ts` chỉ biết phòng, ghế, kết nối, đồng hồ; luật từng game nằm sau `GameKind` (`server/src/kind.ts`).
  - Sảnh gọi thẳng luật Cờ Tỷ Phú, nên game thứ hai sẽ phải chép lại khoảng 380 dòng.
  - Tiến Lên cũ có bản riêng của phòng, chủ phòng, sẵn sàng, mất kết nối.
- **Luật là hàm thuần trong `tienlen/`.** Server, máy chơi thay, nút "Gợi ý" và nút "Đánh" đọc cùng một bộ luật.
  - `cls`, `beats` nằm lẫn với truy vấn và giao diện nên không kiểm thử được.
  - Điểm cộng trừ rải ở `endGame` và `act`. Nay mọi khoản là một dòng trong `bill`, bảng kết quả chỉ in lại.
- **Một khung mở game trong app** (`js/game-frame.js`), mỗi game một dòng khai báo.
  - `js/cotyphu.js` ghi cứng một game; Tiến Lên cũ có lớp phủ, nút đóng và cách đăng nhập riêng.

## Luật

Tiến Lên miền Nam, đánh đến khi còn một người.

- Ván đầu: ai giữ lá nhỏ nhất đi trước và phải đánh lá đó. Ván sau: người về nhất đi trước.
- Bỏ lượt là nghỉ đến hết vòng. Riêng bốn đôi thông được chặt kể cả khi đã bỏ lượt hoặc chưa tới lượt.
- Chặt: ba đôi thông chặt một heo; tứ quý chặt một heo, đôi heo, ba đôi thông; bốn đôi thông chặt tất cả các bộ trên. Chặt chồng thì người bị chặt sau cùng trả hết.
- Tới trắng: sảnh rồng, tứ quý heo, sáu đôi, năm đôi thông; tứ quý ba chỉ tính ở ván đầu.
- Người về nhất mà bạn chưa đánh lá nào là cóng: dừng chơi, xếp cuối.

| Khoản (nhân với mức cược) | Điểm |
| --- | --- |
| Bốn người: bét trả nhất, ba trả nhì | 2 và 1 |
| Ba người: bét trả nhất | 2 |
| Hai người | 1 |
| Cóng hoặc bỏ ván | thêm 2 |
| Heo đen, heo đỏ (bị chặt hoặc thối) | 1, 2 |
| Ba đôi thông, tứ quý, bốn đôi thông (bị chặt hoặc thối) | 3, 4, 5 |
| Tới trắng, mỗi người trả | 4 |

## Xu và shop

Xu chỉ mua đồ trang trí, không đổi ra điểm chấm công hay quà thật. Người mới có 5.000 xu, mỗi ngày nhận 1.000 xu. Không ai bị trừ quá số xu đang có; người thắng chia nhau phần thu được. Bàn có máy là bàn tập, không tính xu.

Danh sách vật phẩm và giá: `protocol/src/tienlen.ts`. Thêm vật phẩm thì thêm một dòng ở đó và phần vẽ trong `web/tienlen/src/looks.tsx`; thiếu phần vẽ thì `npm run typecheck` báo lỗi.

## Giao diện

Chủ đề mèo, tông kẹo dâu, chữ màu mận.

- **Mèo biểu cảm** (`web/tienlen/src/Cat.tsx`): 6 màu lông, 8 nét mặt. Người chưa có ảnh là một chú mèo; người có ảnh thì nét mặt hiện thành miếng dán ở góc ảnh. Nét mặt suy từ trạng thái ván trong `moodOf` (`Table.tsx`), server không biết gì về nó.
- **Chữ trên bàn luôn nằm trong miếng dán trắng**, vì shop có cả mặt bàn sáng lẫn tối.
- **Bộ mặc định** là món đầu mỗi loại trong `SHOP`. Cơ sở dữ liệu chỉ lưu món người chơi tự chọn, nên đổi bộ mặc định không đụng tới đồ đã mua hay đã chọn.
- **Không để hoạt cảnh lặp vô hạn** cho mèo: chớp mắt chỉ vài lần, vì lý do ghi ở `.pulse` trong `style.css`.
