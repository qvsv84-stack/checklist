import { BOARD, type GameEvent } from "@ctp/engine";
import type { Dict } from "../i18n.ts";

/** Câu mô tả một sự kiện cho mục Diễn biến, hoặc null nếu không đáng kể. */
export function describe(e: GameEvent, names: string[], t: Dict, m: (n: number) => string): string | null {
  const n = (i: number) => names[i] ?? "?", tile = (i: number) => t.tiles[BOARD[i]!.id];
  switch (e.t) {
    case "dice": return t.ev.dice(n(e.p), ...e.d);
    case "own": return e.how === "auction" ? t.ev.won(n(e.p), tile(e.tile)) : t.ev.buy(n(e.p), tile(e.tile));
    case "unsold": return t.ev.unsold(tile(e.tile));
    case "cash":
      if (e.why === "buy" || e.why === "auction") return null;
      return e.amount < 0 ? t.ev.pay(n(e.p), m(-e.amount), t.why[e.why], e.to === undefined ? undefined : n(e.to)) : t.ev.get(n(e.p), m(e.amount), t.why[e.why]);
    case "level": return t.ev.level(n(e.p), tile(e.tile), e.level);
    case "mortgage": return t.ev.mort(n(e.p), tile(e.tile), e.on);
    case "card": return `${t.chance}: ${t.cards[e.card]}`;
    case "jail": return t.ev.jail(n(e.p), e.in);
    case "auction": return t.ev.auction(tile(e.tile));
    case "bid": return t.ev.bid(n(e.p), m(e.amount));
    case "offer": return t.ev.offer(n(e.p), n(e.to));
    case "answer": return t.ev.answer(n(e.p), e.ok);
    case "bankrupt": return t.ev.bankrupt(n(e.p), e.resigned);
    case "turn": return t.ev.turn(n(e.p));
    case "over": return t.ev.over;
    case "move": return null;
  }
}
