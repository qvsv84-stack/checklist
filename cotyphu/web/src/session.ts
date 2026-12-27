import {
  actor, apply, decide, opening, publicView, randomSeed, replay,
  type Action, type BotLevel, type GameEvent, type GameRecord, type GameState, type PublicState, type Rng, type Rules,
} from "@ctp/engine";
import type { MatchRecord } from "@ctp/protocol";
import { load, store } from "./storage.ts";

export type Update = { state: PublicState; events: GameEvent[] };
/** Nguồn dữ liệu của màn chơi. Ván với máy, online và xem lại đều dùng chung một giao diện. */
export interface Session {
  /** Ghế của mình, hoặc null khi chỉ xem. */
  me: number | null;
  current(): PublicState;
  subscribe(cb: (u: Update) => void): () => void;
  send(a: Action): void;
  /** Màn chơi gọi khi đã diễn xong hoạt cảnh. */
  idle?(): void;
}
export type LocalMatch = MatchRecord & { id: string; at: string };

class Emitter {
  private subs = new Set<(u: Update) => void>();
  subscribe = (cb: (u: Update) => void) => { this.subs.add(cb); return () => { this.subs.delete(cb); }; };
  protected emit(u: Update) { for (const s of this.subs) s(u); }
}

type LocalOptions = {
  state?: GameState;
  /** Lưu lại để chơi tiếp và xem lại. */
  keep: boolean;
  /** Hạt giống cho lần gieo sắp tới, để dàn dựng xúc xắc. */
  nextRoll?: () => Rng | undefined;
};
/** Ván với máy, chạy ngay trong trình duyệt. Người chơi luôn ngồi ghế 0. */
export class LocalSession extends Emitter implements Session {
  me = 0;
  onError: (code: string) => void = () => {};
  readonly record: GameRecord;
  private state: GameState;
  private options: LocalOptions;
  private timer: ReturnType<typeof setTimeout> | undefined;

  constructor(record: GameRecord, options: LocalOptions) {
    super();
    this.record = record; this.options = options; this.state = options.state ?? opening(record);
  }
  static create(name: string, bots: { name: string; level: BotLevel }[], rules: Rules): LocalSession {
    const s = new LocalSession({ seed: randomSeed(), rules, players: localPlayers(name, bots), log: [] }, { keep: true });
    s.save();
    return s;
  }
  static hasSaved(): boolean { return load("save", null) !== null; }
  static resume(): LocalSession | null {
    const record = load<GameRecord | null>("save", null);
    if (!record) return null;
    try { return new LocalSession(record, { keep: true, state: replay(record) }); } catch { store("save", null); return null; }
  }
  static finished(): LocalMatch[] { return load<LocalMatch[]>("matches", []); }

  current() { return publicView(this.state); }
  send(a: Action) { this.act(this.me, a); }
  private act(p: number, a: Action) {
    this.stop();
    try {
      const rng = a.t === "roll" ? this.options.nextRoll?.() : undefined;
      const { state, events } = apply(rng ? { ...this.state, rng } : this.state, p, a);
      this.state = state;
      this.record.log.push([p, a]);
      if (state.ranking) this.archive(state.ranking); else this.save();
      this.emit({ state: publicView(state), events });
    } catch (e) { this.onError((e as { code?: string }).code ?? "other"); }
  }
  idle() {
    const p = actor(this.state), bot = p === null ? null : this.state.players[p]!.bot;
    if (p === null || !bot || this.timer) return;
    this.timer = setTimeout(() => this.act(p, decide(publicView(this.state), bot)), 450);
  }
  stop() { clearTimeout(this.timer); this.timer = undefined; }
  private save() { if (this.options.keep) store("save", this.record); }
  private archive(ranking: number[]) {
    if (!this.options.keep) return;
    store("save", null);
    const m: LocalMatch = { ...this.record, ranking, id: Date.now().toString(36), at: new Date().toISOString() };
    store("matches", [m, ...LocalSession.finished()].slice(0, 10));
  }
}
export const localPlayers = (name: string, bots: { name: string; level: BotLevel }[]): GameRecord["players"] =>
  [{ id: "me", name, bot: null }, ...bots.map((b, i) => ({ id: `b${i}`, name: b.name, bot: b.level }))];

/** Phát lại một ván đã ghi. Tự đi tiếp mỗi khi màn chơi diễn xong một nước, trừ khi đang tạm dừng. */
export class ReplaySession extends Emitter implements Session {
  me = null;
  at = 0;
  playing = true;
  private record: GameRecord;
  private state: GameState;
  private timer: ReturnType<typeof setTimeout> | undefined;
  constructor(record: GameRecord) { super(); this.record = record; this.state = opening(record); }
  current() { return publicView(this.state); }
  send() {}
  get done() { return this.at >= this.record.log.length; }
  step() {
    clearTimeout(this.timer);
    const m = this.record.log[this.at];
    if (!m) return;
    this.at++;
    const { state, events } = apply(this.state, m[0], m[1]);
    this.state = state;
    this.emit({ state: publicView(state), events });
  }
  play() { this.playing = true; this.idle(); }
  pause() { this.playing = false; clearTimeout(this.timer); }
  idle() {
    clearTimeout(this.timer);
    if (this.playing && !this.done) this.timer = setTimeout(() => this.step(), 350);
  }
}
