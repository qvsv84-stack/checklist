import assert from "node:assert/strict";
import { test } from "node:test";
import {
  BOARD, JAIL, PRESETS, RuleError, actor, apply, createGame, landRent, liquidity, minBid, netWorth, next, publicView,
  rentFor, seedFrom, whyNot, type Action, type GameState, type Rng,
} from "../src/index.ts";

const rules = { ...PRESETS.classic, maxRounds: 0 };
const game = (n = 2, over: Partial<GameState["rules"]> = {}): GameState =>
  createGame(Array.from({ length: n }, (_, i) => ({ id: `p${i}`, name: `P${i}` })), { ...rules, ...over }, seedFrom(1));

/** Tìm RNG cho ra đúng cặp xúc xắc mong muốn. */
function rigged(a: number, b: number): Rng {
  for (let n = 1; ; n++) {
    const r = seedFrom(n), probe = [...r] as Rng;
    if (Math.floor(next(probe) * 6) + 1 === a && Math.floor(next(probe) * 6) + 1 === b) return r;
  }
}
const roll = (s: GameState, a: number, b: number) => apply({ ...s, rng: rigged(a, b) }, s.turn, { t: "roll" }).state;
const act = (s: GameState, p: number, a: Action) => apply(s, p, a).state;
const fails = (s: GameState, p: number, a: Action, code: string) =>
  assert.throws(() => apply(s, p, a), (e) => e instanceof RuleError && e.code === code);
const own = (s: GameState, p: number, ...tiles: number[]) => { for (const i of tiles) s.deeds[i]!.owner = p; };

test("bàn cờ có 32 ô, 18 đất, 4 trạm, góc đúng chỗ", () => {
  assert.equal(BOARD.length, 32);
  assert.equal(BOARD.filter((t) => t.kind === "land").length, 18);
  assert.equal(BOARD.filter((t) => t.kind === "station").length, 4);
  assert.deepEqual([0, 8, 16, 24].map((i) => BOARD[i]!.kind), ["start", "jail", "festival", "gotojail"]);
  for (let l = 1; l <= 5; l++) for (const [i, t] of BOARD.entries()) if (t.kind === "land") assert.ok(landRent(i, l) > landRent(i, l - 1));
});

test("mua đất trừ đúng tiền và chuyển lượt", () => {
  let s = roll(game(), 2, 3); // ô 5 Sa Pa, giá 100
  assert.equal(s.phase, "buy");
  fails(s, 1, { t: "buy" }, "not_your_turn");
  fails(s, 0, { t: "end" }, "not_now");
  s = act(s, 0, { t: "buy" });
  assert.equal(s.players[0]!.cash, 1400);
  assert.equal(s.deeds[5]!.owner, 0);
  assert.equal(act(s, 0, { t: "end" }).turn, 1);
});

test("apply không sửa trạng thái cũ", () => {
  const s = game(), copy = structuredClone(s);
  apply(s, 0, { t: "roll" });
  assert.deepEqual(s, copy);
});

test("đi qua Xuất phát nhận 200", () => {
  const s = game();
  s.players[0]!.pos = 30;
  s.deeds[1]!.owner = 0;
  const after = roll(s, 1, 2);
  assert.equal(after.players[0]!.pos, 1);
  assert.equal(after.players[0]!.cash, 1700);
});

test("tiền thuê: đủ bộ nhân đôi, theo nhà, theo số trạm, thế chấp thì miễn", () => {
  const s = game();
  own(s, 1, 1);
  assert.equal(rentFor(s, 1), 4);
  own(s, 1, 2);
  assert.equal(rentFor(s, 1), 8);
  s.deeds[1]!.level = 3;
  assert.equal(rentFor(s, 1), landRent(1, 3));
  s.deeds[2]!.mortgaged = true;
  assert.equal(rentFor(s, 2), 0);
  own(s, 1, 4, 11, 19);
  assert.equal(rentFor(s, 4), 100);
  const paid = roll(s, 1, 3);
  assert.equal(paid.players[0]!.cash, 1400);
  assert.equal(paid.players[1]!.cash, 1600);
});

test("đổ đôi được đi thêm, ba lần đôi thì vào tù", () => {
  let s = game();
  own(s, 0, 4, 5, 6, 10);
  s = act(roll(s, 2, 2), 0, { t: "end" });
  assert.equal(s.turn, 0);
  s = act(roll(s, 3, 3), 0, { t: "end" });
  s = roll(s, 1, 1);
  assert.equal(s.players[0]!.pos, JAIL);
  assert.equal(s.players[0]!.jail, 1);
  assert.equal(act(s, 0, { t: "end" }).turn, 1);
});

