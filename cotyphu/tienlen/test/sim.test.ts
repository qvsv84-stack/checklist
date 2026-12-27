import assert from "node:assert/strict";
import { test } from "node:test";
import { seedFrom, next, type BotLevel } from "@ctp/common";
import { DEFAULT_RULES, actor, apply, decide, opening, pointsOf, viewFor, type GameRecord } from "../src/index.ts";

function game(levels: BotLevel[], n: number) {
  const seed = seedFrom(n), rand = seedFrom(n + 1e6);
  const rec: GameRecord = { seed, rules: DEFAULT_RULES, players: levels.map((bot, i) => ({ id: `${i}`, name: `${i}`, bot })), leader: n % 3 ? "0" : null, log: [] };
  let s = opening(rec), moves = 0;
  for (let p; (p = actor(s)) !== null; moves++) {
    assert.ok(moves < 400, `ván ${n} không kết thúc`);
    s = apply(s, p, n % 11 === 0 && moves === 9 ? { t: "resign" } : decide(viewFor(s, p), p, levels[p]!, () => next(rand))).state;
    const left = s.players.reduce((a, x) => a + x.hand.length, 0);
    assert.ok(left <= 13 * levels.length);
    if (s.phase === "play") assert.equal(s.players[s.turn]!.out, null);
  }
  assert.deepEqual([...s.ranking!].sort(), levels.map((_, i) => i));
  assert.equal(pointsOf(s).reduce((a, b) => a + b, 0), 0);
  return s;
}
test("600 ván máy tự đấu: luôn kết thúc, đủ hạng, tổng điểm bằng 0", () => {
  for (let n = 0; n < 600; n++) game((["easy", "medium", "hard", "medium"] as BotLevel[]).slice(0, 2 + (n % 3)), n);
});
test("máy khó thắng máy dễ", () => {
  let wins = 0;
  for (let n = 0; n < 200; n++) if (game(n % 2 ? ["hard", "easy"] : ["easy", "hard"], n * 7 + 1).ranking![0] === (n % 2 ? 0 : 1)) wins++;
  assert.ok(wins > 120, `thắng ${wins}/200`);
});
