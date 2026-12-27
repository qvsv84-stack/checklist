import { randomInt, randomUUID } from "node:crypto";
import { BOT_LEVELS, BOT_NAMES, RuleError, type BotLevel } from "@ctp/common";
import { CLOSE_REPLACED, LIMITS, addChat, type ChatLine, type ClientMsg, type LobbyErrorCode, type RoomView, type SeatOf, type ServerMsg, type User } from "@ctp/protocol";
import type { GameKind, Match, Member, RecordOf } from "./kind.ts";
import { Queue } from "./matchmaking.ts";
import type { RoomStore } from "./store.ts";
import { cleanChat } from "./text.ts";

export type Conn = { send(m: ServerMsg<unknown, unknown, unknown, unknown, string>): void; close(code: number, why: string): void };
type Log = { info(o: object, m: string): void; error(o: object, m: string): void };
type RoomInfo<R, B> = Omit<RoomView<R, B>, "chat">;
/** Phần được lưu để dựng lại phòng sau khi server khởi động lại. */
type SavedRoom<R, B, G> = RoomInfo<R, B> & { game: G };
type Table<R, B, A, S, L extends RecordOf<A>> = RoomInfo<R, B> & {
  game: Match<S, A, L> | null; previous: Match<S, A, L> | null; chat: ChatLine[]; chatSeq: number; missed: Record<string, number>;
  timer?: NodeJS.Timeout; saveTimer?: NodeJS.Timeout; deadline: number; key: string;
};

class UserError extends Error {
  code: LobbyErrorCode | "not_now";
  constructor(code: LobbyErrorCode | "not_now") { super(code); this.code = code; }
}
const fail = (code: LobbyErrorCode | "not_now"): never => { throw new UserError(code); };

const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
/** Các khoảng thời gian (ms). `show` là hệ số nhân thời gian diễn hoạt cảnh. */
export type Timing = { show: number; bot: number; waitGrace: number; doneTtl: number; tick: number; second: number };
const TIMING: Timing = { show: 1, bot: 1100, waitGrace: 30_000, doneTtl: 300_000, tick: 1000, second: 1000 };

/** Phần của sảnh mà cổng WebSocket và máy chủ cần, không phụ thuộc game. */
export type AnyLobby = Pick<Lobby<any, any, any, any, any, any, any>, "admit" | "disconnect" | "handle" | "shutdown" | "restore" | "conns" | "rooms" | "stats" | "queued" | "kind">;

export class Lobby<R, B extends object, A, S, V, E, L extends RecordOf<A>> {
  readonly rooms = new Map<string, Table<R, B, A, S, L>>();
  readonly conns = new Map<string, Conn>();
  readonly stats = { actions: 0, rejected: 0, matches: 0, timeouts: 0 };
  readonly kind: GameKind<R, B, A, S, V, E, L>;
  private members = new Map<string, Member<B>>();
  private where = new Map<string, string>();
  private queue: Queue;
  private graces = new Map<string, NodeJS.Timeout>();
  private ticker: NodeJS.Timeout;
  private store: RoomStore;
  private log: Log;
  private time: Timing;

  constructor(kind: GameKind<R, B, A, S, V, E, L>, store: RoomStore, log: Log, time: Partial<Timing> = {}) {
    this.kind = kind; this.store = store; this.log = log; this.time = { ...TIMING, ...time };
    this.queue = new Queue(Object.keys(kind.queues), kind.maxPlayers, this.time.second);
    this.ticker = setInterval(() => this.match(), this.time.tick);
  }
  get queued(): number { return this.queue.size; }

