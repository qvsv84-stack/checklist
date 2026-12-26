import assert from "node:assert/strict";
import { test } from "node:test";
import {
  OWNABLE, PRESETS, actor, apply, createGame, decide, groupOf, next, publicView, seedFrom, tilesInGroup, timeoutAction,
  type Action, type BotLevel, type GameState,
} from "../src/index.ts";

function check(s: GameState): void {
  for (const p of s.players) assert.ok(Number.isInteger(p.cash) && p.cash >= 0, `tiền sai: ${p.cash}`);
  for (const i of OWNABLE) {
    const d = s.deeds[i]!;
    if (d.owner !== null) assert.ok(!s.players[d.owner]!.bankrupt, "người phá sản còn giữ đất");
    if (d.level) {
      const mates = tilesInGroup(groupOf(i)!).map((k) => s.deeds[k]!);
      assert.ok(mates.every((m) => m.owner === d.owner && !m.mortgaged && Math.abs(m.level - d.level) <= 1), "nhà xây lệch");
    }
  }
  const a = actor(s);
  if (a === null) assert.equal(new Set(s.ranking).size, s.players.length);
  else assert.ok(!s.players[a]!.bankrupt, "đến lượt người đã phá sản");
}

function play(levels: BotLevel[], seed: number, rules = PRESETS.classic as GameState["rules"], chaos = false) {
  const start = createGame(levels.map((bot, i) => ({ id: `b${i}`, name: `B${i}`, bot })), rules, seedFrom(seed));
  const rng = seedFrom(seed + 1e6), rand = () => next(rng);
  let s = start;
  const log: [number, Action][] = [];
  for (let n = 0; ; n++) {
    const p = actor(s);
    if (p === null) return { s, start, log };
    assert.ok(n < 20000, "ván không kết thúc");
    let a: Action = decide(publicView(s), levels[p]!, rand);
    if (chaos && rand() < 0.1) a = timeoutAction(s);
    if (chaos && rand() < 0.002) a = { t: "resign" };
    s = apply(s, p, a).state;
    log.push([p, a]);
    check(s);
  }
}

test("1200 ván máy đấu máy: luôn hợp lệ, luôn kết thúc", () => {
  const all: BotLevel[] = ["easy", "medium", "hard"];
  for (let i = 0; i < 1200; i++) {
    const levels = Array.from({ length: 2 + (i % 3) }, (_, k) => all[(i + k) % 3]!);
    play(levels, i, i % 2 ? PRESETS.quick : PRESETS.classic, i % 4 === 0);
  }
});

test("chơi lại từ hạt giống và danh sách nước đi cho đúng kết quả", () => {
  for (let i = 0; i < 20; i++) {
    const { s, start, log } = play(["hard", "medium", "easy"], 500 + i);
    assert.deepEqual(log.reduce((g, [p, a]) => apply(g, p, a).state, start), s);
  }
});

test("bot khó hơn thắng nhiều hơn", () => {
  const rate = (a: BotLevel, b: BotLevel) => {
    let wins = 0;
    for (let i = 0; i < 500; i++) {
      const flip = i % 2;
      if (play(flip ? [b, a] : [a, b], 9000 + i).s.ranking![0] === flip) wins++;
    }
    return wins / 500;
  };
  const hm = rate("hard", "medium"), me = rate("medium", "easy"), he = rate("hard", "easy");
  console.log(`tỉ lệ thắng: khó/vừa ${hm}, vừa/dễ ${me}, khó/dễ ${he}`);
  assert.ok(hm > 0.53 && me > 0.6 && he > 0.65);
});
