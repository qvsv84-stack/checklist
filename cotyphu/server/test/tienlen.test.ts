import assert from "node:assert/strict";
import { after, test } from "node:test";
import { WebSocket } from "ws";
import { actor, decide, type Rules } from "@ctp/tienlen";
import { DAILY_GIFT, START_COINS, type ErrorCode, type FromServer, type Profile, type Room, type ToServer } from "@ctp/protocol/tienlen";
import { MemoryStore, PgStore, type Store } from "../src/store.ts";
import { payable } from "../src/tienlen/wallets.ts";
import { guest, start } from "./helpers.ts";

const RULES: Rules = { stake: 100, turnSeconds: 30 };
type Msg<T extends FromServer["t"]> = Extract<FromServer, { t: T }>;
class Player {
  id = ""; room: Room | null = null; last: Msg<"state"> | null = null; results: Msg<"result">[] = []; rooms: Msg<"rooms">["rooms"] = [];
  errors: ErrorCode[] = []; whys: string[] = []; raw: string[] = []; auto = false; closed = false;
  private waiters = new Set<() => void>();
  ws: WebSocket; base: string; cookie: string;
  constructor(base: string, cookie: string) {
    this.base = base; this.cookie = cookie;
    this.ws = new WebSocket(`${base.replace("http", "ws")}/tienlen/ws`, { headers: { cookie, origin: base } });
    this.ws.on("error", () => {});
    this.ws.on("close", () => { this.closed = true; this.poke(); });
    this.ws.on("message", (d) => {
      this.raw.push(String(d));
      const m = JSON.parse(String(d)) as FromServer;
      if (m.t === "hello") this.id = m.id;
      if (m.t === "room") { this.room = m.room; if (m.why) this.whys.push(m.why); }
      if (m.t === "state") { this.last = m; if (this.auto) this.move(); }
      if (m.t === "result") this.results.push(m);
      if (m.t === "rooms") this.rooms = m.rooms;
      if (m.t === "error") this.errors.push(m.code);
      this.poke();
    });
  }
  static async in(base: string, name: string) { const p = new Player(base, await guest(base, name)); await p.until(() => !!p.id, "hello"); return p; }
  private poke() { for (const w of this.waiters) w(); }
  get seat() { return this.last?.state.players.findIndex((p) => p.id === this.id) ?? -1; }
  send(m: ToServer) { this.ws.send(JSON.stringify(m)); }
  move() { const s = this.last!.state; if (actor(s) === this.seat) this.send({ t: "act", v: this.last!.v, a: decide(s, this.seat, "medium") }); }
  play() { this.auto = true; if (this.last) this.move(); }
  async api(path: string, item?: string) {
    const r = await fetch(`${this.base}/tienlen/api/${path}`, { headers: { cookie: this.cookie, origin: this.base, "content-type": "application/json" }, ...(path === "me" ? {} : { method: "POST", body: JSON.stringify({ item }) }) });
    return await r.json() as { profile?: Profile; error?: string };
  }
  until(ok: () => boolean, what: string): Promise<void> {
    if (ok()) return Promise.resolve();
    return new Promise((res, rej) => {
      const done = () => { if (!ok()) return; clearTimeout(t); this.waiters.delete(done); res(); };
      const t = setTimeout(() => { this.waiters.delete(done); rej(new Error(`hết giờ chờ: ${what}`)); }, 15_000);
      this.waiters.add(done);
    });
  }
}
async function table(base: string, n = 2, rules = RULES) {
  const all: Player[] = [];
  for (let i = 0; i < n; i++) all.push(await Player.in(base, `Người ${i}`));
  const [host, ...rest] = all;
  host!.send({ t: "create", rules });
  await host!.until(() => !!host!.room, "tạo phòng");
  for (const p of rest) { p.send({ t: "join", code: host!.room!.code }); await p.until(() => !!p.room, "vào phòng"); }
  host!.send({ t: "start" });
  await Promise.all(all.map((p) => p.until(() => !!p.last, "chia bài")));
  return all;
}
const s = await start();
after(() => s.app.close());
const { base } = s;

