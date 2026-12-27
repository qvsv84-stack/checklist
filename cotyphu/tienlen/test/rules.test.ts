import assert from "node:assert/strict";
import { test } from "node:test";
import { randomSeed, seedFrom } from "@ctp/common";
import {
  DEFAULT_RULES, RANKS, SUITS, apply, beats, comboOf, combosIn, instantWin, leftoverValue, opening, parseAction, parseRules, pointsOf, sorted, suggest, viewFor, whyNot,
  type Card, type GameRecord, type GameState, type RuleCode,
} from "../src/index.ts";

/** "3♠ 10♥" → mã lá. */
const cards = (text: string): Card[] => text.split(" ").filter(Boolean).map((x) => {
  const suit = SUITS.indexOf(x.at(-1) as (typeof SUITS)[number]), rank = RANKS.indexOf(x.slice(0, -1) as (typeof RANKS)[number]);
  assert.ok(suit >= 0 && rank >= 0, x);
  return rank * 4 + suit;
});
const can = (a: string, b: string) => beats(comboOf(cards(a))!, comboOf(cards(b))!);
/** Bàn dựng sẵn; người 0 đi đầu. */
function table(...hands: string[]): GameState {
  const rec: GameRecord = { seed: seedFrom(1), rules: DEFAULT_RULES, players: hands.map((_, i) => ({ id: `p${i}`, name: `P${i}`, bot: null })), leader: "p0", log: [] };
  const s = opening(rec);
  Object.assign(s, { phase: "play", ranking: null, instant: null, bill: [], turn: 0, must: null });
  s.players.forEach((p, i) => { p.hand = sorted(cards(hands[i]!)); });
  return s;
}
const play = (s: GameState, p: number, text: string) => apply(s, p, text ? { t: "play", cards: sorted(cards(text)) } : { t: "pass" }).state;
const refuses = (f: () => unknown, code: RuleCode) => assert.throws(f, (e) => (e as { code?: string }).code === code);
const FULL = "4♠ 5♠ 7♠ 8♠ 10♠ J♠ K♠ 4♣ 5♣ 7♣ 8♣ 10♣ J♣";

