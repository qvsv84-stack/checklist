import { randomInt, randomUUID } from "node:crypto";
import {
  PRESETS, RuleError, actor, apply, createGame, decide, publicView, randomSeed, timeoutAction,
  type Action, type BotLevel, type GameEvent, type GameState, type Rng, type Rules,
} from "@ctp/engine";
import type { ChatLine, ClientMsg, Mode, RoomView, Seat, ServerMsg } from "./protocol.ts";
import type { Store, User } from "./store.ts";

export type Conn = { send(m: ServerMsg): void; close(code: number, why: string): void };
type Log = { info(o: object, m: string): void; error(o: object, m: string): void };
type Game = { id: string; seed: Rng; state: GameState; v: number; log: [number, Action][]; saved: boolean };
type RoomData = Omit<RoomView, "chat"> & { game: Game | null };
type Room = RoomData & {
  chat: ChatLine[]; chatSeq: number; missed: Record<string, number>;
  timer?: NodeJS.Timeout; saveTimer?: NodeJS.Timeout; deadline: number; key: string;
};

export class UserError extends Error {
  code: string;
  constructor(code: string) { super(code); this.code = code; }
}
const fail = (code: string): never => { throw new UserError(code); };

const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const LEVELS: readonly string[] = ["easy", "medium", "hard"];
const ACTIONS: readonly string[] = ["roll", "payJail", "usePass", "buy", "decline", "pass", "payDebt", "bankrupt", "accept", "reject", "end", "resign", "bid", "build", "sell", "mortgage", "redeem", "propose"];

export type Timing = { bot: number; waitGrace: number; doneTtl: number; tick: number; second: number };
const TIMING: Timing = { bot: 1100, waitGrace: 30_000, doneTtl: 300_000, tick: 1000, second: 1000 };

/** Chỉ nhận đúng các trường đã biết, trong khoảng cho phép. */
export function parseRules(r: unknown): Rules {
  const o = (r ?? {}) as Record<string, unknown>;
  const num = (k: string, lo: number, hi: number): number => {
    const v = o[k];
    return typeof v === "number" && Number.isInteger(v) && v >= lo && v <= hi ? v : fail("bad_rules");
  };
  const bool = (k: string): boolean => (typeof o[k] === "boolean" ? o[k] : fail("bad_rules"));
  return {
    startCash: num("startCash", 500, 3000), maxRounds: num("maxRounds", 5, 80), dealt: num("dealt", 0, 4),
    turnSeconds: num("turnSeconds", 15, 120), auction: bool("auction"), festivalPot: bool("festivalPot"),
  };
}

/** Elo từng cặp, chia cho số đối thủ. */
export function eloDeltas(places: { id: string; mmr: number }[]): Record<string, number> {
  const k = 32 / Math.max(1, places.length - 1);
  return Object.fromEntries(places.map((a, i) => {
    let d = 0;
    places.forEach((b, j) => { if (i !== j) d += k * ((i < j ? 1 : 0) - 1 / (1 + 10 ** ((b.mmr - a.mmr) / 400))); });
    return [a.id, Math.round(d)];
  }));
}

export class Lobby {
  readonly rooms = new Map<string, Room>();
  readonly conns = new Map<string, Conn>();
  readonly stats = { actions: 0, rejected: 0, matches: 0, timeouts: 0 };
  private users = new Map<string, User>();
  private where = new Map<string, string>();
  private queue = new Map<string, { user: User; mode: Mode; since: number }>();
  private graces = new Map<string, NodeJS.Timeout>();
  private ticker: NodeJS.Timeout;
  private store: Store;
  private log: Log;
  private time: Timing;

  constructor(store: Store, log: Log, time: Partial<Timing> = {}) {
    this.store = store; this.log = log; this.time = { ...TIMING, ...time };
    this.ticker = setInterval(() => this.match(), this.time.tick);
  }
  get queued(): number { return this.queue.size; }

