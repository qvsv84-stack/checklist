import { randomUUID } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import pg from "pg";
import type { MatchRecord, MatchSummary, User } from "@ctp/protocol";
import type { Member } from "./member.ts";
import { MemoryWallets, PgWallets, type Wallets } from "./tienlen/wallets.ts";

export type Result = { userId: string; place: number; delta: number };
/** Tăng khi luật đổi khiến ván cũ xem lại ra kết quả khác. Lưu kèm mỗi ván. */
const ENGINE_VERSION = 1;

export interface RoomStore {
  /** `game` là tên game sở hữu phòng. */
  saveRoom(game: string, code: string, data: unknown): Promise<void>;
  deleteRoom(code: string): Promise<void>;
  loadRooms(game: string): Promise<unknown[]>;
}
export interface Store extends RoomStore {
  /** Xu, đồ và trang bị của Tiến Lên. */
  readonly wallets: Wallets;
  createUser(name: string): Promise<User>;
  getUser(id: string): Promise<User | null>;
  rename(id: string, name: string): Promise<User | null>;
  /** Tạo hoặc cập nhật tài khoản của một thành viên app, nhận dạng bằng `appId`. */
  saveMember(m: Member): Promise<User>;
  leaderboard(limit: number): Promise<User[]>;
  finishMatch(id: string, ranked: boolean, record: MatchRecord, results: Result[]): Promise<void>;
  getMatch(id: string): Promise<MatchRecord | null>;
  history(userId: string, limit: number): Promise<MatchSummary[]>;
  close(): Promise<void>;
}

/** Dùng khi phát triển và kiểm thử. Tắt server là mất dữ liệu. */
export class MemoryStore implements Store {
  users = new Map<string, User>();
  private members = new Map<string, string>();
  readonly wallets = new MemoryWallets((id) => this.users.get(id));
  rooms = new Map<string, { game: string; data: string }>();
  matches = new Map<string, { ranked: boolean; record: MatchRecord; results: Result[]; at: string }>();
  async createUser(name: string) {
    const u: User = { id: randomUUID(), name, avatar: null, mmr: 1000, games: 0, wins: 0 };
    this.users.set(u.id, u);
    return { ...u };
  }
  async getUser(id: string) { const u = this.users.get(id); return u ? { ...u } : null; }
  async rename(id: string, name: string) {
    const u = this.users.get(id);
    if (!u) return null;
    u.name = name;
    return { ...u };
  }
  async saveMember({ appId, name, avatar }: Member) {
    const id = this.members.get(appId) ?? (await this.createUser(name)).id;
    this.members.set(appId, id);
    return { ...Object.assign(this.users.get(id)!, { name, avatar }) };
  }
  async leaderboard(limit: number) {
    return [...this.users.values()].filter((u) => u.games > 0).sort((a, b) => b.mmr - a.mmr).slice(0, limit);
  }
  async saveRoom(game: string, code: string, data: unknown) { this.rooms.set(code, { game, data: JSON.stringify(data) }); }
  async deleteRoom(code: string) { this.rooms.delete(code); }
  async loadRooms(game: string) { return [...this.rooms.values()].filter((r) => r.game === game).map((r) => JSON.parse(r.data) as unknown); }
  async finishMatch(id: string, ranked: boolean, record: MatchRecord, results: Result[]) {
    if (this.matches.has(id)) return;
    this.matches.set(id, { ranked, record, results, at: new Date().toISOString() });
    if (ranked) for (const r of results) {
      const u = this.users.get(r.userId);
      if (u) { u.mmr += r.delta; u.games++; if (r.place === 1) u.wins++; }
    }
  }
  async getMatch(id: string) { return this.matches.get(id)?.record ?? null; }
  async history(userId: string, limit: number) {
    return [...this.matches].reverse().flatMap(([id, m]): MatchSummary[] => {
      const r = m.results.find((x) => x.userId === userId);
      return r ? [{ id, ranked: m.ranked, place: r.place, delta: r.delta, players: m.record.players.map((p) => p.name), finishedAt: m.at }] : [];
    }).slice(0, limit);
  }
  async close() {}
}

const USER = "id, name, avatar, mmr, games, wins";

export class PgStore implements Store {
  readonly wallets: PgWallets;
  private pool: pg.Pool;
  private constructor(url: string) {
    this.pool = new pg.Pool({ connectionString: url, max: 10, connectionTimeoutMillis: 15_000 });
    // Cơ sở dữ liệu miễn phí tự ngủ và cắt kết nối rảnh. Không nghe sự kiện này thì cả server sẽ sập.
    this.pool.on("error", (e) => console.error("db idle connection lost:", e.message));
    this.wallets = new PgWallets(this.pool);
  }

