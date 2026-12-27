import { randomSeed } from "@ctp/common";
import {
  MAX_PLAYERS, MIN_PLAYERS, actor, apply, decide, opening, parseAction, parseRules, pointsOf, timeoutAction, viewFor,
  type Action, type GameEvent, type GameRecord, type GameState, type Rules, type View,
} from "@ctp/tienlen";
import { DEFAULT_LOOK, MIN_STAKES, START_COINS, showMs, type Badge, type Profile } from "@ctp/protocol/tienlen";
import type { GameKind } from "../kind.ts";
import type { Wallets } from "./wallets.ts";

export const badgeOf = ({ coins, look }: Profile): Badge => ({ coins, look });

export const tienlen = (wallets: Wallets): GameKind<Rules, Badge, Action, GameState, View, GameEvent, GameRecord> => ({
  name: "tienlen",
  minPlayers: MIN_PLAYERS, maxPlayers: MAX_PLAYERS,
  queues: {}, openTable: { restMs: 12_000 },
  parseRules, parseAction, apply, actor, showMs,
  badge: async (user) => badgeOf(await wallets.get(user.id)),
  botBadge: { coins: START_COINS, look: DEFAULT_LOOK },
  rating: (m) => m.coins,
  cantSit: (m, rules) => (m.coins < rules.stake * MIN_STAKES ? "cant_afford" : null),
  deal(players, rules, previous) {
    const leader = previous?.record.players[previous.state.ranking![0]!]!.id ?? null;
    const record: GameRecord = { seed: randomSeed(), rules, players, leader, log: [] };
    return { record, state: opening(record), events: [{ t: "deal" }] };
  },
  ranking: (s) => s.ranking,
  playing: (s, p) => !s.players[p]!.out,
  view: viewFor,
  clockKey: (s) => [s.turn, s.trick?.by, s.trick?.cards[0], s.players.map((p) => p.hand.length)].join(),
  seconds: (s) => s.rules.turnSeconds,
  decide: (s, p, level) => decide(viewFor(s, p), p, level),
  timeout: timeoutAction,
  resign: { t: "resign" },
  resigned: (a) => a.t === "resign",
  async finish({ match: { id, record, state }, humans }) {
    // Bàn có máy là bàn tập, không tính xu.
    if (record.players.some((p) => p.bot)) return { deltas: {}, badges: {} };
    const points = pointsOf(state);
    const { paid, profiles } = await wallets.settle(id, record, humans.map((h) => {
      const p = record.players.findIndex((x) => x.id === h.id);
      return { userId: h.id, delta: points[p]! * record.rules.stake, won: h.place === 1 };
    }));
    return { deltas: paid, badges: Object.fromEntries(Object.entries(profiles).map(([uid, p]) => [uid, badgeOf(p)])) };
  },
});
