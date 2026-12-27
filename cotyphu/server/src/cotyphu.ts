import { randomInt } from "node:crypto";
import {
  MAX_PLAYERS, MIN_PLAYERS, PRESETS, actor, apply, decide, opening, parseAction, parseRules, publicView, randomSeed, stepOf, timeoutAction,
  type Action, type GameEvent, type GameRecord, type GameState, type PublicState, type Rules,
} from "@ctp/engine";
import { showMs, type Badge } from "@ctp/protocol";
import type { GameKind } from "./kind.ts";
import { eloDeltas } from "./matchmaking.ts";
import type { Store } from "./store.ts";

export const cotyphu = (store: Store): GameKind<Rules, Badge, Action, GameState, PublicState, GameEvent, GameRecord> => ({
  name: "cotyphu",
  minPlayers: MIN_PLAYERS, maxPlayers: MAX_PLAYERS,
  queues: PRESETS, openTable: null,
  parseRules, parseAction, apply, actor, showMs,
  badge: async (user) => ({ mmr: user.mmr }),
  botBadge: { mmr: 1000 },
  rating: (m) => m.mmr,
  cantSit: () => null,
  deal(players, rules) {
    const order = [...players];
    for (let i = order.length - 1; i > 0; i--) {
      const j = randomInt(i + 1);
      [order[i], order[j]] = [order[j]!, order[i]!];
    }
    const record: GameRecord = { seed: randomSeed(), rules, players: order, log: [] };
    return { record, state: opening(record), events: [] };
  },
  ranking: (s) => s.ranking,
  playing: (s, p) => !s.players[p]!.bankrupt,
  view: publicView,
  // Mua bán, xây cất trong lượt không làm đồng hồ chạy lại.
  clockKey: (s) => [s.round, s.turn, stepOf(s), actor(s), s.doubles, s.auction?.bid, s.auction?.active.length, s.tradesThisTurn].join(),
  seconds: (s) => (s.trade || s.auction ? Math.min(20, s.rules.turnSeconds) : s.rules.turnSeconds),
  decide: (s, _p, level) => decide(publicView(s), level),
  timeout: timeoutAction,
  resign: { t: "resign" },
  resigned: (a) => a.t === "resign",
  async finish({ match, ranked, humans }) {
    const deltas = ranked ? eloDeltas(humans.map((h) => ({ id: h.id, mmr: h.badge.mmr }))) : {};
    await store.finishMatch(match.id, ranked, { ...match.record, ranking: match.state.ranking! }, humans.map((h) => ({ userId: h.id, place: h.place, delta: deltas[h.id] ?? 0 })));
    return { deltas, badges: Object.fromEntries(humans.map((h) => [h.id, { mmr: h.badge.mmr + (deltas[h.id] ?? 0) }])) };
  },
});