  /** Dựng lại các phòng đang chơi sau khi server khởi động lại. */
  async restore(): Promise<number> {
    for (const raw of await this.store.loadRooms()) {
      const d = raw as RoomData;
      const room: Room = { ...d, chat: [], chatSeq: 0, missed: {}, deadline: 0, key: "" };
      for (const s of room.seats) if (!s.bot) s.online = false;
      if (room.status !== "playing") { await this.store.deleteRoom(room.code); continue; }
      this.rooms.set(room.code, room);
      for (const s of room.seats) if (!s.bot && !this.resigned(room, s.id)) this.where.set(s.id, room.code);
      this.schedule(room);
    }
    return this.rooms.size;
  }
  async shutdown(): Promise<void> {
    clearInterval(this.ticker);
    for (const g of this.graces.values()) clearTimeout(g);
    await Promise.all([...this.rooms.values()].map(async (r) => {
      clearTimeout(r.timer); clearTimeout(r.saveTimer);
      if (r.status === "playing") await this.store.saveRoom(r.code, this.data(r));
    }));
    for (const c of this.conns.values()) c.close(1012, "restart");
  }

  // ---------- kết nối ----------
  connect(user: User, conn: Conn): void {
    this.conns.get(user.id)?.close(4001, "replaced");
    this.conns.set(user.id, conn);
    this.users.set(user.id, user);
    clearTimeout(this.graces.get(user.id));
    this.graces.delete(user.id);
    conn.send({ t: "hello", id: user.id });
    const room = this.roomOf(user.id);
    if (!room) return conn.send({ t: "room", room: null });
    const seat = room.seats.find((s) => s.id === user.id)!;
    seat.online = true; seat.name = user.name;
    this.wake(room, seat);
    this.pushRoom(room);
    if (room.game) conn.send(this.stateMsg(room, []));
  }
  disconnect(userId: string, conn: Conn): void {
    if (this.conns.get(userId) !== conn) return;
    this.conns.delete(userId);
    this.queue.delete(userId);
    const room = this.roomOf(userId);
    if (!room) { this.users.delete(userId); return; }
    room.seats.find((s) => s.id === userId)!.online = false;
    this.pushRoom(room);
    // Đang chơi thì giữ chỗ đến hết ván; ở phòng chờ thì giữ chỗ một lúc.
    if (room.status !== "playing") this.graces.set(userId, setTimeout(() => {
      this.graces.delete(userId);
      if (!this.conns.has(userId) && this.roomOf(userId) === room && room.status !== "playing") this.leave(userId);
    }, this.time.waitGrace));
  }

