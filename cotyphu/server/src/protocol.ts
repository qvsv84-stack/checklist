import type { Action, BotLevel, GameEvent, PublicState, Rules } from "@ctp/engine";

export type Mode = "classic" | "quick";
export type Seat = { id: string; name: string; bot: BotLevel | null; online: boolean; auto: boolean; mmr: number };
export type ChatLine = { id: number; from: string; name: string; text: string };
export type RoomView = {
  code: string; host: string; status: "waiting" | "playing" | "done"; ranked: boolean; rules: Rules; seats: Seat[]; chat: ChatLine[];
};
export type ClientMsg =
  | { t: "create"; rules: Rules }
  | { t: "join"; code: string }
  | { t: "leave" | "start" | "unqueue" | "ping" | "rematch" }
  | { t: "rules"; rules: Rules }
  | { t: "addBot"; level: BotLevel }
  | { t: "kick"; id: string }
  | { t: "queue"; mode: Mode }
  | { t: "act"; v: number; a: Action }
  | { t: "chat"; text: string };
export type ServerMsg =
  | { t: "hello"; id: string }
  | { t: "room"; room: RoomView | null; why?: "kicked" | "left" }
  /** `left` là số ms còn lại, để không phụ thuộc đồng hồ máy người chơi. */
  | { t: "state"; v: number; state: PublicState; events: GameEvent[]; left: number }
  | { t: "chat"; line: ChatLine }
  | { t: "queue"; mode: Mode | null; size: number }
  | { t: "result"; matchId: string; deltas: Record<string, number> }
  | { t: "error"; code: string }
  | { t: "pong" };