  /** Dựng lại các phòng đang chơi sau khi server khởi động lại. */
  async restore(): Promise<number> {
    for (const raw of await this.store.loadRooms(this.kind.name)) {
      const { game, ...info } = raw as SavedRoom<R, B, Match<S, A, L>>;
      const room = newRoom<R, B, A, S, L>(info, game);
      try {
        const humans = room.seats.filter((s) => !s.bot), staying = humans.filter((s) => !this.resigned(room, s.id));
        for (const s of humans) s.online = false;
        this.schedule(room);
        for (const s of staying) this.where.set(s.id, room.code);
        this.rooms.set(room.code, room);
      } catch (err) { this.log.error({ err, code: room.code }, "restore room failed"); } // một phòng hỏng không được chặn cả server
    }
    return this.rooms.size;
  }
  async shutdown(): Promise<void> {
    clearInterval(this.ticker);
    for (const g of this.graces.values()) clearTimeout(g);
    await Promise.all([...this.rooms.values()].map(async (r) => {
      clearTimeout(r.timer); clearTimeout(r.saveTimer);
      if (r.status === "playing") await this.store.saveRoom(this.kind.name, r.code, saved(r));
    }));
    for (const c of this.conns.values()) c.close(1012, "restart");
  }

  // ---------- kết nối ----------
  async admit({ id, name, avatar, ...rest }: User): Promise<(conn: Conn) => void> {
    const member: Member<B> = { id, name, avatar, ...(await this.kind.badge({ id, name, avatar, ...rest })) };
    return (conn) => this.connect(member, conn);
  }
  private connect(user: Member<B>, conn: Conn): void {
    this.conns.get(user.id)?.close(CLOSE_REPLACED, "replaced");
    this.conns.set(user.id, conn);
    this.members.set(user.id, user);
    clearTimeout(this.graces.get(user.id));
    this.graces.delete(user.id);
    conn.send({ t: "hello", id: user.id });
    const room = this.roomOf(user.id);
    if (!room) return conn.send({ t: "room", room: null });
    const seat = room.seats.find((s) => s.id === user.id)!;
    Object.assign(seat, user, { online: true });
    this.wake(room, seat);
    this.pushRoom(room);
    if (room.game) conn.send(this.stateMsg(room, [], user.id));
  }
  disconnect(userId: string, conn: Conn): void {
    if (this.conns.get(userId) !== conn) return;
    this.conns.delete(userId);
    this.queue.remove(userId);
    const room = this.roomOf(userId);
    if (!room) { this.members.delete(userId); return; }
    room.seats.find((s) => s.id === userId)!.online = false;
    this.pushRoom(room);
    // Đang chơi thì giữ chỗ đến hết ván; ở phòng chờ thì giữ chỗ một lúc.
    if (room.status !== "playing") this.graces.set(userId, setTimeout(() => {
      this.graces.delete(userId);
      if (!this.conns.has(userId) && this.roomOf(userId) === room && room.status !== "playing") this.leave(userId);
    }, this.time.waitGrace));
  }

  /** Phần riêng của người chơi vừa đổi (mua đồ, nhận quà): cập nhật ghế để cả bàn thấy. */
  refresh(userId: string, badge: B): void {
    const m = this.members.get(userId);
    if (m) Object.assign(m, badge);
    const room = this.roomOf(userId);
    if (!room) return;
    Object.assign(room.seats.find((s) => s.id === userId)!, badge);
    this.pushRoom(room);
  }

