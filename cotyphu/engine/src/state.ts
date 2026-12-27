import {
  BOARD, MAX_LEVEL, OWNABLE, STATION_RENT, groupOf, houseCost, landRent, mortgageValue, price, redeemCost, tilesInGroup, type CardId,
} from "./board.ts";
import type { BotLevel, Rng } from "@ctp/common";
import type { Rules } from "./rules.ts";

export type Player = {
  id: string; name: string; bot: BotLevel | null;
  cash: number; pos: number;
  /** 0 = tự do; 1..3 = lượt thứ mấy trong tù. */
  jail: number;
  passes: number; bankrupt: boolean;
};
export type Deed = { owner: number | null; level: number; mortgaged: boolean };
export type Offer = { to: number; give: number[]; get: number[]; giveCash: number; getCash: number };
export type Phase = "roll" | "buy" | "auction" | "debt" | "manage" | "over";
export type GameState = {
  rules: Rules; players: Player[]; deeds: Record<number, Deed>;
  turn: number; round: number; phase: Phase;
  dice: [number, number] | null; doubles: number; pot: number;
  auction: { tile: number; bid: number; bidder: number | null; active: number[]; at: number } | null;
  /** `why` và `tile` giữ lại lý do ban đầu, để lúc trả nợ vẫn ghi đúng. */
  debt: { player: number; amount: number; to: number | null; why: CashReason; tile?: number } | null;
  trade: (Offer & { from: number }) | null;
  tradesThisTurn: number;
  /** Người bị loại, theo thứ tự rời bàn. */
  out: number[];
  ranking: number[] | null;
  rng: Rng; deck: number[];
};
/** Phần được phép gửi cho người chơi: không có RNG và thứ tự bộ bài. */
export type PublicState = Omit<GameState, "rng" | "deck">;

export type Action =
  | { t: "roll" | "payJail" | "usePass" | "buy" | "decline" | "pass" | "payDebt" | "bankrupt" | "accept" | "reject" | "end" | "resign" }
  | { t: "bid"; amount: number }
  | { t: "build" | "sell" | "mortgage" | "redeem"; tile: number }
  | ({ t: "propose" } & Offer);

const MANAGING: readonly Step[] = ["roll", "buy", "manage", "debt"];
/** Nước nào đi được ở bước nào, kèm các trường của nước đó. `resign` đi được cả khi không phải lượt mình. */
const ACTIONS: Record<Action["t"], { at: readonly Step[]; fields?: readonly string[] }> = {
  roll: { at: ["roll"] }, payJail: { at: ["roll"] }, usePass: { at: ["roll"] },
  buy: { at: ["buy"] }, decline: { at: ["buy"] },
  bid: { at: ["auction"], fields: ["amount"] }, pass: { at: ["auction"] },
  payDebt: { at: ["debt"] }, bankrupt: { at: ["debt"] },
  build: { at: MANAGING, fields: ["tile"] }, redeem: { at: MANAGING, fields: ["tile"] },
  sell: { at: MANAGING, fields: ["tile"] }, mortgage: { at: MANAGING, fields: ["tile"] },
  propose: { at: ["roll", "manage"], fields: ["to", "give", "get", "giveCash", "getCash"] },
  accept: { at: ["trade"] }, reject: { at: ["trade"] },
  end: { at: ["manage"] }, resign: { at: [] },
};
export const allowed = (s: PublicState, t: Action["t"]): boolean => ACTIONS[t].at.includes(stepOf(s));

/** Đọc nước đi từ nguồn không tin cậy: bỏ trường lạ. Giá trị của từng trường do `apply` kiểm tra. */
export function parseAction(raw: unknown): Action | null {
  const o = raw as Record<string, unknown> | null;
  if (!o || typeof o.t !== "string" || !Object.hasOwn(ACTIONS, o.t)) return null;
  const t = o.t as Action["t"];
  return Object.fromEntries([["t", t], ...(ACTIONS[t].fields ?? []).map((f) => [f, o[f]])]) as Action;
}

export type CashReason = "start" | "buy" | "auction" | "rent" | "tax" | "card" | "build" | "sell" | "mortgage" | "redeem" | "jail" | "trade" | "pot" | "bankrupt";
export type GameEvent =
  | { t: "dice"; p: number; d: [number, number] }
  | { t: "move"; p: number; from: number; to: number; how: "walk" | "back" | "jump" }
  | { t: "cash"; p: number; amount: number; why: CashReason; to?: number; tile?: number }
  | { t: "own"; p: number; tile: number; how: "buy" | "auction" | "deal" }
  | { t: "level"; p: number; tile: number; level: number }
  | { t: "mortgage"; p: number; tile: number; on: boolean }
  | { t: "card"; p: number; card: CardId }
  | { t: "jail"; p: number; in: boolean }
  | { t: "auction"; tile: number }
  | { t: "bid"; p: number; amount: number }
  | { t: "unsold"; tile: number }
  | { t: "offer"; p: number; to: number }
  | { t: "answer"; p: number; to: number; ok: boolean }
  | { t: "bankrupt"; p: number; to: number | null; resigned: boolean }
  | { t: "turn"; p: number; round: number }
  | { t: "over"; ranking: number[] };

