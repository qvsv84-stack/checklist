import { RuleError, shuffle, type Player, type Rng } from "@ctp/common";
import { HAND, beats, chopValue, comboOf, cutsAnytime, isBomb, instantWin, leftoverValue, sorted, type Card, type Instant } from "./cards.ts";

export const MIN_PLAYERS = 2;
export const MAX_PLAYERS = 4;
export const STAKES = [100, 500, 1000, 5000] as const;
export const TURN_SECONDS = [15, 20, 30] as const;
export type Rules = { stake: number; turnSeconds: number };
export const DEFAULT_RULES: Rules = { stake: 100, turnSeconds: 20 };
/** Đọc luật từ nguồn không tin cậy. Sai thì trả về null. */
export function parseRules(raw: unknown): Rules | null {
  const { stake, turnSeconds } = (raw ?? {}) as Partial<Rules>;
  const ok = (STAKES as readonly unknown[]).includes(stake) && (TURN_SECONDS as readonly unknown[]).includes(turnSeconds);
  return ok ? { stake: stake!, turnSeconds: turnSeconds! } : null;
}

export type Action = { t: "play"; cards: Card[] } | { t: "pass" } | { t: "resign" };
/** Nước đi do người chơi gửi lên. Bỏ ván (`resign`) đi theo việc rời phòng, không gửi trực tiếp. */
export function parseAction(raw: unknown): Action | null {
  const a = (raw ?? {}) as { t?: unknown; cards?: unknown };
  if (a.t === "pass") return { t: "pass" };
  if (a.t !== "play" || !Array.isArray(a.cards) || !a.cards.length || a.cards.length > HAND) return null;
  const cards = a.cards as unknown[];
  if (!cards.every((c) => Number.isInteger(c) && (c as number) >= 0 && (c as number) < 52) || new Set(cards).size !== cards.length) return null;
  return { t: "play", cards: sorted(cards as Card[]) };
}

/** `done` về, `frozen` cóng, `left` bỏ ván. */
export type Out = "done" | "frozen" | "left";
export type Why = "place" | "frozen" | "left" | "leftover" | "chop" | "instant";
export type Bill = { from: number; to: number; points: number; why: Why };
type Seat = Player & { out: Out | null; passed: boolean };
type Shared = {
  phase: "play" | "over"; rules: Rules; turn: number;
  trick: { by: number; cards: Card[] } | null;
  /** Lá phải có trong nước đầu tiên của ván mở màn. */
  must: Card | null;
  /** Khoản chặt đang treo: hết vòng mới tính, vì có thể bị chặt chồng. */
  chop: { from: number; to: number; points: number } | null;
  bill: Bill[]; finished: number[]; dropped: number[]; ranking: number[] | null;
  instant: { p: number; why: Instant } | null;
};
export type GameState = Shared & { players: (Seat & { hand: Card[] })[] };
/** Trạng thái nhìn từ một ghế: bài của người khác chỉ hiện khi hết ván. */
export type View = Shared & { players: (Seat & { count: number; hand: Card[] | null })[] };

export type GameEvent =
  | { t: "deal" }
  | { t: "play"; p: number; cards: Card[]; chop: number }
  | { t: "pass"; p: number }
  | { t: "clear" }
  | { t: "out"; p: number; how: Out; place: number | null }
  | { t: "over" };
export type RuleCode = "not_your_turn" | "not_now" | "not_a_combo" | "too_weak" | "must_include" | "not_your_cards" | "must_lead";
const fail = (code: RuleCode): never => { throw new RuleError(code); };

export type GameRecord = {
  seed: Rng; rules: Rules; players: Player[];
  /** Người về nhất ván trước, được đi đầu. Trống thì ai giữ lá nhỏ nhất đi đầu. */
  leader: string | null;
  log: [player: number, action: Action][];
};

export function opening(r: GameRecord): GameState {
  const deck = shuffle([...r.seed], Array.from({ length: 52 }, (_, i) => i));
  const players = r.players.map((p, i) => ({ ...p, hand: sorted(deck.slice(i * HAND, (i + 1) * HAND)), out: null, passed: false }));
  const leader = r.players.findIndex((p) => p.id === r.leader), first = leader < 0;
  const low = Math.min(...players.map((p) => p.hand[0]!));
  const s: GameState = {
    phase: "play", rules: r.rules, players, turn: first ? players.findIndex((p) => p.hand[0] === low) : leader,
    trick: null, must: first ? low : null, chop: null, bill: [], finished: [], dropped: [], ranking: null, instant: null,
  };
  for (const [p, { hand }] of players.entries()) {
    const why = instantWin(hand, first);
    if (!why) continue;
    const others = players.map((_, i) => i).filter((i) => i !== p);
    return { ...s, phase: "over", must: null, instant: { p, why }, ranking: [p, ...others], bill: others.map((from) => ({ from, to: p, points: 4, why: "instant" })) };
  }
  return s;
}

