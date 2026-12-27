import type { Pool, PoolClient } from "pg";
import { DAILY_GIFT, DEFAULT_LOOK, SLOTS, START_COINS, itemOf, type ItemId, type Look, type Profile, type ShopErrorCode, type TopRow } from "@ctp/protocol/tienlen";
import type { User } from "@ctp/protocol";

export type Payout = { userId: string; delta: number; won: boolean };
export type Settled = { paid: Record<string, number>; profiles: Record<string, Profile> };
export interface Wallets {
  /** Hồ sơ của người chơi; lần đầu thì tạo mới. */
  get(id: string): Promise<Profile>;
  gift(id: string): Promise<Profile | ShopErrorCode>;
  buy(id: string, item: ItemId): Promise<Profile | ShopErrorCode>;
  wear(id: string, item: ItemId): Promise<Profile | ShopErrorCode>;
  /** Chia xu của một ván. Không ai bị trừ quá số xu đang có. Gọi lại với cùng mã ván thì không đổi gì. */
  settle(matchId: string, record: unknown, payouts: Payout[]): Promise<Settled>;
  top(limit: number): Promise<TopRow[]>;
}

/** Người thua trả tối đa số xu đang có; người thắng chia nhau phần thu được theo tỉ lệ. Tổng luôn bằng 0. */
export function payable(payouts: Payout[], coins: Record<string, number>): Record<string, number> {
  const out: Record<string, number> = {};
  let pot = 0;
  for (const p of payouts) if (p.delta <= 0) { const pay = Math.min(-p.delta, coins[p.userId] ?? 0); out[p.userId] = pay ? -pay : 0; pot += pay; }
  const winners = payouts.filter((p) => p.delta > 0), due = winners.reduce((s, p) => s + p.delta, 0);
  let rest = pot;
  winners.forEach((p, i) => {
    const share = i === winners.length - 1 ? rest : Math.floor((pot * p.delta) / due);
    out[p.userId] = share;
    rest -= share;
  });
  return out;
}
const owns = (p: Profile, id: ItemId): boolean => itemOf(id)!.price === 0 || p.owned.includes(id);
/** Đồ đã gỡ khỏi shop thì quay về món mặc định. */
const readLook = (raw: Partial<Record<string, string>>): Look =>
  Object.fromEntries(SLOTS.map((s) => [s, itemOf(`${s}.${raw[s]}`)?.key ?? DEFAULT_LOOK[s]])) as Look;
/** Ngày theo giờ Việt Nam, dạng 2026-12-27. */
export const vnDay = (now = Date.now()): string => new Date(now + 7 * 3600_000).toISOString().slice(0, 10);

type Kept = Omit<Profile, "giftReady"> & { giftOn: string | null };
export class MemoryWallets implements Wallets {
  private kept = new Map<string, Kept>();
  private matches = new Map<string, Record<string, number>>();
  private user: (id: string) => User | undefined;
  constructor(user: (id: string) => User | undefined) { this.user = user; }
  private at(id: string): Kept {
    let k = this.kept.get(id);
    if (!k) this.kept.set(id, k = { coins: START_COINS, games: 0, wins: 0, owned: [], look: { ...DEFAULT_LOOK }, giftOn: null });
    return k;
  }
  async get(id: string): Promise<Profile> {
    const { giftOn, ...p } = this.at(id);
    return structuredClone({ ...p, giftReady: giftOn !== vnDay() });
  }
  async gift(id: string) {
    const k = this.at(id);
    if (k.giftOn === vnDay()) return "gift_taken" as const;
    k.giftOn = vnDay(); k.coins += DAILY_GIFT;
    return this.get(id);
  }
  async buy(id: string, item: ItemId) {
    const k = this.at(id), { price } = itemOf(item)!;
    if (owns(await this.get(id), item)) return "owned" as const;
    if (k.coins < price) return "poor" as const;
    k.coins -= price; k.owned.push(item);
    return this.get(id);
  }
  async wear(id: string, item: ItemId) {
    const { slot, key } = itemOf(item)!;
    if (!owns(await this.get(id), item)) return "not_owned" as const;
    Object.assign(this.at(id).look, { [slot]: key });
    return this.get(id);
  }
  async settle(matchId: string, _record: unknown, payouts: Payout[]): Promise<Settled> {
    let paid = this.matches.get(matchId);
    if (!paid) {
      this.matches.set(matchId, paid = payable(payouts, Object.fromEntries(payouts.map((p) => [p.userId, this.at(p.userId).coins]))));
      for (const p of payouts) { const k = this.at(p.userId); k.coins += paid[p.userId]!; k.games++; if (p.won) k.wins++; }
    }
    return { paid, profiles: Object.fromEntries(await Promise.all(payouts.map(async (p) => [p.userId, await this.get(p.userId)] as const))) };
  }
  async top(limit: number) {
    return [...this.kept].filter(([, k]) => k.games > 0).sort((a, b) => b[1].coins - a[1].coins).slice(0, limit).map(([id, k]): TopRow => {
      const u = this.user(id);
      return { name: u?.name ?? "", avatar: u?.avatar ?? null, coins: k.coins, games: k.games, wins: k.wins, frame: k.look.frame };
    });
  }
}