  handle(userId: string, m: ClientMsg<unknown, unknown>): void {
    const conn = this.conns.get(userId);
    if (!conn) return;
    try { this.dispatch(userId, conn, m); } catch (e) {
      if (!(e instanceof UserError || e instanceof RuleError)) throw e;
      this.stats.rejected++;
      conn.send({ t: "error", code: e.code });
      const room = this.roomOf(userId);
      if (m.t === "act" && room?.game) conn.send(this.stateMsg(room, [], userId));
    }
  }
  private dispatch(uid: string, conn: Conn, m: ClientMsg<unknown, unknown>): void {
    const user = this.members.get(uid)!, { kind } = this;
    switch (m.t) {
      case "ping": return conn.send({ t: "pong" });
      case "create": {
        const rules = kind.parseRules(m.rules) ?? fail("bad_rules");
        this.afford(user, rules);
        this.free(uid);
        const room = this.open(uid, rules, false);
        return this.seat(room, user);
      }
      case "join": {
        const room = this.rooms.get(String(m.code).toUpperCase()) ?? fail("no_room");
        if (this.where.get(uid) === room.code) return this.pushRoom(room);
        if (room.ranked) fail("no_room");
        if (room.status !== "waiting" && !kind.openTable) fail("started");
        if (room.seats.length >= kind.maxPlayers) fail("full");
        this.afford(user, room.rules);
        this.free(uid);
        this.seat(room, user);
        if (room.game) conn.send(this.stateMsg(room, [], uid));
        return;
      }
      case "rooms": {
        if (!kind.openTable) fail("bad_message");
        const rooms = [...this.rooms.values()].filter((x) => x.seats.length < kind.maxPlayers && x.seats.some((s) => !s.bot && s.online)).slice(0, 30);
        return conn.send({ t: "rooms", rooms: rooms.map((x) => ({ code: x.code, status: x.status, rules: x.rules, seats: x.seats.map(({ name, avatar, bot }) => ({ name, avatar, bot })) })) });
      }
      case "leave": return this.leave(uid);
      case "queue": {
        if (!Object.hasOwn(kind.queues, String(m.mode))) fail("bad_message");
        this.free(uid);
        this.queue.add(uid, kind.rating(user), m.mode);
        return this.pushQueue(m.mode);
      }
      case "unqueue": {
        const mode = this.queue.remove(uid);
        conn.send({ t: "queue", mode: null, size: 0 });
        if (mode) this.pushQueue(mode);
        return;
      }
    }
    const room = this.roomOf(uid) ?? fail("no_room");
    const host = () => { if (room.host !== uid || room.ranked) fail("not_host"); if (room.status !== "waiting") fail("started"); };
    switch (m.t) {
      case "rules": {
        host();
        const rules = kind.parseRules(m.rules) ?? fail("bad_rules");
        this.afford(user, rules);
        room.rules = rules;
        return this.pushRoom(room);
      }
      case "addBot":
        host();
        if (!BOT_LEVELS.includes(m.level)) fail("bad_message");
        if (room.seats.length >= kind.maxPlayers) fail("full");
        room.seats.push(this.botSeat(room, m.level));
        return this.pushRoom(room);
      case "kick": {
        host();
        const s = room.seats.find((x) => x.id === m.id && x.id !== uid) ?? fail("bad_message");
        if (!s.bot) { this.where.delete(s.id); this.conns.get(s.id)?.send({ t: "room", room: null, why: "kicked" }); }
        room.seats = room.seats.filter((x) => x !== s);
        return this.pushRoom(room);
      }
      case "start":
        host();
        if (room.seats.length < kind.minPlayers) fail("need_players");
        if (room.seats.some((s) => !s.bot && kind.cantSit(s, room.rules))) fail("someone_cant_afford");
        return this.begin(room);
      case "rematch":
        if (room.status !== "done" || room.ranked) fail("not_now");
        this.clear(room);
        if (this.rooms.has(room.code)) this.pushRoom(room);
        return;
      case "chat": {
        const text = cleanChat(m.text);
        if (!text) return;
        const line = { id: ++room.chatSeq, from: uid, name: user.name, text };
        room.chat = addChat(room.chat, line);
        return this.cast(room, { t: "chat", line });
      }
      case "act": {
        const g = room.game;
        if (!g || room.status !== "playing") return fail("not_now");
        const p = playerOf(room, uid);
        if (p < 0) fail("not_now");
        const a = kind.parseAction(m.a) ?? fail("bad_action");
        // Nước đi dựa trên trạng thái cũ (lag, bấm hai lần) bị bỏ, client nhận lại trạng thái mới.
        if (m.v !== g.record.log.length) fail("stale");
        this.wake(room, room.seats[p]!);
        return this.play(room, p, a);
      }
      default: return fail("bad_message");
    }
  }

