import { MIN_PLAYERS, type Combo, type Instant, type Out, type Why } from "@ctp/tienlen";
import { MIN_STAKES, type ErrorCode, type ShopErrorCode, type Slot } from "@ctp/protocol/tienlen";

export const xu = (n: number): string => n.toLocaleString("vi-VN");
export const signed = (n: number): string => (n > 0 ? `+${xu(n)}` : n < 0 ? `−${xu(-n)}` : "0");

type ClientErrorCode = "idle" | "kicked" | "replaced" | "lost" | "other";
const ERRORS: Partial<Record<ErrorCode | ShopErrorCode | ClientErrorCode, string>> = {
  not_your_turn: "Chưa tới lượt bạn.", not_a_combo: "Các lá này chưa thành bộ.", too_weak: "Bộ này chưa chặn được bài trên bàn.",
  must_include: "Nước đầu phải có lá nhỏ nhất ván.", must_lead: "Bạn đi đầu vòng, hãy đánh một bộ.", not_now: "Lúc này chưa đánh được.",
  no_room: "Không tìm thấy phòng. Kiểm tra lại mã.", full: "Phòng đã đủ 4 người.", in_game: "Bạn đang có ván chưa xong.", not_host: "Chỉ chủ phòng làm được.",
  need_players: `Cần ít nhất ${MIN_PLAYERS} người.`, stale: "Bàn vừa thay đổi, hãy chọn lại.", slow_down: "Bạn gửi hơi nhanh, chờ chút nhé.",
  cant_afford: `Bạn cần có ít nhất ${MIN_STAKES} lần mức cược để ngồi bàn này.`, someone_cant_afford: "Có người không đủ xu cho mức cược này.",
  poor: "Bạn chưa đủ xu.", owned: "Bạn đã có món này.", gift_taken: "Hôm nay bạn đã nhận quà rồi.",
  idle: "Bạn vắng mặt nên đã rời bàn.", kicked: "Chủ phòng đã mời bạn ra.", replaced: "Bạn vừa mở game ở nơi khác.", lost: "Mất kết nối, đang nối lại.",
};
export const errorText = (code: string): string => (ERRORS as Record<string, string>)[code] ?? "Có lỗi xảy ra. Hãy thử lại.";

export function comboName(c: Combo): string {
  switch (c.kind) {
    case "single": return "lẻ";
    case "pair": return "đôi";
    case "triple": return "sám";
    case "quad": return "tứ quý";
    case "run": return `sảnh ${c.size}`;
    case "pairs": return `${c.size / 2} đôi thông`;
  }
}
export const PLACES = ["Nhất", "Nhì", "Ba", "Bét"];
export const placeName = (i: number, players: number): string => (i === players - 1 ? "Bét" : PLACES[i]!);
/** Lời mèo nói với bạn ở bảng kết quả. */
export const praise = (place: number, players: number): string => (place === 0 ? "Meo! Bạn giỏi quá đi!" : place === players - 1 ? "Ôm một cái nè, ván sau mình gỡ nha." : place === 1 ? "Suýt nữa là nhất rồi, cố lên nha!" : "Chưa bét là vui rồi, ván sau lên hạng nha!");
export const OUTS: Record<Exclude<Out, "done">, string> = { frozen: "Cóng", left: "Bỏ ván" };
export const WHYS: Record<Why, string> = { place: "Thứ hạng", frozen: "Cóng", left: "Bỏ ván", leftover: "Thối", chop: "Chặt", instant: "Tới trắng" };
export const INSTANTS: Record<Instant, string> = { dragon: "Sảnh rồng", twos: "Tứ quý heo", sixPairs: "Sáu đôi", fivePairs: "Năm đôi thông", threes: "Tứ quý ba" };
export const SLOT_NAMES: Record<Slot, string> = { back: "Lưng bài", felt: "Mặt bàn", frame: "Khung", win: "Ăn mừng" };
export const LEVELS = { easy: "Dễ", medium: "Vừa", hard: "Khó" } as const;
export const QUICK = ["😻", "😹", "😼", "🙀", "😿", "🐾", "💗", "👏", "Meo meo~", "Nhanh lên nào!", "Hay quá!", "Chặt nè!", "Thương ghê!", "Đen thôi…"];