/** Vì sao người `p` chưa đánh được những lá này; null là đánh được. Giao diện và server cùng hỏi hàm này. */
export function whyNot(s: View | GameState, p: number, cards: readonly Card[]): RuleCode | null {
  const me = s.players[p]!;
  if (s.phase === "over" || me.out) return "not_now";
  if (!cards.every((c) => me.hand?.includes(c))) return "not_your_cards";
  const c = comboOf(cards), top = s.trick && comboOf(s.trick.cards)!;
  if (!c) return "not_a_combo";
  if (s.turn !== p) return top && s.trick!.by !== p && cutsAnytime(top, c) ? null : "not_your_turn";
  if (top && !beats(top, c)) return "too_weak";
  return s.must !== null && !cards.includes(s.must) ? "must_include" : null;
}

export function apply(prev: GameState, p: number, a: Action): { state: GameState; events: GameEvent[] } {
  const s = structuredClone(prev), events: GameEvent[] = [], me = s.players[p]!;
  if (s.phase === "over" || me.out) fail("not_now");
  const active = () => s.players.flatMap((x, i) => (x.out ? [] : [i]));
  const drop = (q: number, how: "frozen" | "left") => { s.players[q]!.out = how; s.dropped.push(q); events.push({ t: "out", p: q, how, place: null }); };
  let acted = true;
  switch (a.t) {
    case "resign":
      acted = s.turn === p;
      drop(p, "left");
      break;
    case "pass":
      if (s.turn !== p) fail("not_your_turn");
      if (!s.trick) fail("must_lead");
      me.passed = true;
      events.push({ t: "pass", p });
      break;
    case "play": {
      const no = whyNot(s, p, a.cards);
      if (no) fail(no);
      let points = 0;
      if (s.trick) {
        // Heo chặn bằng heo lớn hơn là đánh thường; chỉ hàng mới gọi là chặt.
        if (isBomb(comboOf(a.cards)!)) points = chopValue(s.trick.cards);
        if (points) s.chop = { from: s.trick.by, to: p, points: points += s.chop?.points ?? 0 };
      }
      s.trick = { by: p, cards: a.cards };
      s.must = null; me.passed = false;
      me.hand = me.hand.filter((c) => !a.cards.includes(c));
      events.push({ t: "play", p, cards: a.cards, chop: points });
      if (!me.hand.length) {
        me.out = "done"; s.finished.push(p);
        events.push({ t: "out", p, how: "done", place: s.finished.length });
        if (s.finished.length === 1) for (const q of active()) if (s.players[q]!.hand.length === HAND) drop(q, "frozen");
      }
    }
  }
  if (active().length <= 1) finish(s, active(), events);
  else if (acted) advance(s, p, events);
  return { state: s, events };
}

function settleChop(s: GameState): void {
  if (s.chop) s.bill.push({ ...s.chop, why: "chop" });
  s.chop = null;
}
/** Chuyển lượt cho người kế còn được đánh. Quay về đúng người giữ bài trên bàn thì hết vòng. */
function advance(s: GameState, from: number, events: GameEvent[]): void {
  const n = s.players.length;
  for (let i = 1; i <= 2 * n; i++) {
    const q = (from + i) % n, x = s.players[q]!;
    if (s.trick?.by === q) {
      settleChop(s);
      s.trick = null;
      for (const y of s.players) y.passed = false;
      events.push({ t: "clear" });
    }
    if (x.out || x.passed) continue;
    s.turn = q;
    return;
  }
}
function finish(s: GameState, last: number[], events: GameEvent[]): void {
  settleChop(s);
  const ranking = [...s.finished, ...last, ...[...s.dropped].reverse()], n = ranking.length, first = ranking[0]!;
  const bill = (from: number, to: number, points: number, why: Why) => { if (points && from !== to) s.bill.push({ from, to, points, why }); };
  bill(ranking[n - 1]!, first, n > 2 ? 2 : 1, "place");
  if (n === 4) bill(ranking[2]!, ranking[1]!, 1, "place");
  for (const p of ranking.slice(1)) {
    const x = s.players[p]!;
    if (x.out === "frozen" || x.out === "left") bill(p, first, 2, x.out);
    bill(p, first, leftoverValue(x.hand), "leftover");
  }
  s.phase = "over"; s.ranking = ranking;
  events.push({ t: "over" });
}

/** Điểm thắng thua của từng ghế, cộng từ các khoản trong `bill`. */
export function pointsOf(s: Pick<Shared, "bill"> & { players: readonly unknown[] }): number[] {
  const out = s.players.map(() => 0);
  for (const b of s.bill) { out[b.from]! -= b.points; out[b.to]! += b.points; }
  return out;
}
export const actor = (s: GameState | View): number | null => (s.phase === "over" ? null : s.turn);
export function viewFor(s: GameState, seat: number): View {
  return { ...s, players: s.players.map(({ hand, ...x }, i) => ({ ...x, count: hand.length, hand: i === seat || s.phase === "over" ? hand : null })) };
}
/** Hết giờ: bỏ lượt, hoặc đánh lá nhỏ nhất khi phải đi đầu. */
export const timeoutAction = (s: GameState): Action => (s.trick ? { t: "pass" } : { t: "play", cards: [s.players[s.turn]!.hand[0]!] });