  handle(userId: string, m: ClientMsg): void {
    const conn = this.conns.get(userId);
    if (!conn) return;
    try { this.dispatch(userId, conn, m); } catch (e) {
      if (!(e instanceof UserError || e instanceof RuleError)) throw e;
      this.stats.rejected++;
      conn.send({ t: "error", code: e.code });
      const room = this.roomOf(userId);
      if (m.t === "act" && room?.game) conn.send(this.stateMsg(room, []));
    }
  }
  private dispatch(uid: string, conn: Conn, m: ClientMsg): void {
    const user = this.users.get(uid)!;
    switch (m.t) {
      case "ping": return conn.send({ t: "pong" });
      case "create": {
        const rules = parseRules(m.rules);
        this.free(uid);
        const room = this.open(uid, rules, false);
        return this.seat(room, user);
      }
      case "join": {
        const room = this.rooms.get(String(m.code).toUpperCase()) ?? fail("no_room");
        if (this.where.get(uid) === room.code) return this.pushRoom(room);
        if (room.ranked) fail("no_room");
        if (room.status !== "waiting") fail("started");
        if (room.seats.length >= 4) fail("full");
        this.free(uid);
        return this.seat(room, user);
      }
      case "leave": return this.leave(uid);
      case "queue": {
        if (m.mode !== "classic" && m.mode !== "quick") fail("bad_message");
        this.free(uid);
        this.queue.set(uid, { user, mode: m.mode, since: Date.now() });
        return this.pushQueue(m.mode);
      }
      case "unqueue": {
        const mode = this.queue.get(uid)?.mode;
        this.queue.delete(uid);
        conn.send({ t: "queue", mode: null, size: 0 });
        return mode && this.pushQueue(mode);
      }
    }
    const room = this.roomOf(uid) ?? fail("no_room");
    const host = () => { if (room.host !== uid || room.ranked) fail("not_host"); if (room.status !== "waiting") fail("started"); };
    switch (m.t) {
      case "rules": host(); room.rules = parseRules(m.rules); return this.pushRoom(room);
      case "addBot":
        host();
        if (!LEVELS.includes(m.level)) fail("bad_message");
        if (room.seats.length >= 4) fail("full");
        room.seats.push(botSeat(room, m.level));
        return this.pushRoom(room);
      case "kick": {
        host();
        const s = room.seats.find((x) => x.id === m.id && x.id !== uid) ?? fail("bad_message");
        if (!s.bot) { this.where.delete(s.id); this.conns.get(s.id)?.send({ t: "room", room: null, why: "kicked" }); }
        room.seats = room.seats.filter((x) => x !== s);
        return this.pushRoom(room);
      }
      case "start": host(); if (room.seats.length < 2) fail("need_players"); return this.begin(room);
      case "rematch":
        if (room.status !== "done" || room.ranked) fail("not_now");
        clearTimeout(room.timer);
        Object.assign(room, { status: "waiting", game: null, missed: {} });
        for (const s of room.seats) s.auto = false;
        for (const s of room.seats.filter((x) => !x.bot && !x.online)) this.drop(room, s.id);
        return this.pushRoom(room);
      case "chat": {
        const text = String(m.text).replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/gu, " ").trim().slice(0, 200);
        if (!text) return;
        const line = { id: ++room.chatSeq, from: uid, name: user.name, text };
        room.chat = [...room.chat.slice(-49), line];
        return this.cast(room, { t: "chat", line });
      }
      case "act": {
        const g = room.game;
        if (!g || room.status !== "playing") return fail("not_now");
        if (!m.a || !ACTIONS.includes(m.a.t)) fail("bad_action");
        // Nước đi dựa trên trạng thái cũ (lag, bấm hai lần) bị bỏ, client nhận lại trạng thái mới.
        if (m.v !== g.v) fail("stale");
        const p = room.seats.findIndex((s) => s.id === uid);
        this.wake(room, room.seats[p]!);
        return this.play(room, p, m.a);
      }
      default: return fail("bad_message");
    }
  }

  // ---------- phòng ----------
  private roomOf(uid: string): Room | undefined { const c = this.where.get(uid); return c ? this.rooms.get(c) : undefined; }
  private free(uid: string): void {
    if (this.roomOf(uid)?.status === "playing") fail("in_game");
    this.leave(uid);
    this.queue.delete(uid);
  }
  private open(host: string, rules: Rules, ranked: boolean): Room {
    let code: string;
    do code = Array.from({ length: 6 }, () => ALPHABET[randomInt(ALPHABET.length)]).join(""); while (this.rooms.has(code));
    const room: Room = {
      code, host, status: "waiting", ranked, rules, seats: [], chat: [], chatSeq: 0, game: null, missed: {}, deadline: 0, key: "",
    };
    this.rooms.set(code, room);
    return room;
  }
  private seat(room: Room, u: User): void {
    room.seats.push({ id: u.id, name: u.name, bot: null, online: this.conns.has(u.id), auto: false, mmr: u.mmr });
    this.where.set(u.id, room.code);
    this.pushRoom(room);
  }
  private leave(uid: string): void {
    const room = this.roomOf(uid);
    if (!room) return;
    if (room.status === "playing") {
      const p = room.seats.findIndex((s) => s.id === uid);
      room.seats[p]!.online = false;
      this.where.delete(uid);
      if (!room.game!.state.players[p]!.bankrupt) this.play(room, p, { t: "resign" }); else this.pushRoom(room);
    } else this.drop(room, uid);
    this.conns.get(uid)?.send({ t: "room", room: null, why: "left" });
  }
  private drop(room: Room, uid: string): void {
    if (this.where.get(uid) === room.code) this.where.delete(uid);
    room.seats = room.seats.filter((s) => s.id !== uid);
    const heir = room.seats.find((s) => !s.bot);
    if (!heir) return this.destroy(room);
    if (room.host === uid) room.host = heir.id;
    this.pushRoom(room);
  }
  private destroy(room: Room): void {
    clearTimeout(room.timer); clearTimeout(room.saveTimer);
    for (const s of room.seats) if (this.where.get(s.id) === room.code) {
      this.where.delete(s.id);
      this.conns.get(s.id)?.send({ t: "room", room: null });
    }
    this.rooms.delete(room.code);
    this.store.deleteRoom(room.code).catch((err: unknown) => this.log.error({ err, code: room.code }, "delete room failed"));
  }
  private resigned(room: Room, uid: string): boolean {
    const p = room.seats.findIndex((s) => s.id === uid);
    return !!room.game?.log.some(([who, a]) => who === p && a.t === "resign");
  }

  // ---------- ván đấu ----------
  private begin(room: Room): void {
    for (let i = room.seats.length - 1; i > 0; i--) {
      const j = randomInt(i + 1);
      [room.seats[i], room.seats[j]] = [room.seats[j]!, room.seats[i]!];
    }
    const seed = randomSeed();
    room.game = { id: randomUUID(), seed, state: createGame(room.seats, room.rules, seed), v: 0, log: [], saved: false };
    room.status = "playing"; room.key = "";
    this.log.info({ code: room.code, ranked: room.ranked, players: room.seats.length }, "match started");
    this.pushRoom(room);
    this.push(room, []);
    this.save(room);
  }
  private play(room: Room, p: number, a: Action): void {
    const g = room.game!;
    const { state, events } = apply(g.state, p, a);
    g.state = state; g.v++; g.log.push([p, cleanAction(a)]);
    this.stats.actions++;
    this.push(room, events);
    if (state.phase === "over") this.finish(room); else this.save(room);
  }
  private push(room: Room, events: GameEvent[]): void {
    this.schedule(room, events);
    this.cast(room, this.stateMsg(room, events));
  }
  /** Bấm giờ cho người đang phải quyết định. Mua bán, xây cất trong lượt không làm đồng hồ chạy lại. */
  private schedule(room: Room, events: GameEvent[] = []): void {
    const s = room.game!.state, p = actor(s);
    if (p === null) { clearTimeout(room.timer); return; }
    const seat = room.seats[p]!, robot = !!seat.bot || seat.auto;
    const key = [s.round, s.turn, s.phase, p, s.doubles, s.auction?.bid, s.auction?.active.length, s.tradesThisTurn, !!s.trade, robot].join();
    if (!robot && key === room.key) return;
    room.key = key;
    clearTimeout(room.timer);
    // Chờ hoạt cảnh ở máy người chơi chạy xong rồi bot mới đi tiếp.
    const anim = events.reduce((n, e) => n + (e.t === "dice" ? 1 : e.t === "move" ? 0.9 : e.t === "card" ? 1.6 : 0), 0) * this.time.bot;
    const secs = s.trade || s.auction ? Math.min(20, s.rules.turnSeconds) : s.rules.turnSeconds;
    const wait = (robot ? this.time.bot : secs * this.time.second) + anim;
    room.deadline = Date.now() + wait;
    room.timer = setTimeout(() => {
      try {
        if (!robot) {
          this.stats.timeouts++;
          room.missed[seat.id] = (room.missed[seat.id] ?? 0) + 1;
          if (room.missed[seat.id]! >= 2) { seat.auto = true; this.pushRoom(room); }
        }
        const now = room.game!.state;
        this.play(room, p, robot ? decide(publicView(now), seat.bot ?? "medium") : timeoutAction(now));
      } catch (err) { this.log.error({ err, code: room.code }, "auto move failed"); }
    }, wait);
  }
  /** Người chơi quay lại: trả quyền điều khiển từ bot. */
  private wake(room: Room, seat: Seat): void {
    room.missed[seat.id] = 0;
    if (!seat.auto) return;
    seat.auto = false;
    this.pushRoom(room);
    if (room.status === "playing") this.push(room, []);
  }
  private finish(room: Room): void {
    const g = room.game!, ranking = g.state.ranking!;
    clearTimeout(room.timer); clearTimeout(room.saveTimer);
    room.status = "done";
    this.stats.matches++;
    const humans = ranking.flatMap((p, i) => (room.seats[p]!.bot ? [] : [{ ...room.seats[p]!, place: i + 1 }]));
    const deltas = room.ranked ? eloDeltas(humans) : {};
    const results = humans.map((h) => ({ userId: h.id, place: h.place, delta: deltas[h.id] ?? 0 }));
    const record = {
      engine: 1 as const, seed: g.seed, rules: room.rules, log: g.log, ranking,
      players: room.seats.map(({ id, name, bot }) => ({ id, name, bot })),
    };
    void (async () => {
      for (let tries = 0; ; tries++) try {
        await this.store.finishMatch(g.id, room.ranked, record, results);
        await this.store.deleteRoom(room.code);
        break;
      } catch (err) {
        this.log.error({ err, code: room.code, tries }, "save match failed");
        if (tries === 4) return;
        await new Promise((r) => setTimeout(r, 1000 * 2 ** tries));
      }
      for (const h of humans) { const u = this.users.get(h.id); if (u) u.mmr += deltas[h.id] ?? 0; }
      this.cast(room, { t: "result", matchId: g.id, deltas });
    })();
    this.log.info({ code: room.code, moves: g.log.length }, "match finished");
    this.pushRoom(room);
    room.timer = setTimeout(() => this.destroy(room), this.time.doneTtl);
    for (const s of room.seats) if (!s.bot && !s.online && this.where.get(s.id) === room.code) this.where.delete(s.id);
  }
  private data(r: Room): RoomData {
    return { code: r.code, host: r.host, status: r.status, ranked: r.ranked, rules: r.rules, seats: r.seats, game: r.game };
  }
  private save(room: Room): void {
    room.saveTimer ??= setTimeout(() => {
      room.saveTimer = undefined;
      if (room.status !== "playing") return;
      this.store.saveRoom(room.code, this.data(room)).catch((err: unknown) => this.log.error({ err, code: room.code }, "save room failed"));
    }, 300);
  }

  // ---------- ghép trận ----------
  private match(now = Date.now()): void {
    for (const mode of ["quick", "classic"] as const) {
      const pool = [...this.queue.entries()].filter(([, q]) => q.mode === mode).sort((a, b) => a[1].user.mmr - b[1].user.mmr);
      while (pool.length >= 2) {
        const oldest = pool.reduce((a, b) => (b[1].since < a[1].since ? b : a));
        const waited = (now - oldest[1].since) / this.time.second;
        // Khoảng điểm nới dần theo thời gian chờ; chờ lâu thì chấp nhận bàn ít người hơn.
        const near = pool.filter(([, q]) => Math.abs(q.user.mmr - oldest[1].user.mmr) <= 100 + 25 * waited)
          .sort((a, b) => Math.abs(a[1].user.mmr - oldest[1].user.mmr) - Math.abs(b[1].user.mmr - oldest[1].user.mmr)).slice(0, 4);
        if (near.length < (waited > 20 ? 2 : waited > 10 ? 3 : 4)) break;
        const room = this.open(near[0]![0], { ...PRESETS[mode] }, true);
        for (const e of near) {
          this.queue.delete(e[0]);
          pool.splice(pool.indexOf(e), 1);
          this.conns.get(e[0])?.send({ t: "queue", mode: null, size: 0 });
          this.seat(room, e[1].user);
        }
        this.begin(room);
      }
      if (pool.length) this.pushQueue(mode);
    }
  }
  private pushQueue(mode: Mode): void {
    const ids = [...this.queue].flatMap(([id, q]) => (q.mode === mode ? [id] : []));
    for (const id of ids) this.conns.get(id)?.send({ t: "queue", mode, size: ids.length });
  }

  // ---------- gửi ----------
  private stateMsg(room: Room, events: GameEvent[]): ServerMsg {
    return { t: "state", v: room.game!.v, state: publicView(room.game!.state), events, left: Math.max(0, room.deadline - Date.now()) };
  }
  private cast(room: Room, m: ServerMsg): void {
    for (const s of room.seats) if (this.where.get(s.id) === room.code) this.conns.get(s.id)?.send(m);
  }
  private pushRoom(r: Room): void {
    this.cast(r, { t: "room", room: { code: r.code, host: r.host, status: r.status, ranked: r.ranked, rules: r.rules, seats: r.seats, chat: r.chat } });
  }
}

const BOT_NAMES = ["Mướp", "Tam Thể", "Mun", "Bạc Hà"];
function botSeat(room: Room, level: BotLevel): Seat {
  const name = BOT_NAMES.find((n) => room.seats.every((s) => s.name !== n))!;
  return { id: `bot-${randomUUID()}`, name, bot: level, online: true, auto: false, mmr: 1000 };
}
/** Bỏ mọi trường lạ client gửi kèm trước khi lưu vào nhật ký ván. */
function cleanAction(a: Action): Action {
  switch (a.t) {
    case "bid": return { t: a.t, amount: a.amount };
    case "build": case "sell": case "mortgage": case "redeem": return { t: a.t, tile: a.tile };
    case "propose": return { t: a.t, to: a.to, give: a.give, get: a.get, giveCash: a.giveCash, getCash: a.getCash };
    default: return { t: a.t };
  }
}