  // ---------- phòng ----------
  private roomOf(uid: string) { const c = this.where.get(uid); return c ? this.rooms.get(c) : undefined; }
  private free(uid: string): void {
    const room = this.roomOf(uid);
    if (room?.status === "playing" && playerOf(room, uid) >= 0) fail("in_game");
    this.leave(uid);
    this.queue.remove(uid);
  }
  private afford(m: B, rules: R): void {
    const why = this.kind.cantSit(m, rules);
    if (why) fail(why);
  }
  private open(host: string, rules: R, ranked: boolean) {
    let code: string;
    do code = Array.from({ length: LIMITS.roomCode }, () => ALPHABET[randomInt(ALPHABET.length)]).join(""); while (this.rooms.has(code));
    const room = newRoom<R, B, A, S, L>({ code, host, status: "waiting", ranked, rules, seats: [] });
    this.rooms.set(code, room);
    return room;
  }
  private seat(room: Table<R, B, A, S, L>, u: Member<B>): void {
    room.seats.push({ ...u, bot: null, online: this.conns.has(u.id), auto: false });
    this.where.set(u.id, room.code);
    this.pushRoom(room);
  }
  private leave(uid: string): void {
    const room = this.roomOf(uid);
    if (!room) return;
    const p = playerOf(room, uid);
    if (room.status === "playing" && p >= 0) {
      room.seats[p]!.online = false;
      this.where.delete(uid);
      if (this.kind.playing(room.game!.state, p)) this.play(room, p, this.kind.resign); else this.pushRoom(room);
    } else this.drop(room, uid);
    this.conns.get(uid)?.send({ t: "room", room: null, why: "left" });
  }
  private drop(room: Table<R, B, A, S, L>, uid: string, why?: "idle" | "cant_afford"): void {
    if (this.where.get(uid) === room.code) this.where.delete(uid);
    if (why) this.conns.get(uid)?.send({ t: "room", room: null, why });
    room.seats = room.seats.filter((s) => s.id !== uid);
    const heir = room.seats.find((s) => !s.bot);
    if (!heir) return this.destroy(room);
    if (room.host === uid) room.host = heir.id;
    this.pushRoom(room);
  }
  private destroy(room: Table<R, B, A, S, L>): void {
    clearTimeout(room.timer); clearTimeout(room.saveTimer);
    for (const s of room.seats) if (this.where.get(s.id) === room.code) {
      this.where.delete(s.id);
      this.conns.get(s.id)?.send({ t: "room", room: null });
    }
    this.rooms.delete(room.code);
    this.store.deleteRoom(room.code).catch((err: unknown) => this.log.error({ err, code: room.code }, "delete room failed"));
  }
  private resigned(room: Table<R, B, A, S, L>, uid: string): boolean {
    const p = playerOf(room, uid);
    return !!room.game?.record.log.some(([who, a]) => who === p && this.kind.resigned(a));
  }