test("chơi liên tục: tính xu đúng sau mỗi ván, người về nhất đi trước ván sau", async () => {
  const all = await table(base, 3), [a] = all;
  const firsts: { winner: string; leader: string }[] = [];
  let over: string | null = null;
  a!.ws.on("message", (d) => {
    const m = JSON.parse(String(d)) as FromServer;
    if (m.t !== "state") return;
    if (m.state.ranking) over = m.state.players[m.state.ranking[0]!]!.id;
    else if (m.v === 0 && over) firsts.push({ winner: over, leader: m.state.players[m.state.turn]!.id });
  });
  for (const p of all) p.play();
  await a!.until(() => a!.results.length >= 3 && firsts.length >= 2, "ba ván");
  for (const f of firsts) assert.equal(f.leader, f.winner);
  for (const r of a!.results) { assert.equal(Object.values(r.deltas).reduce((x, y) => x + y, 0), 0); assert.ok(r.next! > 0); }
  for (const p of all) p.ws.close();
});

test("không ai nhận được bài của người khác, và không đánh thay được", async () => {
  const [a, b] = await table(base);
  for (const p of [a!, b!]) for (const raw of p.raw) {
    assert.ok(!/"seed"/.test(raw));
    const m = JSON.parse(raw) as FromServer;
    if (m.t === "state") m.state.players.forEach((x) => assert.equal(!!x.hand, x.id === p.id || !!m.state.ranking));
  }
  if (a!.last!.state.ranking) return; // tới trắng
  const [on, off] = actor(a!.last!.state) === a!.seat ? [a!, b!] : [b!, a!];
  off.send({ t: "act", v: 0, a: { t: "play", cards: [off.last!.state.players[off.seat]!.hand![0]!] } });
  await off.until(() => off.errors.includes("not_your_turn"), "chưa tới lượt");
  const theirs = off.last!.state.players[off.seat]!.hand![0]!;
  on.send({ t: "act", v: 0, a: { t: "play", cards: [theirs] } });
  await on.until(() => on.errors.includes("not_your_cards"), "bài không phải của mình");
  assert.equal(on.last!.v, 0);
  on.send({ t: "leave" });
  await off.until(() => off.results.length === 1, "thoát là thua");
  assert.ok(off.results[0]!.deltas[off.id]! > 0);
});

test("vào phòng giữa ván: ngồi xem, không thấy bài ai, ván sau được chia bài", async () => {
  const [a, b] = await table(base), c = await Player.in(base, "Tới muộn");
  c.send({ t: "rooms" });
  await c.until(() => c.rooms.some((r) => r.code === a!.room!.code), "thấy phòng đang mở");
  c.send({ t: "join", code: a!.room!.code });
  await c.until(() => !!c.last, "nhận trạng thái");
  if (!c.last!.state.ranking) {
    assert.ok(c.last!.state.players.every((p) => p.hand === null));
    c.send({ t: "act", v: c.last!.v, a: { t: "pass" } });
    await c.until(() => c.errors.includes("not_now"), "chưa được đánh");
  }
  for (const p of [a!, b!, c]) p.play();
  await c.until(() => c.seat >= 0, "được chia bài");
  assert.equal(c.last!.state.players.length, 3);
  for (const p of [a!, b!, c]) p.ws.close();
});

test("rớt mạng giữa ván: vào lại đúng bài của mình", async () => {
  const [a, b] = await table(base), hand = a!.last!.state.players[a!.seat]!.hand;
  a!.ws.terminate();
  await b!.until(() => !b!.room!.seats.find((x) => x.id === a!.id)!.online, "thấy A rớt mạng");
  const back = new Player(base, a!.cookie);
  await back.until(() => !!back.last, "nhận lại bài");
  assert.deepEqual(back.last!.state.players[back.seat]!.hand, hand);
  back.ws.close(); b!.ws.close();
});

test("bỏ máy: máy đánh thay hết ván, ván sau được mời ra, người còn lại về phòng chờ", async () => {
  const [a, b] = await table(base, 2, { stake: 100, turnSeconds: 15 });
  b!.play();
  await a!.until(() => a!.whys.length > 0, "bị mời ra");
  assert.equal(a!.whys[0], "idle");
  await b!.until(() => b!.room?.status === "waiting" && b!.room.seats.length === 1, "phòng chờ");
  a!.ws.close(); b!.ws.close();
});

test("bàn có máy là bàn tập, không tính xu", async () => {
  const a = await Player.in(base, "Tập");
  a.send({ t: "create", rules: RULES });
  for (let i = 0; i < 3; i++) a.send({ t: "addBot", level: "easy" });
  a.send({ t: "start" });
  a.play();
  await a.until(() => a.results.length > 0, "xong ván");
  assert.deepEqual(a.results[0]!.deltas, {});
  assert.equal((await a.api("me")).profile!.coins, START_COINS);
  a.ws.close();
});