test("nhận bộ bài: sảnh và đôi thông không chứa heo", () => {
  for (const [t, kind] of [["3♠", "single"], ["9♠ 9♥", "pair"], ["9♠ 9♥ 9♦", "triple"], ["9♠ 9♥ 9♦ 9♣", "quad"], ["J♠ Q♥ K♦ A♣", "run"], ["3♠ 3♣ 4♠ 4♣ 5♠ 5♥", "pairs"]] as const) assert.equal(comboOf(cards(t))?.kind, kind, t);
  for (const t of ["3♠ 4♠", "K♠ A♠ 2♠", "3♠ 3♣ 4♠ 4♣", "K♠ K♣ A♠ A♣ 2♠ 2♣", "3♠ 3♣ 4♠ 4♣ 6♠ 6♣", "3♠ 3♣ 4♠", ""]) assert.equal(comboOf(cards(t)), null, t);
});
test("chặn bài thường: cùng loại, cùng số lá, lá cao nhất lớn hơn", () => {
  assert.ok(can("9♠", "9♥")); assert.ok(!can("9♥", "9♠"));
  assert.ok(can("3♥ 4♠ 5♣", "3♠ 4♥ 5♦"));
  assert.ok(!can("3♥ 4♠ 5♣", "4♥ 5♦ 6♦ 7♣"));
  assert.ok(!can("A♠", "3♠ 3♣")); assert.ok(!can("A♠", "4♠ 4♣ 4♦ 4♥"));
});
test("bảng chặt heo và chặt hàng", () => {
  const heo = "2♥", doi = "2♦ 2♥", ba = "3♠ 3♣ 4♠ 4♣ 5♠ 5♣", bon = `${ba} 6♠ 6♣`, tu = "7♠ 7♣ 7♦ 7♥";
  assert.ok(can(heo, ba)); assert.ok(can(heo, tu)); assert.ok(can(heo, bon));
  assert.ok(!can(doi, ba)); assert.ok(can(doi, tu)); assert.ok(can(doi, bon));
  assert.ok(can(ba, tu)); assert.ok(can(ba, bon)); assert.ok(can(tu, bon));
  assert.ok(!can(tu, ba)); assert.ok(!can(bon, tu)); assert.ok(can(tu, "8♠ 8♣ 8♦ 8♥"));
  assert.ok(!can("2♠ 2♣ 2♦", tu));
});
test("tới trắng", () => {
  assert.equal(instantWin(cards("3♠ 4♠ 5♠ 6♠ 7♠ 8♠ 9♠ 10♠ J♠ Q♠ K♠ A♠ 3♥"), false), "dragon");
  assert.equal(instantWin(cards("2♠ 2♣ 2♦ 2♥ 3♠ 4♠ 5♠ 6♠ 7♠ 8♠ 9♠ J♠ Q♠"), false), "twos");
  assert.equal(instantWin(cards("3♠ 3♣ 4♠ 4♣ 5♠ 5♣ 6♠ 6♣ 7♠ 7♣ 9♠ J♠ K♠"), false), "fivePairs");
  assert.equal(instantWin(cards("3♠ 3♣ 5♠ 5♣ 7♠ 7♣ 9♠ 9♣ J♠ J♣ K♠ K♣ A♠"), false), "sixPairs");
  const threes = cards("3♠ 3♣ 3♦ 3♥ 5♠ 6♠ 8♠ 9♠ J♠ Q♠ K♠ 2♠ 2♥");
  assert.equal(instantWin(threes, true), "threes"); assert.equal(instantWin(threes, false), null);
});
test("ván đầu: người giữ lá nhỏ nhất đi trước và phải đánh lá đó; ván sau người thắng đi trước", () => {
  const players = ["a", "b", "c"].map((id) => ({ id, name: id, bot: null }));
  let s = opening({ seed: seedFrom(7), rules: DEFAULT_RULES, players, leader: null, log: [] });
  const low = Math.min(...s.players.map((p) => p.hand[0]!));
  assert.equal(s.players[s.turn]!.hand[0], low);
  refuses(() => apply(s, s.turn, { t: "play", cards: [s.players[s.turn]!.hand[5]!] }), "must_include");
  apply(s, s.turn, { t: "play", cards: [low] });
  s = opening({ seed: seedFrom(7), rules: DEFAULT_RULES, players, leader: "c", log: [] });
  assert.equal(s.turn, 2); assert.equal(s.must, null);
});
test("bỏ lượt là nghỉ hết vòng; người giữ bài trên bàn được đi tiếp", () => {
  let s = table("5♠ 9♠ K♠", "6♠ 7♠ Q♠", "8♠ 10♠ A♠");
  refuses(() => apply(s, 0, { t: "pass" }), "must_lead");
  refuses(() => play(s, 1, "6♠"), "not_your_turn");
  s = play(s, 0, "5♠"); s = play(s, 1, ""); s = play(s, 2, "8♠"); s = play(s, 0, "9♠");
  assert.equal(s.turn, 2, "người 1 đã bỏ nên bị bỏ qua");
  refuses(() => play(s, 2, "8♠"), "not_your_cards");
  s = play(s, 2, "");
  assert.equal(s.turn, 0); assert.equal(s.trick, null);
  assert.ok(s.players.every((p) => !p.passed));
});
test("người vừa về được nhường: hết vòng thì người kế đi", () => {
  let s = table("A♠", "6♠ 7♠", "8♠ 10♠");
  s = play(s, 0, "A♠");
  assert.equal(s.players[0]!.out, "done");
  s = play(s, 1, ""); s = play(s, 2, "");
  assert.equal(s.turn, 1); assert.equal(s.trick, null);
});
test("chặt chồng: người bị chặt sau cùng trả hết", () => {
  let s = table("2♥ 3♠", "3♣ 3♦ 4♠ 4♣ 5♠ 5♣ K♠", "7♠ 7♣ 7♦ 7♥ K♣");
  s = play(s, 0, "2♥"); s = play(s, 1, "3♣ 3♦ 4♠ 4♣ 5♠ 5♣"); s = play(s, 2, "7♠ 7♣ 7♦ 7♥");
  assert.deepEqual(s.bill, []);
  s = play(s, 0, ""); s = play(s, 1, "");
  assert.deepEqual(s.bill, [{ from: 1, to: 2, points: 5, why: "chop" }]);
});
test("bốn đôi thông chặt được khi đã bỏ lượt, chưa tới lượt; hàng nhỏ hơn thì không", () => {
  let s = table("5♦ 2♥ 3♠", "9♠ 9♣ 10♠ 10♣ J♠ J♣ Q♠ Q♣ 3♣", "6♠ 2♠ 8♣", "4♠ 4♣ 4♦ 4♥ 6♣");
  s = play(s, 0, "5♦"); s = play(s, 1, ""); s = play(s, 2, "6♠"); s = play(s, 3, ""); s = play(s, 0, "2♥");
  assert.equal(s.turn, 2);
  refuses(() => play(s, 3, "4♠ 4♣ 4♦ 4♥"), "not_your_turn");
  s = play(s, 1, "9♠ 9♣ 10♠ 10♣ J♠ J♣ Q♠ Q♣");
  assert.equal(s.trick!.by, 1); assert.equal(s.turn, 2);
});
test("cóng, thối heo và xếp hạng", () => {
  let s = table("3♠", "2♥ 2♠ 9♠", FULL, "6♠ 9♣");
  s = play(s, 0, "3♠");
  assert.equal(s.players[2]!.out, "frozen");
  s = play(s, 1, ""); s = play(s, 3, "6♠");
  s = play(s, 3, "9♣");
  assert.deepEqual(s.ranking, [0, 3, 1, 2]);
  const pay = (from: number, why: string) => s.bill.filter((b) => b.from === from && b.why === why).map((b) => [b.to, b.points]);
  assert.deepEqual(pay(1, "leftover"), [[0, 3]]); assert.deepEqual(pay(1, "place"), [[3, 1]]);
  assert.deepEqual(pay(2, "frozen"), [[0, 2]]); assert.deepEqual(pay(2, "place"), [[0, 2]]);
  assert.equal(pointsOf(s).reduce((a, b) => a + b), 0);
});
test("bỏ ván: đúng lượt thì chuyển lượt, còn một người thì hết ván", () => {
  let s = table("3♠ 2♦", "5♠ 6♠", "7♠ 8♠");
  s = apply(s, 0, { t: "resign" }).state;
  assert.equal(s.turn, 1);
  s = apply(s, 2, { t: "resign" }).state;
  assert.deepEqual(s.ranking, [1, 2, 0]);
  assert.ok(s.bill.some((b) => b.from === 0 && b.why === "leftover" && b.points === 2));
  refuses(() => apply(s, 1, { t: "pass" }), "not_now");
});
test("điểm thối tính hàng cao nhất, không tính trùng", () => {
  for (const [hand, n] of [["2♠ 2♥", 3], ["5♠ 5♣ 5♦ 5♥ 7♠", 4], ["5♠ 5♣ 6♠ 6♣ 7♠ 7♣", 3], ["5♠ 5♣ 6♠ 6♣ 7♠ 7♣ 8♠ 8♣", 5], ["5♠ 5♣ 5♦ 5♥ 6♠ 6♣ 7♠ 7♣", 4], ["3♠ 9♦ K♠", 0]] as const) assert.equal(leftoverValue(cards(hand)), n, hand);
});
test("bài người khác bị giấu cho đến hết ván", () => {
  const s = table("3♠ 2♦", "5♠ 6♠"), v = viewFor(s, 0);
  assert.deepEqual(v.players.map((p) => p.hand?.length ?? null), [2, null]);
  assert.equal(v.players[1]!.count, 2);
  assert.ok(viewFor(apply(s, 0, { t: "resign" }).state, 0).players.every((p) => p.hand));
});
test("gợi ý chỉ gồm nước hợp lệ và không sót loại nào", () => {
  const s = table("3♠ 3♣ 4♠ 4♣ 5♠ 5♣ 9♠ 9♣ 9♦ 9♥ 2♠", "5♥ 2♥ 6♠ 7♠");
  const all = combosIn(s.players[0]!.hand).map((c) => comboOf(c)?.kind);
  assert.ok(!all.includes(undefined));
  assert.deepEqual([...new Set(all)].sort(), ["pair", "pairs", "quad", "run", "single", "triple"]);
  s.turn = 1;
  const t = play(s, 1, "2♥"), v = viewFor(t, 0), tips = suggest(v, 0);
  assert.deepEqual(tips.map((c) => comboOf(c)!.kind).sort(), ["pairs", "quad"]);
  assert.ok(tips.every((c) => whyNot(v, 0, c) === null));
});
test("dữ liệu lạ từ mạng bị từ chối", () => {
  for (const x of [null, 1, {}, { t: "resign" }, { t: "play" }, { t: "play", cards: [] }, { t: "play", cards: [1, 1] }, { t: "play", cards: [52] }, { t: "play", cards: ["1"] }, { t: "play", cards: [-1] }, { t: "play", cards: [1.5] }]) assert.equal(parseAction(x), null);
  assert.deepEqual(parseAction({ t: "play", cards: [9, 4], extra: 1 }), { t: "play", cards: [4, 9] });
  for (const x of [null, {}, { stake: 101, turnSeconds: 20 }, { stake: 100, turnSeconds: 1 }]) assert.equal(parseRules(x), null);
  assert.ok(randomSeed().length === 4);
});
