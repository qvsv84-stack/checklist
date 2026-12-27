import { apply, createGame } from "./game.ts";
import type { Rng } from "./rng.ts";
import type { BotLevel, Rules } from "./rules.ts";
import type { Action, GameState } from "./state.ts";

/** Đủ để dựng lại toàn bộ ván: ván là hàm của hạt giống, luật, người chơi và danh sách nước đi. */
export type GameRecord = {
  seed: Rng; rules: Rules;
  players: { id: string; name: string; bot: BotLevel | null }[];
  log: [player: number, action: Action][];
};
export const opening = (r: GameRecord): GameState => createGame(r.players, r.rules, r.seed);
export const replay = (r: GameRecord): GameState => r.log.reduce((s, [p, a]) => apply(s, p, a).state, opening(r));