  /** Nối tới cơ sở dữ liệu và cập nhật bảng. */
  static async open(url: string): Promise<PgStore> {
    const store = new PgStore(url);
    await store.migrate();
    return store;
  }
  private async migrate(): Promise<void> {
    const dir = new URL("../migrations/", import.meta.url);
    const c = await this.pool.connect();
    try {
      await c.query("select pg_advisory_lock(727001)");
      await c.query("create table if not exists schema_migrations (name text primary key, applied_at timestamptz not null default now())");
      const done = new Set((await c.query<{ name: string }>("select name from schema_migrations")).rows.map((r) => r.name));
      for (const f of (await readdir(dir)).filter((n) => n.endsWith(".sql") && !done.has(n)).sort()) {
        await c.query("begin");
        try {
          await c.query(await readFile(new URL(f, dir), "utf8"));
          await c.query("insert into schema_migrations (name) values ($1)", [f]);
          await c.query("commit");
        } catch (e) { await c.query("rollback"); throw e; }
      }
    } finally {
      await c.query("select pg_advisory_unlock(727001)").catch(() => {});
      c.release();
    }
  }
  private async one<T extends pg.QueryResultRow>(sql: string, args: unknown[]): Promise<T | null> {
    return (await this.pool.query<T>(sql, args)).rows[0] ?? null;
  }
  async createUser(name: string) {
    return (await this.one<User>(`insert into users (id, name) values ($1, $2) returning ${USER}`, [randomUUID(), name]))!;
  }
  getUser(id: string) { return this.one<User>(`select ${USER} from users where id = $1`, [id]); }
  rename(id: string, name: string) { return this.one<User>(`update users set name = $2 where id = $1 returning ${USER}`, [id, name]); }
  async saveMember({ appId, name, avatar }: Member) {
    return (await this.one<User>(
      `insert into users (id, name, avatar, app_id) values ($1, $2, $3, $4)
       on conflict (app_id) do update set name = excluded.name, avatar = excluded.avatar returning ${USER}`, [randomUUID(), name, avatar, appId]))!;
  }
  async leaderboard(limit: number) {
    return (await this.pool.query<User>(`select ${USER} from users where games > 0 order by mmr desc, id limit $1`, [limit])).rows;
  }
  async saveRoom(game: string, code: string, data: unknown) {
    await this.pool.query(
      "insert into rooms (code, data, game) values ($1, $2, $3) on conflict (code) do update set data = excluded.data, updated_at = now()",
      [code, JSON.stringify(data), game]);
  }
  async deleteRoom(code: string) { await this.pool.query("delete from rooms where code = $1", [code]); }
  async loadRooms(game: string) {
    return (await this.pool.query<{ data: unknown }>("select data from rooms where game = $1 and updated_at > now() - interval '1 day'", [game])).rows.map((r) => r.data);
  }
  async finishMatch(id: string, ranked: boolean, record: MatchRecord, results: Result[]) {
    const c = await this.pool.connect();
    try {
      await c.query("begin");
      // Ghi lại lần hai (sau khi server khởi động lại đúng lúc) thì bỏ qua, không cộng điểm hai lần.
      const ins = await c.query("insert into matches (id, ranked, record) values ($1, $2, $3) on conflict do nothing", [id, ranked, JSON.stringify({ engine: ENGINE_VERSION, ...record })]);
      if (ins.rowCount) {
        // Khóa theo thứ tự id để hai ván kết thúc cùng lúc không khóa chéo nhau.
        for (const r of [...results].sort((a, b) => a.userId.localeCompare(b.userId))) {
          await c.query("insert into match_players (match_id, user_id, place, mmr_delta) values ($1, $2, $3, $4)", [id, r.userId, r.place, r.delta]);
          if (ranked) await c.query("update users set mmr = mmr + $2, games = games + 1, wins = wins + $3 where id = $1", [r.userId, r.delta, r.place === 1 ? 1 : 0]);
        }
      }
      await c.query("commit");
    } catch (e) { await c.query("rollback").catch(() => {}); throw e; } finally { c.release(); }
  }
  async getMatch(id: string) {
    return (await this.one<{ record: MatchRecord }>("select record from matches where id = $1", [id]))?.record ?? null;
  }
  async history(userId: string, limit: number) {
    return (await this.pool.query<MatchSummary>(
      `select m.id, m.ranked, mp.place, mp.mmr_delta as delta, m.finished_at as "finishedAt",
              array(select p->>'name' from jsonb_array_elements(m.record->'players') p) as players
         from match_players mp join matches m on m.id = mp.match_id
        where mp.user_id = $1 order by m.finished_at desc limit $2`, [userId, limit])).rows;
  }
  async close() { await this.pool.end(); }
}