test("mức cược quá sức thì không vào được", async () => {
  const a = await Player.in(base, "Ít xu");
  a.send({ t: "create", rules: { stake: 5000, turnSeconds: 30 } });
  await a.until(() => a.errors.includes("cant_afford"), "từ chối");
  assert.equal(a.room, null);
  a.ws.close();
});

const url = process.env.TEST_DATABASE_URL;
for (const [name, open, skip] of [["bộ nhớ", async (): Promise<Store> => new MemoryStore(), false], ["PostgreSQL", (): Promise<Store> => PgStore.open(url!), !url && "thiếu TEST_DATABASE_URL"]] as const) {
  test(`shop và quà (${name})`, { skip }, async () => {
    const own = await start({}, await open());
    const a = await Player.in(own.base, "Mèo mua sắm"), b = await Player.in(own.base, "Bạn");
    assert.equal((await a.api("me")).profile!.coins, START_COINS);
    const gifts = await Promise.all([a.api("gift"), a.api("gift")]);
    assert.deepEqual(gifts.map((g) => g.error ?? "ok").sort(), ["gift_taken", "ok"]);
    assert.equal((await a.api("wear", "back.koi")).error, "not_owned");
    const buys = await Promise.all([a.api("buy", "back.koi"), a.api("buy", "back.koi")]);
    assert.deepEqual(buys.map((g) => g.error ?? "ok").sort(), ["ok", "owned"]);
    assert.equal((await a.api("me")).profile!.coins, START_COINS + DAILY_GIFT - 3000);
    assert.equal((await a.api("buy", "win.fireworks")).error, "poor");
    for (const x of ["back.none", "nope", "back.koi.x", "constructor.name", undefined]) assert.equal((await a.api("buy", x)).error, "no_item");

    a.send({ t: "create", rules: RULES });
    await a.until(() => !!a.room, "phòng");
    b.send({ t: "join", code: a.room!.code });
    await b.until(() => !!b.room, "vào");
    await a.api("wear", "back.koi");
    await b.until(() => b.room!.seats[0]!.look.back === "koi", "cả bàn thấy mặt bài mới");
    assert.equal((await a.api("wear", "back.wave")).profile!.look.back, "wave");

    const id = crypto.randomUUID(), pay = [{ userId: a.id, delta: 99_999, won: true }, { userId: b.id, delta: -99_999, won: false }];
    const once = await own.store.wallets.settle(id, {}, pay), twice = await own.store.wallets.settle(id, {}, pay);
    assert.deepEqual(once, twice);
    assert.equal(once.profiles[b.id]!.coins, 0); assert.equal(once.paid[a.id], START_COINS);
    assert.ok((await own.store.wallets.top(50)).some((r) => r.name === "Mèo mua sắm" && r.wins === 1));
    assert.equal((await fetch(`${own.base}/tienlen/api/me`)).status, 401);
    await own.app.close();
  });
  test(`server khởi động lại giữa ván (${name})`, { skip }, async () => {
    const store = await open(), one = await start({}, store), [a, b] = await table(one.base);
    if (a!.last!.state.ranking) return one.app.close();
    const hand = a!.last!.state.players[a!.seat]!.hand;
    await one.app.close();
    const two = await start({}, name === "bộ nhớ" ? store : await open()), a2 = new Player(two.base, a!.cookie), b2 = new Player(two.base, b!.cookie);
    await Promise.all([a2, b2].map((p) => p.until(() => !!p.last, "vào lại")));
    assert.deepEqual(a2.last!.state.players[a2.seat]!.hand, hand);
    a2.play(); b2.play();
    await a2.until(() => a2.results.length > 0, "xong ván");
    await two.app.close();
  });
}

test("chia xu: không trừ quá số đang có, tổng bằng 0", () => {
  const pay = (d: number[], coins: number[]) => Object.values(payable(d.map((delta, i) => ({ userId: `u${i}`, delta, won: false })), Object.fromEntries(coins.map((c, i) => [`u${i}`, c]))));
  assert.deepEqual(pay([200, 100, -100, -200], [0, 0, 500, 500]).sort((a, b) => a - b), [-200, -100, 100, 200]);
  const short = pay([200, 100, -100, -200], [0, 0, 50, 0]);
  assert.equal(short.reduce((a, b) => a + b), 0); assert.ok(short.includes(-50));
});
