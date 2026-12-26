import {
  PRESETS, actor, apply, createGame, decide, next, publicView, randomSeed, seedFrom,
  type Action, type BotLevel, type GameEvent, type GameState, type PublicState, type Rng, type Rules,
} from "@ctp/engine";
import { load, store } from "./prefs.ts";

export type Update = { state: PublicState; events: GameEvent[] };
export type SeatInfo = { name: string; bot: BotLevel | null; online: boolean; auto: boolean };
/** Nguồn dữ liệu của màn chơi. Ván với máy, online và xem lại đều dùng chung một giao diện. */
export interface Session {
  kind: "local" | "online" | "replay";
  me: number | null;
  current(): PublicState;
  subscribe(cb: (u: Update) => void): () => void;
  send(a: Action): void;
  /** Màn chơi gọi khi đã diễn xong hoạt cảnh. */
  idle?(): void;
}
export type Record_ = { seed: Rng; rules: Rules; players: { id: string; name: string; bot: BotLevel | null }[]; log: [number, Action][]; ranking?: number[] };
export type LocalMatch = Record_ & { id: string; at: string };

class Emitter {
  private subs = new Set<(u: Update) => void>();
  subscribe = (cb: (u: Update) => void) => { this.subs.add(cb); return () => { this.subs.delete(cb); }; };
  protected emit(u: Update) { for (const s of this.subs) s(u); }
}

/** Tìm hạt giống cho ra đúng cặp xúc xắc, chỉ dùng cho bài hướng dẫn. */
function rigged(a: number, b: number): Rng {
  for (let n = 1; ; n++) {
    const r = seedFrom(n), probe = [...r] as Rng;
    if (Math.floor(next(probe) * 6) + 1 === a && Math.floor(next(probe) * 6) + 1 === b) return r;
  }
}

export class LocalSession extends Emitter implements Session {
  kind = "local" as const;
  me = 0;
  onError: (code: string) => void = () => {};
  rec: Record_;
  tutorial: boolean;
  private state: GameState;
  private script: [number, number][];
  private timer: ReturnType<typeof setTimeout> | undefined;

  private constructor(rec: Record_, state: GameState, tutorial = false) {
    super();
    this.rec = rec; this.state = state; this.tutorial = tutorial;
    this.script = tutorial ? [[2, 3], [2, 3], [3, 3], [2, 3]] : [];
  }
  static create(name: string, bots: { name: string; level: BotLevel }[], rules: Rules): LocalSession {
    const seed = randomSeed();
    const players = [{ id: "me", name, bot: null }, ...bots.map((b, i) => ({ id: `b${i}`, name: b.name, bot: b.level }))];
    const s = new LocalSession({ seed, rules, players, log: [] }, createGame(players, rules, seed));
    s.save();
    return s;
  }
  static resume(): LocalSession | null {
    const rec = load<Record_ | null>("save", null);
    if (!rec) return null;
    try {
      return new LocalSession(rec, rec.log.reduce((g, [p, a]) => apply(g, p, a).state, createGame(rec.players, rec.rules, rec.seed)));
    } catch { store("save", null); return null; }
  }
  static guided(name: string, bot: string): LocalSession {
    const seed = randomSeed(), rules: Rules = { ...PRESETS.classic, maxRounds: 15, auction: false };
    const players = [{ id: "me", name, bot: null }, { id: "b0", name: bot, bot: "easy" as const }];
    const state = createGame(players, rules, seed);
    state.deeds[6]!.owner = 0;
    return new LocalSession({ seed, rules, players, log: [] }, state, true);
  }
  current() { return publicView(this.state); }
  send(a: Action) { this.act(0, a); }
  private act(p: number, a: Action) {
    clearTimeout(this.timer); this.timer = undefined;
    try {
      if (a.t === "roll" && this.script.length) this.state = { ...this.state, rng: rigged(...this.script.shift()!) };
      const { state, events } = apply(this.state, p, a);
      this.state = state;
      this.rec.log.push([p, a]);
      if (state.phase === "over") this.archive(state.ranking!); else this.save();
      this.emit({ state: publicView(state), events });
    } catch (e) { this.onError((e as { code?: string }).code ?? "other"); }
  }
  idle() {
    const p = actor(this.state), bot = p === null ? null : this.state.players[p]!.bot;
    if (p === null || !bot || this.timer) return;
    this.timer = setTimeout(() => { this.timer = undefined; this.act(p, decide(publicView(this.state), bot)); }, 450);
  }
  stop() { clearTimeout(this.timer); this.timer = undefined; }
  private save() { if (!this.tutorial) store("save", this.rec); }
  private archive(ranking: number[]) {
    if (this.tutorial) return;
    store("save", null);
    this.rec.ranking = ranking;
    const m: LocalMatch = { ...this.rec, id: Date.now().toString(36), at: new Date().toISOString() };
    store("matches", [m, ...load<LocalMatch[]>("matches", [])].slice(0, 10));
  }
}

export class ReplaySession extends Emitter implements Session {
  kind = "replay" as const;
  me = null;
  at = 0;
  rec: Record_;
  private state: GameState;
  constructor(rec: Record_) { super(); this.rec = rec; this.state = createGame(rec.players, rec.rules, rec.seed); }
  current() { return publicView(this.state); }
  send() {}
  get done() { return this.at >= this.rec.log.length; }
  step() {
    const m = this.rec.log[this.at];
    if (!m) return;
    this.at++;
    const { state, events } = apply(this.state, m[0], m[1]);
    this.state = state;
    this.emit({ state: publicView(state), events });
  }
}
