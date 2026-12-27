/** Phần giao thức riêng của Tiến Lên: hồ sơ, xu, shop và nhịp hoạt cảnh. */
import type { Action, GameEvent, RuleCode, Rules, View } from "@ctp/tienlen";
import type { ClientMsg, LobbyErrorCode, OpenRoom, RoomView, SeatOf, ServerMsg } from "./index.ts";

export const START_COINS = 5000;
export const DAILY_GIFT = 1000;
/** Vào bàn phải có ít nhất chừng này lần mức cược, đủ trả một ván thua thường. */
export const MIN_STAKES = 5;

/** Giá tính bằng xu; 0 là có sẵn. Món đầu mỗi loại là mặc định. */
export const SHOP = {
  back: { beans: ["Đệm thịt hồng", 0], wave: ["Sóng xanh", 0], lacquer: ["Sơn mài đỏ", 1500], koi: ["Cá chép", 3000], night: ["Đêm sao", 4000], calico: ["Mèo tam thể", 3500], tabby: ["Mèo mướp", 6000] },
  felt: { berry: ["Dâu sữa", 0], moss: ["Rêu xanh", 0], ruby: ["Nhung đỏ", 1500], indigo: ["Chàm", 2500], picnic: ["Khăn caro", 2000], candy: ["Kẹo bông", 3500], wood: ["Gỗ lim", 4000], festival: ["Đêm hội", 8000] },
  frame: { ears: ["Tai mèo", 0], plain: ["Trơn", 0], bamboo: ["Tre xanh", 2000], bow: ["Nơ hồng", 2500], lotus: ["Hoa sen", 4000], gold: ["Rồng vàng", 8000], flame: ["Lửa thiêng", 12000] },
  win: { paws: ["Dấu chân mèo", 0], confetti: ["Giấy màu", 0], petals: ["Hoa đào", 2500], hearts: ["Tim bay", 3000], coins: ["Mưa xu", 5000], fireworks: ["Pháo hoa", 10000] },
} as const satisfies Record<string, Record<string, readonly [name: string, price: number]>>;
export type Slot = keyof typeof SHOP;
export type Look = { [K in Slot]: keyof (typeof SHOP)[K] };
export const SLOTS = Object.keys(SHOP) as Slot[];
export const DEFAULT_LOOK: Look = { back: "beans", felt: "berry", frame: "ears", win: "paws" };
/** Tên món trong kho đồ: loại và mã, ví dụ "back.koi". */
export type ItemId = { [K in Slot]: `${K}.${keyof (typeof SHOP)[K] & string}` }[Slot];
export function itemOf(id: unknown): { id: ItemId; slot: Slot; key: string; name: string; price: number } | null {
  const [slot, key, more] = typeof id === "string" ? id.split(".") : [];
  if (!slot || !key || more !== undefined || !Object.hasOwn(SHOP, slot)) return null;
  const items: Record<string, readonly [string, number]> = SHOP[slot as Slot];
  return Object.hasOwn(items, key) ? { id: id as ItemId, slot: slot as Slot, key, name: items[key]![0], price: items[key]![1] } : null;
}

export type Profile = { coins: number; games: number; wins: number; giftReady: boolean; owned: ItemId[]; look: Look };
export type TopRow = { name: string; avatar: string | null; coins: number; games: number; wins: number; frame: Look["frame"] };
export type ShopErrorCode = "poor" | "owned" | "not_owned" | "no_item" | "gift_taken" | "no_session";

export type Badge = { coins: number; look: Look };
export type Seat = SeatOf<Badge>;
export type Room = RoomView<Rules, Badge>;
export type Listed = OpenRoom<Rules>;
export type ToServer = ClientMsg<Rules, Action>;
export type FromServer = ServerMsg<Rules, Badge, View, GameEvent, ErrorCode>;
export type ErrorCode = RuleCode | LobbyErrorCode;

/** Thời gian (ms) web diễn một sự kiện. Server cộng thêm chừng này trước khi bấm giờ hoặc cho máy đi tiếp. */
export function showMs(e: GameEvent): number {
  switch (e.t) {
    case "deal": return 1500;
    case "play": return e.chop ? 1500 : 320;
    case "clear": return 450;
    default: return 0;
  }
}
