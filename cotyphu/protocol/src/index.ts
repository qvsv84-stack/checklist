/** Những gì server và web phải hiểu giống nhau: tin nhắn, dữ liệu API, giới hạn, nhịp hoạt cảnh. */
import type { BotLevel } from "@ctp/common";
import { SIZE, type Action, type GameEvent, type GameRecord, type Mode, type PublicState, type RuleCode, type Rules } from "@ctp/engine";

export const LIMITS = { name: 20, chat: 200, chatLines: 50, roomCode: 6 } as const;
/** Mã đóng WebSocket khi cùng tài khoản mở ở nơi khác; client không được tự nối lại. */
export const CLOSE_REPLACED = 4001;

/** `avatar` là địa chỉ ảnh trong app Đảo Mèo; khách thì không có. */
export type User = { id: string; name: string; avatar: string | null; mmr: number; games: number; wins: number };
export type MatchSummary = { id: string; ranked: boolean; place: number; delta: number; players: string[]; finishedAt: string };
export type MatchRecord = GameRecord & { ranking: number[] };

/** Các kiểu có tham số dùng chung cho mọi game: `R` luật phòng, `B` phần riêng của mỗi ghế, `A` nước đi, `S` trạng thái, `E` sự kiện, `C` mã lỗi. */
export type SeatOf<B> = { id: string; name: string; avatar: string | null; bot: BotLevel | null; online: boolean; auto: boolean } & B;
export type Badge = { mmr: number };
export type Seat = SeatOf<Badge>;
export type ChatLine = { id: number; from: string; name: string; text: string };
export type RoomView<R = Rules, B = Badge> = {
  code: string; host: string; status: "waiting" | "playing" | "done"; ranked: boolean; rules: R; seats: SeatOf<B>[]; chat: ChatLine[];
};
/** Phòng hiện trong danh sách phòng đang mở. */
export type OpenRoom<R> = Pick<RoomView<R>, "code" | "status" | "rules"> & { seats: Pick<Seat, "name" | "avatar" | "bot">[] };
export const addChat = (chat: ChatLine[], line: ChatLine): ChatLine[] => [...chat, line].slice(-LIMITS.chatLines);

export type ErrorCode = RuleCode | RoomErrorCode;
/** Chỉ có ở game đặt mức cược. */
export type StakeErrorCode = "cant_afford" | "someone_cant_afford";
export type LobbyErrorCode = RoomErrorCode | StakeErrorCode;
type RoomErrorCode =
  | "bad_message" | "bad_action" | "bad_rules" | "no_room" | "started" | "full" | "in_game" | "not_host" | "need_players" | "stale"
  | "slow_down" | "server_error";
/** Lỗi của API HTTP, trong trường `error`. */
export type ApiErrorCode = "bad_origin" | "bad_name" | "no_session" | "not_found" | "app_down";

/** Địa chỉ WebSocket của từng game. */
export const WS_PATHS = { cotyphu: "/ws", tienlen: "/tienlen/ws" } as const;
/** WebSocket không gửi được header, nên phiên đi kèm trong danh sách giao thức con: [WS_PROTOCOL, token]. */
export const WS_PROTOCOL = "ctp";

/** Tin nhắn giữa game và app Đảo Mèo khi game chạy trong khung của app. Phía app nằm ở js/game-frame.js. */
export type ToHost = { ctp: "ready" | "login" | "close" };
/** `token` là phiên đăng nhập của app, hoặc null khi chưa đăng nhập. */
export type FromHost = { ctp: "auth"; token: string | null };

export type ClientMsg<R = Rules, A = Action> =
  | { t: "create"; rules: R }
  | { t: "join"; code: string }
  | { t: "leave" | "start" | "unqueue" | "ping" | "rematch" | "rooms" }
  | { t: "rules"; rules: R }
  | { t: "addBot"; level: BotLevel }
  | { t: "kick"; id: string }
  | { t: "queue"; mode: Mode }
  | { t: "act"; v: number; a: A }
  | { t: "chat"; text: string };
export type ServerMsg<R = Rules, B = Badge, S = PublicState, E = GameEvent, C = ErrorCode> =
  | { t: "hello"; id: string }
  | { t: "room"; room: RoomView<R, B> | null; why?: "kicked" | "left" | "idle" | "cant_afford" }
  | { t: "rooms"; rooms: OpenRoom<R>[] }
  /** `left` là số ms còn lại, để không phụ thuộc đồng hồ máy người chơi. */
  | { t: "state"; v: number; state: S; events: E[]; left: number }
  | { t: "chat"; line: ChatLine }
  | { t: "queue"; mode: string | null; size: number }
  /** `next` là số ms đến ván kế tiếp, hoặc null khi phòng không tự chơi tiếp. */
  | { t: "result"; matchId: string; deltas: Record<string, number>; next: number | null }
  | { t: "error"; code: C }
  | { t: "pong" };

/** Số ô phải đi qua của một sự kiện `move`. */
export const stepsOf = (e: Extract<GameEvent, { t: "move" }>): number =>
  e.how === "jump" ? 1 : ((((e.to - e.from) * (e.how === "back" ? -1 : 1)) % SIZE) + SIZE) % SIZE;
/** Thời gian (ms) web diễn một sự kiện ở tốc độ thường. Server cộng thêm chừng này trước khi bấm giờ hoặc cho máy đi tiếp. */
export function showMs(e: GameEvent): number {
  switch (e.t) {
    case "dice": return 850;
    // Đoạn đường dài đi nhanh hơn để không phải chờ lâu.
    case "move": return e.how === "jump" ? 420 : Math.min(150 * stepsOf(e), 1600) + 130;
    case "card": return 2100;
    case "cash": return 260;
    default: return 0;
  }
}
