type Waiting = { id: string; rating: number; mode: string; since: number };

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
  private modes: string[];
  private tableSize: number;
  private second: number;
  constructor(modes: string[], tableSize: number, second: number) { this.modes = modes; this.tableSize = tableSize; this.second = second; }

  get size(): number { return this.waiting.size; }
  add(id: string, rating: number, mode: string): void { this.waiting.set(id, { id, rating, mode, since: Date.now() }); }
  /** Trả về chế độ người đó đang chờ, nếu có. */
  remove(id: string): string | undefined {
    const mode = this.waiting.get(id)?.mode;
    this.waiting.delete(id);
    return mode;
  }
  ids(mode: string): string[] { return [...this.waiting.values()].filter((w) => w.mode === mode).map((w) => w.id); }

  /** Lấy ra khỏi hàng mọi bàn đã ghép được. */
  take(now = Date.now()): { mode: string; ids: string[] }[] {
    const tables: { mode: string; ids: string[] }[] = [];
    for (const mode of this.modes) for (let t; (t = this.table(mode, now));) {
      for (const id of t) this.waiting.delete(id);
      tables.push({ mode, ids: t });
    }
    return tables;
  }
  private table(mode: string, now: number): string[] | null {
    const pool = [...this.waiting.values()].filter((w) => w.mode === mode).sort((a, b) => a.rating - b.rating);
    if (pool.length < 2) return null;
    const oldest = pool.reduce((a, b) => (b.since < a.since ? b : a));
    const waited = (now - oldest.since) / this.second, gap = (w: Waiting) => Math.abs(w.rating - oldest.rating);
    // Khoảng điểm nới dần theo thời gian chờ; chờ lâu thì chấp nhận bàn ít người hơn.
    const near = pool.filter((w) => gap(w) <= 100 + 25 * waited).sort((a, b) => gap(a) - gap(b)).slice(0, this.tableSize);
    return near.length >= (waited > 20 ? 2 : waited > 10 ? 3 : this.tableSize) ? near.map((w) => w.id) : null;
  }
}