test("tù: đổ đôi ra được nhưng không đi thêm, lượt ba buộc nộp phạt", () => {
  const s = game();
  Object.assign(s.players[0]!, { pos: JAIL, jail: 1 });
  own(s, 0, 11, 12);
  const out = roll(s, 2, 2);
  assert.equal(out.players[0]!.jail, 0);
  assert.equal(out.players[0]!.pos, 12);
  assert.equal(act(out, 0, { t: "end" }).turn, 1);
  assert.equal(roll(s, 1, 2).players[0]!.jail, 2);
  s.players[0]!.jail = 3;
  const forced = roll(s, 1, 2);
  assert.equal(forced.players[0]!.cash, 1450);
  assert.equal(forced.players[0]!.pos, 11);
  assert.equal(act(s, 0, { t: "payJail" }).phase, "roll");
  fails(s, 0, { t: "usePass" }, "not_now");
});

test("đấu giá: bỏ qua thì đem đấu giá, người trả cao nhất được đất", () => {
  let s = act(roll(game(3), 2, 3), 0, { t: "decline" });
  assert.equal(actor(s), 1);
  fails(s, 1, { t: "bid", amount: 5 }, "bid_low");
  fails(s, 1, { t: "bid", amount: 10.5 }, "bid_low");
  fails(s, 1, { t: "bid", amount: 99999 }, "no_cash");
  s = act(s, 1, { t: "bid", amount: 40 });
  assert.equal(minBid(s), 50);
  s = act(s, 2, { t: "pass" });
  s = act(s, 0, { t: "bid", amount: 60 });
  s = act(s, 1, { t: "pass" });
  assert.equal(s.auction, null);
  assert.equal(s.deeds[5]!.owner, 0);
  assert.equal(s.players[0]!.cash, 1440);
  assert.equal(s.phase, "manage");
});

test("đấu giá: tất cả bỏ thì đất vẫn vô chủ; người cuối vẫn được ra giá", () => {
  let s = act(roll(game(2), 2, 3), 0, { t: "decline" });
  s = act(s, 1, { t: "pass" });
  assert.equal(actor(s), 0);
  const won = act(s, 0, { t: "bid", amount: 10 });
  assert.equal(won.deeds[5]!.owner, 0);
  s = act(s, 0, { t: "pass" });
  assert.equal(s.deeds[5]!.owner, null);
  assert.equal(s.phase, "manage");
});

test("xây nhà cần đủ bộ, xây đều, bán đều; thế chấp cần hết nhà", () => {
  let s = game();
  own(s, 0, 1);
  assert.equal(whyNot(s, 0, { t: "build", tile: 1 }), "need_set");
  own(s, 0, 2);
  s = act(s, 0, { t: "build", tile: 1 });
  fails(s, 0, { t: "build", tile: 1 }, "uneven");
  fails(s, 0, { t: "mortgage", tile: 2 }, "has_house");
  s = act(s, 0, { t: "build", tile: 2 });
  s = act(s, 0, { t: "build", tile: 2 });
  fails(s, 0, { t: "sell", tile: 1 }, "uneven");
  assert.equal(s.players[0]!.cash, 1350);
  s = act(s, 0, { t: "sell", tile: 2 });
  assert.equal(s.players[0]!.cash, 1375);
});

test("thế chấp nhận nửa giá, chuộc lại trả thêm 10%", () => {
  let s = game();
  own(s, 0, 31);
  s = act(s, 0, { t: "mortgage", tile: 31 });
  assert.equal(s.players[0]!.cash, 1700);
  s = act(s, 0, { t: "redeem", tile: 31 });
  assert.equal(s.players[0]!.cash, 1480);
});

