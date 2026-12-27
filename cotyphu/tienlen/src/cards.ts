/** Lá bài là số 0..51, xếp đúng thứ tự mạnh yếu: hạng (3 đến 2) trước, chất (bích, chuồn, rô, cơ) sau. */
export type Card = number;
export const RANKS = ["3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K", "A", "2"] as const;
export const SUITS = ["♠", "♣", "♦", "♥"] as const;
export const TWO = 12;
export const HAND = 13;
export const rankOf = (c: Card): number => c >> 2;
export const suitOf = (c: Card): number => c & 3;
export const isRed = (c: Card): boolean => suitOf(c) >= 2;
export const sorted = (cs: readonly Card[]): Card[] => [...cs].sort((a, b) => a - b);

/** `pairs` là đôi thông, `run` là sảnh. */
export type Kind = "single" | "pair" | "triple" | "quad" | "run" | "pairs";
export type Combo = { kind: Kind; size: number; high: Card };
const SAME: Kind[] = ["single", "pair", "triple", "quad"];

/** Đọc một nhóm lá thành bộ hợp lệ, hoặc null. */
export function comboOf(cards: readonly Card[]): Combo | null {
  const cs = sorted(cards), size = cs.length, r = cs.map(rankOf), high = cs[size - 1]!;
  if (!size) return null;
  if (size <= 4 && r[0] === r[size - 1]) return { kind: SAME[size - 1]!, size, high };
  if (r[size - 1] === TWO) return null;
  if (size >= 3 && r.every((x, i) => x === r[0]! + i)) return { kind: "run", size, high };
  if (size >= 6 && size % 2 === 0 && r.every((x, i) => x === r[0]! + (i >> 1))) return { kind: "pairs", size, high };
  return null;
}

export const isTwos = (c: Combo): boolean => rankOf(c.high) === TWO;
export const isBomb = (c: Combo): boolean => c.kind === "quad" || c.kind === "pairs";

/** `b` có chặn được `a` không. */
export function beats(a: Combo, b: Combo): boolean {
  if (a.kind === b.kind && a.size === b.size) return b.high > a.high;
  if (!isBomb(b)) return false;
  if (a.kind === "single" && isTwos(a)) return true;
  if (a.kind === "pair" && isTwos(a)) return b.kind === "quad" || b.size >= 8;
  if (a.kind === "quad") return b.size >= 8;
  if (a.kind === "pairs") return b.kind === "quad" ? a.size === 6 : b.size > a.size;
  return false;
}
/** Bốn đôi thông chặt được kể cả khi đã bỏ lượt hoặc chưa tới lượt. */
export const cutsAnytime = (a: Combo, b: Combo): boolean => b.kind === "pairs" && b.size >= 8 && (isTwos(a) || isBomb(a)) && beats(a, b);

export function byRank(hand: readonly Card[]): Card[][] {
  const g: Card[][] = Array.from({ length: 13 }, () => []);
  for (const c of sorted(hand)) g[rankOf(c)]!.push(c);
  return g;
}

/** Mọi cách đáng đánh từ một tay bài. Các lá thấp hơn trong bộ luôn lấy chất nhỏ nhất, vì chỉ lá cao nhất quyết định. */
export function combosIn(hand: readonly Card[]): Card[][] {
  const g = byRank(hand), out: Card[][] = [];
  for (const cs of g) {
    for (const c of cs) out.push([c]);
    for (let i = 1; i < cs.length; i++) for (let n = 2; n <= Math.min(3, i + 1); n++) out.push([...cs.slice(0, n - 1), cs[i]!]);
    if (cs.length === 4) out.push([...cs]);
  }
  for (let from = 0; from < TWO; from++) {
    const run: Card[] = [];
    for (let to = from; to < TWO && g[to]!.length; to++) {
      if (to - from >= 2) for (const top of g[to]!) out.push([...run, top]);
      run.push(g[to]![0]!);
    }
    const pairs: Card[] = [];
    for (let to = from; to < TWO && g[to]!.length >= 2; to++) {
      if (to - from >= 2) for (const top of g[to]!.slice(1)) out.push([...pairs, g[to]![0]!, top]);
      pairs.push(g[to]![0]!, g[to]![1]!);
    }
  }
  return out;
}

export type Instant = "dragon" | "twos" | "sixPairs" | "fivePairs" | "threes";
/** Bộ tới trắng, nếu có. Tứ quý ba chỉ tính ở ván đầu. */
export function instantWin(hand: readonly Card[], first: boolean): Instant | null {
  const n = byRank(hand).map((g) => g.length);
  if (n.slice(0, TWO).every(Boolean)) return "dragon";
  if (n[TWO] === 4) return "twos";
  for (let i = 0, run = 0; i < TWO; i++) { run = n[i]! >= 2 ? run + 1 : 0; if (run === 5) return "fivePairs"; }
  if (n.reduce((s, x) => s + (x >> 1), 0) >= 6) return "sixPairs";
  return first && n[0] === 4 ? "threes" : null;
}

const bombValue = (c: Combo): number => (c.kind === "quad" ? 4 : c.size === 6 ? 3 : 5);
const twoValue = (c: Card): number => (isRed(c) ? 2 : 1);
/** Số điểm phải trả khi bộ này bị chặt. Bộ thường thì không mất gì. */
export function chopValue(cards: readonly Card[]): number {
  const c = comboOf(cards)!;
  return isTwos(c) ? cards.reduce((s, x) => s + twoValue(x), 0) : isBomb(c) ? bombValue(c) : 0;
}
/** Điểm thối: heo, tứ quý và đôi thông còn trên tay lúc hết ván. */
export function leftoverValue(hand: readonly Card[]): number {
  const g = byRank(hand);
  let sum = g[TWO]!.reduce((s, c) => s + twoValue(c), 0);
  for (let i = 0; i < TWO;) {
    let n = 0;
    while (i + n < TWO && g[i + n]!.length >= 2) n++;
    const quads = g.slice(i, i + n).filter((x) => x.length === 4).length * 4;
    sum += Math.max(quads, n >= 4 ? 5 : n === 3 ? 3 : 0);
    i += Math.max(1, n);
  }
  return sum;
}
