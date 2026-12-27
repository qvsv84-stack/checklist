import { BOT_NAMES, PRESETS, opening, randomSeed, seedForDice, tileAt, type GameRecord } from "@ctp/engine";
import { LocalSession, localPlayers } from "../session.ts";
import { load, store } from "../storage.ts";

export const LESSON_STEPS = ["intro", "roll", "buy", "build", "end", "rent", "double", "jail", "money", "trade", "done"] as const;
export type LessonStep = (typeof LESSON_STEPS)[number];
/** Người học có sẵn `owned`, gieo trúng `target` là đủ bộ. Lời hướng dẫn trong i18n nhắc tên hai ô này. */
export const LESSON = { owned: tileAt("tamdao"), target: tileAt("sapa") };
/** Bốn lần gieo đầu: mình tới Sa Pa, đối thủ tới Sa Pa, rồi một lần đổ đôi. */
const DICE = [[2, 3], [2, 3], [3, 3], [2, 3]] as const;

export const lessonTaken = (): boolean => load("learned", false);
export function startLesson(name: string): LocalSession {
  store("learned", true);
  const record: GameRecord = {
    seed: randomSeed(), rules: { ...PRESETS.classic, maxRounds: 15, auction: false },
    players: localPlayers(name, [{ name: BOT_NAMES[0], level: "easy" }]), log: [],
  };
  const state = opening(record), dice = [...DICE];
  state.deeds[LESSON.owned]!.owner = 0;
  return new LocalSession(record, { state, keep: false, nextRoll: () => { const d = dice.shift(); return d && seedForDice(d[0], d[1]); } });
}