test("nợ: phải xoay tiền trước, chỉ được phá sản khi thật sự hết cách", () => {
  const s = game(3);
  own(s, 1, 1, 2); s.deeds[1]!.level = s.deeds[2]!.level = 5; // thuê 180
  own(s, 0, 31, 4);
  s.players[0]!.cash = 20;
  s.players[0]!.pos = 31;
  let d = { ...s };
  d.players[0]!.pos = 30;
  d = roll(d, 1, 2); // qua Xuất phát +200 rồi trả 180
  assert.equal(d.players[0]!.cash, 40);

  s.players[0]!.pos = 0; s.players[0]!.cash = 20;
  s.deeds[5]!.owner = 1; s.deeds[6]!.owner = 1; s.deeds[5]!.level = s.deeds[6]!.level = 5;
  let e = roll(s, 2, 3);
  assert.equal(e.phase, "debt");
  const owed = e.debt!.amount;
  fails(e, 0, { t: "payDebt" }, "no_cash");
  if (liquidity(e, 0) >= owed) fails(e, 0, { t: "bankrupt" }, "can_pay");
  e.deeds[31]!.owner = null;
  const before = e.players[1]!.cash;
  e = act(e, 0, { t: "bankrupt" });
  assert.ok(e.players[0]!.bankrupt);
  assert.equal(e.deeds[4]!.owner, 1);
  assert.equal(e.players[1]!.cash, before + 20);
  assert.equal(e.turn, 1);
});

test("trao đổi: chuyển đúng tài sản, chặn đề nghị sai", () => {
  let s = game(3);
  own(s, 0, 1); own(s, 1, 2, 5, 6); s.deeds[5]!.level = 1;
  fails(s, 0, { t: "propose", to: 1, give: [2], get: [], giveCash: 0, getCash: 0 }, "bad_trade");
  fails(s, 0, { t: "propose", to: 1, give: [1], get: [6], giveCash: 0, getCash: 0 }, "bad_trade");
  fails(s, 0, { t: "propose", to: 1, give: [1, 1], get: [], giveCash: 0, getCash: 0 }, "bad_trade");
  fails(s, 0, { t: "propose", to: 1, give: [], get: [2], giveCash: -5, getCash: 0 }, "bad_trade");
  fails(s, 0, { t: "propose", to: 0, give: [1], get: [], giveCash: 0, getCash: 0 }, "bad_trade");
  s = act(s, 0, { t: "propose", to: 1, give: [], get: [2], giveCash: 90, getCash: 0 });
  fails(s, 0, { t: "roll" }, "not_your_turn");
  s = act(s, 1, { t: "accept" });
  assert.equal(s.deeds[2]!.owner, 0);
  assert.deepEqual(s.players.map((p) => p.cash), [1410, 1590, 1500]);
});

test("đầu hàng giữa đấu giá, giữa trao đổi và khi là chủ nợ đều không kẹt ván", () => {
  let s = act(roll(game(3), 2, 3), 0, { t: "decline" });
  s = act(s, 1, { t: "bid", amount: 10 });
  s = act(s, 0, { t: "resign" });
  assert.equal(actor(s), 2);
  s = act(s, 2, { t: "pass" });
  assert.equal(s.deeds[5]!.owner, 1);
  assert.equal(s.turn, 1);
  assert.equal(s.phase, "roll");

  let t = game(3);
  own(t, 0, 1);
  t = act(t, 0, { t: "propose", to: 1, give: [1], get: [], giveCash: 0, getCash: 10 });
  t = act(t, 1, { t: "resign" });
  assert.equal(t.trade, null);
  assert.equal(actor(t), 0);

  const u = game(3);
  own(u, 1, 31); u.players[0]!.cash = 5; own(u, 0, 5);
  u.debt = { player: 0, amount: 38, to: 1, why: "rent" }; u.phase = "debt";
  assert.equal(act(u, 1, { t: "resign" }).debt!.to, null);
});

test("hết vòng thì xếp hạng theo tổng tài sản", () => {
  let s = game(2, { maxRounds: 1 });
  own(s, 1, 31);
  s.phase = "manage";
  s = act(s, 0, { t: "end" });
  s.phase = "manage";
  s = act(s, 1, { t: "end" });
  assert.equal(s.phase, "over");
  assert.deepEqual(s.ranking, [1, 0]);
  assert.equal(netWorth(s, 1), 1900);
  assert.equal(actor(s), null);
  fails(s, 0, { t: "roll" }, "game_over");
});

test("quỹ Lễ hội gom thuế và trao cho người dừng ở đó", () => {
  let s = game(2, { festivalPot: true });
  s = roll(s, 3, 4);
  assert.equal(s.pot, 100);
  s.phase = "roll"; s.players[0]!.pos = 13;
  s = roll(s, 1, 2);
  assert.equal(s.pot, 0);
  assert.equal(s.players[0]!.cash, 1500);
});

test("bản gửi cho người chơi không lộ RNG và bộ bài", () => {
  const v = publicView(game()) as Record<string, unknown>;
  assert.ok(!("rng" in v) && !("deck" in v));
});
