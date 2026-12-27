import type { BotLevel } from "@ctp/common";
import { TWO, byRank, combosIn, comboOf, isBomb, isTwos, rankOf, type Card } from "./cards.ts";
import { whyNot, type Action, type View } from "./game.ts";

/** Ước lượng số lượt để đánh hết tay bài: rút sảnh trước hoặc rút đôi, ba trước, lấy cách ngắn hơn. */
export function turnsLeft(hand: readonly Card[]): number {
  const counts = byRank(hand).map((g) => g.length);
  const groups = (n: number[]) => n.filter(Boolean).length;
  const pullRuns = (keep: number): number => {
    const n = [...counts];
    let turns = 0;
    for (let from = 0; from < TWO; from++) for (;;) {
      let to = from;
      while (to < TWO && n[to]! > 0 && n[to]! <= keep) to++;
      if (to - from < 3) break;
      for (let i = from; i < to; i++) n[i]!--;
      turns++;
    }
    return turns + groups(n);
  };
  return Math.min(groups(counts), pullRuns(1), pullRuns(4));
}

/** Các nước đánh được lúc này, nước nên đánh đứng trước. Nút "Gợi ý" lần lượt đưa ra danh sách này. */
export function suggest(s: View, p: number): Card[][] {
  const hand = s.players[p]!.hand ?? [];
  const danger = Math.min(...s.players.flatMap((x, i) => (i === p || x.out ? [] : [x.count])));
  const cost = (cards: Card[]): number => {
    const c = comboOf(cards)!, rest = hand.filter((x) => !cards.includes(x));
    if (!rest.length) return -1000;
    let v = turnsLeft(rest) * 10 + rankOf(c.high) * 0.6 - cards.length * 0.5;
    if (isTwos(c)) v += 9 * cards.length;
    if (isBomb(c)) v += s.trick && (isTwos(comboOf(s.trick.cards)!) || isBomb(comboOf(s.trick.cards)!)) ? -25 : 14;
    // Có người sắp hết bài: tránh đưa lá lẻ nhỏ cho họ về.
    if (danger === 1 && c.kind === "single") v += (TWO - rankOf(c.high)) * 3;
    return v;
  };
  return combosIn(hand).filter((c) => !whyNot(s, p, c)).map((c) => [c, cost(c)] as const).sort((a, b) => a[1] - b[1]).map(([c]) => c);
}

export function decide(s: View, p: number, level: BotLevel, rand: () => number = Math.random): Action {
  const options = suggest(s, p), hand = s.players[p]!.hand!;
  const best = options[0];
  if (!best) return { t: "pass" };
  if (level === "easy") {
    if (s.trick && rand() < 0.3) return { t: "pass" };
    return { t: "play", cards: options[Math.floor(rand() * Math.min(4, options.length))]! };
  }
  if (s.trick && level === "hard" && best.length < hand.length) {
    // Giữ bộ và giữ heo khi chưa ai gấp, thay vì chặn bằng mọi giá.
    const c = comboOf(best)!, breaks = turnsLeft(hand.filter((x) => !best.includes(x))) >= turnsLeft(hand);
    const urgent = s.players.some((x, i) => i !== p && !x.out && x.count <= 4);
    if (!urgent && hand.length > 6 && (breaks || (isTwos(c) && !isTwos(comboOf(s.trick.cards)!) && rankOf(comboOf(s.trick.cards)!.high) < 10))) return { t: "pass" };
  }
  return { t: "play", cards: best };
}
