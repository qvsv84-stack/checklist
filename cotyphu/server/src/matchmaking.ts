import { MAX_PLAYERS, MODES, type Mode } from "@ctp/engine";
import type { User } from "@ctp/protocol";

type Waiting = { user: User; mode: Mode; since: number };

/** Elo từng cặp, chia cho số đối thủ. `places` xếp theo thứ hạng, hạng nhất trước. */
export function eloDeltas(places: { id: string; mmr: number }[]): Record<string, number> {
  const k = 32 / Math.max(1, places.length - 1);
  return Object.fromEntries(places.map((a, i) => {
    let d = 0;
    places.forEach((b, j) => { if (i !== j) d += k * ((i < j ? 1 : 0) - 1 / (1 + 10 ** ((b.mmr - a.mmr) / 400))); });
    return [a.id, Math.round(d)];
  }));
}

/** Hàng chờ xếp hạng. Chỉ biết ai đang chờ và ai hợp với ai, không biết phòng hay kết nối. */
export class Queue {
  private waiting = new Map<string, Waiting>();
  private second: number;
  constructor(second: number) { this.second = second; }

  get size(): number { return this.waiting.size; }
  add(user: User, mode: Mode): void { this.waiting.set(user.id, { user, mode, since: Date.now() }); }
  /** Trả về chế độ người đó đang chờ, nếu có. */
  remove(id: string): Mode | undefined {
    const mode = this.waiting.get(id)?.mode;
    this.waiting.delete(id);
    return mode;
  }
  ids(mode: Mode): string[] { return [...this.waiting.values()].filter((w) => w.mode === mode).map((w) => w.user.id); }

  /** Lấy ra khỏi hàng mọi bàn đã ghép được. */
  take(now = Date.now()): { mode: Mode; users: User[] }[] {
    const tables: { mode: Mode; users: User[] }[] = [];
    for (const mode of MODES) for (let t; (t = this.table(mode, now));) {
      for (const u of t) this.waiting.delete(u.id);
      tables.push({ mode, users: t });
    }
    return tables;
  }
  private table(mode: Mode, now: number): User[] | null {
    const pool = [...this.waiting.values()].filter((w) => w.mode === mode).sort((a, b) => a.user.mmr - b.user.mmr);
    if (pool.length < 2) return null;
    const oldest = pool.reduce((a, b) => (b.since < a.since ? b : a));
    const waited = (now - oldest.since) / this.second, gap = (w: Waiting) => Math.abs(w.user.mmr - oldest.user.mmr);
    // Khoảng điểm nới dần theo thời gian chờ; chờ lâu thì chấp nhận bàn ít người hơn.
    const near = pool.filter((w) => gap(w) <= 100 + 25 * waited).sort((a, b) => gap(a) - gap(b)).slice(0, MAX_PLAYERS);
    return near.length >= (waited > 20 ? 2 : waited > 10 ? 3 : MAX_PLAYERS) ? near.map((w) => w.user) : null;
  }
}