type Row = { user_id: string; coins: number; games: number; wins: number; gift: boolean; owned: ItemId[]; look: Partial<Record<string, string>> };
const COLS = "user_id, coins, games, wins, (gift_on is distinct from $1::date) as gift, owned, look";
const profileOf = (r: Row): Profile => ({ coins: r.coins, games: r.games, wins: r.wins, giftReady: r.gift, owned: r.owned, look: readLook(r.look) });

export class PgWallets implements Wallets {
  private pool: Pool;
  constructor(pool: Pool) { this.pool = pool; }
  private async one(sql: string, args: unknown[], c: Pool | PoolClient = this.pool): Promise<Profile | null> {
    const row = (await c.query<Row>(sql, [vnDay(), ...args])).rows[0];
    return row ? profileOf(row) : null;
  }
  async get(id: string): Promise<Profile> {
    await this.pool.query("insert into tienlen_players (user_id, coins) values ($1, $2) on conflict do nothing", [id, START_COINS]);
    return (await this.one(`select ${COLS} from tienlen_players where user_id = $2`, [id]))!;
  }
  async gift(id: string) {
    await this.get(id);
    return (await this.one(`update tienlen_players set coins = coins + $3, gift_on = $1::date where user_id = $2 and gift_on is distinct from $1::date returning ${COLS}`, [id, DAILY_GIFT])) ?? "gift_taken";
  }
  async buy(id: string, item: ItemId) {
    const { price } = itemOf(item)!, now = await this.get(id);
    if (owns(now, item)) return "owned";
    // Điều kiện nằm trong câu lệnh, nên bấm mua hai lần cùng lúc cũng chỉ trừ xu một lần.
    return (await this.one(`update tienlen_players set coins = coins - $3, owned = owned || $4::text where user_id = $2 and coins >= $3 and not ($4::text = any (owned)) returning ${COLS}`, [id, price, item]))
      ?? (owns(await this.get(id), item) ? "owned" : "poor");
  }
  async wear(id: string, item: ItemId) {
    const { slot, key, price } = itemOf(item)!;
    await this.get(id);
    return (await this.one(`update tienlen_players set look = look || jsonb_build_object($3::text, $4::text) where user_id = $2 and ($5 or $6::text = any (owned)) returning ${COLS}`, [id, slot, key, price === 0, item])) ?? "not_owned";
  }
  async settle(matchId: string, record: unknown, payouts: Payout[]): Promise<Settled> {
    const ids = payouts.map((p) => p.userId).sort(), c = await this.pool.connect();
    try {
      await c.query("begin");
      // Khóa theo thứ tự id để hai ván kết thúc cùng lúc không khóa chéo nhau.
      const rows = (await c.query<{ user_id: string; coins: number }>("select user_id, coins from tienlen_players where user_id = any ($1::uuid[]) order by user_id for update", [ids])).rows;
      const old = (await c.query<{ paid: Record<string, number> }>("select paid from tienlen_matches where id = $1", [matchId])).rows[0];
      const paid = old?.paid ?? payable(payouts, Object.fromEntries(rows.map((r) => [r.user_id, r.coins])));
      if (!old) {
        await c.query("insert into tienlen_matches (id, record, paid) values ($1, $2, $3)", [matchId, JSON.stringify(record), JSON.stringify(paid)]);
        for (const p of payouts) await c.query("update tienlen_players set coins = coins + $2, games = games + 1, wins = wins + $3 where user_id = $1", [p.userId, paid[p.userId], p.won ? 1 : 0]);
      }
      const now = (await c.query<Row>(`select ${COLS} from tienlen_players where user_id = any ($2::uuid[])`, [vnDay(), ids])).rows;
      await c.query("commit");
      return { paid, profiles: Object.fromEntries(now.map((r) => [r.user_id, profileOf(r)])) };
    } catch (e) { await c.query("rollback").catch(() => {}); throw e; } finally { c.release(); }
  }
  async top(limit: number) {
    const { rows } = await this.pool.query<Omit<TopRow, "frame"> & { look: Partial<Record<string, string>> }>(
      `select u.name, u.avatar, t.coins, t.games, t.wins, t.look from tienlen_players t join users u on u.id = t.user_id
        where t.games > 0 order by t.coins desc, t.user_id limit $1`, [limit]);
    return rows.map(({ look, ...r }): TopRow => ({ ...r, frame: readLook(look).frame }));
  }
}