  // ---------- ván đấu ----------
  /** Đưa phòng về trạng thái chờ và mời ra những người không chơi tiếp được. */
  private clear(room: Table<R, B, A, S, L>, keepIdle = true): void {
    clearTimeout(room.timer);
    const humans = room.seats.filter((s) => !s.bot);
    const out = humans.flatMap((s) => {
      const why = !s.online ? undefined : s.auto && !keepIdle ? "idle" as const : this.kind.cantSit(s, room.rules) ? "cant_afford" as const : null;
      return why === null ? [] : [{ id: s.id, why }];
    });
    Object.assign(room, { status: "waiting", game: null, missed: {} });
    for (const s of room.seats) s.auto = false;
    for (const x of out) this.drop(room, x.id, x.why);
  }
  private begin(room: Table<R, B, A, S, L>): void {
    clearTimeout(room.timer);
    const { record, state, events } = this.kind.deal(room.seats.map(({ id, name, bot }) => ({ id, name, bot })), room.rules, room.previous);
    room.seats = record.players.map((p) => room.seats.find((s) => s.id === p.id)!);
    room.game = { id: randomUUID(), record, state };
    room.previous = room.game;
    room.status = "playing"; room.key = "";
    this.log.info({ code: room.code, ranked: room.ranked, players: room.seats.length }, "match started");
    this.pushRoom(room);
    this.push(room, events);
    if (this.kind.ranking(state)) this.finish(room, events); else this.save(room);
  }
  private play(room: Table<R, B, A, S, L>, p: number, a: A): void {
    const g = room.game!;
    const { state, events } = this.kind.apply(g.state, p, a);
    g.state = state; g.record.log.push([p, a]);
    this.stats.actions++;
    this.push(room, events);
    if (this.kind.ranking(state)) this.finish(room, events); else this.save(room);
  }
  private push(room: Table<R, B, A, S, L>, events: E[]): void {
    this.schedule(room, events);
    for (const s of room.seats) if (this.where.get(s.id) === room.code) this.conns.get(s.id)?.send(this.stateMsg(room, events, s.id));
  }
  /** Bấm giờ cho người đang phải quyết định. */
  private schedule(room: Table<R, B, A, S, L>, events: E[] = []): void {
    const { kind } = this, s = room.game!.state, p = kind.actor(s);
    if (p === null) { clearTimeout(room.timer); return; }
    const seat = room.seats[p]!, robot = !!seat.bot || seat.auto;
    const key = `${kind.clockKey(s)},${robot}`;
    if (!robot && key === room.key) return;
    room.key = key;
    clearTimeout(room.timer);
    // Chờ hoạt cảnh ở máy người chơi chạy xong rồi bot mới đi tiếp.
    const anim = events.reduce((ms, e) => ms + kind.showMs(e), 0) * this.time.show;
    const wait = (robot ? this.time.bot : kind.seconds(s) * this.time.second) + anim;
    room.deadline = Date.now() + wait;
    room.timer = setTimeout(() => {
      try {
        if (!robot) {
          this.stats.timeouts++;
          room.missed[seat.id] = (room.missed[seat.id] ?? 0) + 1;
          if (room.missed[seat.id]! >= 2) { seat.auto = true; this.pushRoom(room); }
        }
        const now = room.game!.state;
        this.play(room, p, robot ? kind.decide(now, p, seat.bot ?? "medium") : kind.timeout(now));
      } catch (err) { this.log.error({ err, code: room.code }, "auto move failed"); }
    }, wait);
  }
  /** Người chơi quay lại: trả quyền điều khiển từ bot. */
  private wake(room: Table<R, B, A, S, L>, seat: SeatOf<B>): void {
    room.missed[seat.id] = 0;
    if (!seat.auto) return;
    seat.auto = false;
    this.pushRoom(room);
    if (room.status === "playing") this.push(room, []);
  }
  private finish(room: Table<R, B, A, S, L>, events: E[]): void {
    const g = room.game!, ranking = this.kind.ranking(g.state)!;
    clearTimeout(room.timer); clearTimeout(room.saveTimer);
    room.status = "done";
    this.stats.matches++;
    const humans = ranking.flatMap((p, i) => (room.seats[p]!.bot ? [] : [{ id: room.seats[p]!.id, place: i + 1, badge: room.seats[p]! as B }]));
    const { openTable } = this.kind;
    const rest = openTable ? (openTable.restMs / 1000) * this.time.second + events.reduce((ms, e) => ms + this.kind.showMs(e), 0) * this.time.show : 0;
    room.deadline = Date.now() + rest;
    void (async () => {
      let done;
      for (let tries = 0; !done; tries++) try {
        done = await this.kind.finish({ match: g, ranked: room.ranked, humans });
        await this.store.deleteRoom(room.code);
      } catch (err) {
        this.log.error({ err, code: room.code, tries }, "save match failed");
        if (tries === 4) return;
        await new Promise((r) => setTimeout(r, 1000 * 2 ** tries));
      }
      for (const [id, badge] of Object.entries(done.badges)) this.refresh(id, badge);
      this.cast(room, { t: "result", matchId: g.id, deltas: done.deltas, next: openTable ? Math.max(0, room.deadline - Date.now()) : null });
    })();
    this.log.info({ code: room.code, moves: g.record.log.length }, "match finished");
    this.pushRoom(room);
    room.timer = setTimeout(() => (openTable ? this.next(room) : this.destroy(room)), openTable ? rest : this.time.doneTtl);
    // Bàn chơi liên tục giữ chỗ cho người rớt mạng đến ván sau; phòng chơi từng ván thì trả họ về sảnh.
    if (!openTable) for (const s of room.seats) if (!s.bot && !s.online && this.where.get(s.id) === room.code) this.where.delete(s.id);
  }
  /** Tự mở ván kế; không đủ người thì phòng quay về trạng thái chờ. */
  private next(room: Table<R, B, A, S, L>): void {
    try {
      this.clear(room, false);
      if (!this.rooms.has(room.code)) return;
      if (room.seats.length >= this.kind.minPlayers) this.begin(room); else this.pushRoom(room);
    } catch (err) { this.log.error({ err, code: room.code }, "next match failed"); }
  }
  private save(room: Table<R, B, A, S, L>): void {
    room.saveTimer ??= setTimeout(() => {
      room.saveTimer = undefined;
      if (room.status !== "playing") return;
      this.store.saveRoom(this.kind.name, room.code, saved(room)).catch((err: unknown) => this.log.error({ err, code: room.code }, "save room failed"));
    }, 300);
  }