export type RuleCode =
  | "player_count" | "game_over" | "not_playing" | "not_your_turn" | "not_now" | "no_cash"
  | "bad_tile" | "not_owner" | "in_debt" | "need_set" | "mortgaged" | "max_level" | "uneven" | "no_house" | "has_house" | "not_mortgaged"
  | "bid_low" | "can_pay" | "trade_limit" | "bad_trade";

export function publicView(s: GameState): PublicState {
  const { rng: _r, deck: _d, ...rest } = s;
  return rest;
}

/** Việc đang chờ quyết định. Đề nghị trao đổi chen ngang bất cứ pha nào, nên phải xét trước. */
export type Step = Phase | "trade";
export const stepOf = (s: PublicState): Step => (s.trade ? "trade" : s.phase);

/** Người đang phải quyết định, hoặc null khi ván đã xong. */
export function actor(s: PublicState): number | null {
  switch (stepOf(s)) {
    case "over": return null;
    case "trade": return s.trade!.to;
    case "auction": return s.auction!.active[s.auction!.at]!;
    case "debt": return s.debt!.player;
    default: return s.turn;
  }
}
export const ownedBy = (s: PublicState, p: number): number[] => OWNABLE.filter((i) => s.deeds[i]!.owner === p);
export const hasSet = (s: PublicState, p: number, tile: number): boolean => {
  const g = groupOf(tile);
  return !!g && tilesInGroup(g).every((i) => s.deeds[i]!.owner === p);
};
export function rentFor(s: PublicState, tile: number): number {
  const d = s.deeds[tile];
  if (!d || d.owner === null || d.mortgaged) return 0;
  if (BOARD[tile]!.kind === "station") {
    return STATION_RENT[ownedBy(s, d.owner).filter((i) => BOARD[i]!.kind === "station").length]!;
  }
  return landRent(tile, d.level) * (d.level === 0 && hasSet(s, d.owner, tile) ? 2 : 1);
}
export function netWorth(s: PublicState, p: number): number {
  return s.players[p]!.cash + ownedBy(s, p).reduce((sum, i) => {
    const d = s.deeds[i]!;
    return sum + (d.mortgaged ? mortgageValue(i) : price(i)) + d.level * houseCost(i);
  }, 0);
}
/** Số tiền tối đa có thể gom bằng cách bán nhà và thế chấp. */
export function liquidity(s: PublicState, p: number): number {
  return s.players[p]!.cash + ownedBy(s, p).reduce((sum, i) => {
    const d = s.deeds[i]!;
    return sum + (d.level * houseCost(i)) / 2 + (d.mortgaged ? 0 : mortgageValue(i));
  }, 0);
}

const groupDeeds = (s: PublicState, tile: number): Deed[] => {
  const g = groupOf(tile);
  return g ? tilesInGroup(g).map((i) => s.deeds[i]!) : [];
};
/** Trả về mã lỗi, hoặc null nếu được phép. Giao diện dùng chính hàm này để bật/tắt nút. */
export function whyNot(s: PublicState, p: number, a: Extract<Action, { tile: number }>): RuleCode | null {
  const d = s.deeds[a.tile], me = s.players[p];
  if (!d || !me) return "bad_tile";
  if (!allowed(s, a.t) || actor(s) !== p) return "not_now";
  if (d.owner !== p) return "not_owner";
  const mates = groupDeeds(s, a.tile);
  switch (a.t) {
    case "build":
      if (s.phase === "debt") return "in_debt";
      if (!hasSet(s, p, a.tile)) return "need_set";
      if (mates.some((m) => m.mortgaged)) return "mortgaged";
      if (d.level >= MAX_LEVEL) return "max_level";
      if (mates.some((m) => m.level < d.level)) return "uneven";
      return me.cash < houseCost(a.tile) ? "no_cash" : null;
    case "sell":
      if (d.level === 0) return "no_house";
      return mates.some((m) => m.level > d.level) ? "uneven" : null;
    case "mortgage":
      if (d.mortgaged) return "mortgaged";
      return mates.some((m) => m.level > 0) ? "has_house" : null;
    case "redeem":
      if (s.phase === "debt") return "in_debt";
      if (!d.mortgaged) return "not_mortgaged";
      return me.cash < redeemCost(a.tile) ? "no_cash" : null;
  }
}
export const canTradeTile = (s: PublicState, tile: number): boolean =>
  !!s.deeds[tile] && s.deeds[tile]!.level === 0 && groupDeeds(s, tile).every((d) => d.level === 0);
/** Mỗi lần trả giá phải hơn giá trước ít nhất chừng này. */
export const MIN_RAISE = 10;
export const minBid = (s: PublicState): number => (s.auction ? s.auction.bid + MIN_RAISE : 0);
export const MAX_TRADES = 3;