  // ---------- ghép trận ----------
  private match(): void {
    for (const { mode, ids } of this.queue.take()) {
      const room = this.open(ids[0]!, { ...this.kind.queues[mode]! }, true);
      for (const id of ids) {
        this.conns.get(id)?.send({ t: "queue", mode: null, size: 0 });
        this.seat(room, this.members.get(id)!);
      }
      this.begin(room);
    }
    for (const mode of Object.keys(this.kind.queues)) this.pushQueue(mode);
  }
  private pushQueue(mode: string): void {
    const ids = this.queue.ids(mode);
    for (const id of ids) this.conns.get(id)?.send({ t: "queue", mode, size: ids.length });
  }

  // ---------- gửi ----------
  private stateMsg(room: Table<R, B, A, S, L>, events: E[], uid: string): ServerMsg<R, B, V, E> {
    return { t: "state", v: room.game!.record.log.length, state: this.kind.view(room.game!.state, playerOf(room, uid)), events, left: Math.max(0, room.deadline - Date.now()) };
  }
  private cast(room: Table<R, B, A, S, L>, m: ServerMsg<R, B, V, E>): void {
    for (const s of room.seats) if (this.where.get(s.id) === room.code) this.conns.get(s.id)?.send(m);
  }
  private pushRoom(r: Table<R, B, A, S, L>): void {
    this.cast(r, { t: "room", room: { ...info(r), chat: r.chat } });
  }
  private botSeat(room: Table<R, B, A, S, L>, level: BotLevel): SeatOf<B> {
    const name = BOT_NAMES.find((n) => room.seats.every((s) => s.name !== n))!;
    return { id: `bot-${randomUUID()}`, name, avatar: null, bot: level, online: true, auto: false, ...this.kind.botBadge };
  }
}

const info = <R, B>({ code, host, status, ranked, rules, seats }: RoomInfo<R, B>): RoomInfo<R, B> => ({ code, host, status, ranked, rules, seats });
const saved = <R, B, G>(r: RoomInfo<R, B> & { game: G | null }): SavedRoom<R, B, G> => ({ ...info(r), game: r.game! });
const newRoom = <R, B, A, S, L extends RecordOf<A>>(r: RoomInfo<R, B>, game: Match<S, A, L> | null = null): Table<R, B, A, S, L> => ({ ...r, game, previous: null, chat: [], chatSeq: 0, missed: {}, deadline: 0, key: "" });
/** Vị trí trong ván đang chơi; -1 khi mới vào và còn chờ ván sau. */
const playerOf = (room: { game: { record: { players: { id: string }[] } } | null }, uid: string): number => room.game?.record.players.findIndex((p) => p.id === uid) ?? -1;
