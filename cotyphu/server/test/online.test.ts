import assert from "node:assert/strict";
import { after, test } from "node:test";
import { actor, apply, createGame } from "@ctp/engine";
import { eloDeltas, parseRules } from "../src/lobby.ts";
import { Client, RULES, guest, join, start, table } from "./helpers.ts";

const s = await start();
after(() => s.app.close());
const { base } = s;

test("một ván online trọn vẹn: mọi máy thấy cùng trạng thái, lưu lại và xem lại đúng", async () => {
  const { a, b } = await table(base);
  a.play(); b.play();
  await Promise.all([a, b].map((c) => c.until(() => !!c.result, "kết quả")));
  assert.deepEqual(a.last!.state, b.last!.state);
  const r = await fetch(`${base}/api/matches/${a.result!.matchId}`);
  const { match } = await r.json() as { match: import("../src/store.ts").MatchRecord };
  const end = match.log.reduce((g, [p, x]) => apply(g, p, x).state, createGame(match.players, match.rules, match.seed));
  assert.deepEqual(end.ranking, a.last!.state.ranking);
  assert.ok(match.players.every((p) => p.id.length === 1), "không lộ id người chơi");
  const h = await (await fetch(`${base}/api/matches`, { headers: { cookie: a.cookie } })).json() as { matches: unknown[] };
  assert.equal(h.matches.length, 1);
  a.send({ t: "rematch" });
  await b.until(() => b.room?.status === "waiting", "chơi lại");
});

test("client không nhận được RNG hay bộ bài, và không đi thay người khác", async () => {
  const { a, b } = await table(base);
  assert.ok(![...a.raw, ...b.raw].some((m) => /"(rng|deck|seed)"/.test(m)));
  const other = actor(a.last!.state) === a.seat ? b : a;
  other.send({ t: "act", v: other.last!.v, a: { t: "roll" } });
  await other.until(() => other.errors.includes("not_your_turn"), "bị từ chối");
  assert.equal(other.last!.v, 0);
});

test("bấm hai lần chỉ tính một lần", async () => {
  const { a, b } = await table(base);
  const me = actor(a.last!.state) === a.seat ? a : b;
  me.send({ t: "act", v: 0, a: { t: "roll" } });
  me.send({ t: "act", v: 0, a: { t: "roll" } });
  await me.until(() => me.errors.includes("stale"), "stale");
  assert.equal(me.last!.v, 1);
});

test("rớt mạng rồi vào lại: về đúng ván, đúng trạng thái", async () => {
  const { a, b } = await table(base);
  a.ws.terminate();
  await b.until(() => !b.room!.seats[a.seat]!.online, "thấy A rớt mạng");
  const back = new Client(base, a.cookie);
  await back.until(() => !!back.last, "nhận lại trạng thái");
  assert.equal(back.room!.code, b.room!.code);
  assert.deepEqual(back.last!.state, b.last!.state);
  await b.until(() => b.room!.seats[a.seat]!.online, "thấy A trở lại");
});

test("vắng mặt hai lượt thì máy đi thay; quay lại thì được trả quyền", async () => {
  const { a, b } = await table(base, { ...RULES, maxRounds: 80, turnSeconds: 15 });
  b.play();
  await b.until(() => b.room!.seats[a.seat]!.auto, "máy đi thay A");
  a.ws.terminate();
  await b.until(() => !b.room!.seats[a.seat]!.online, "A rớt");
  const back = new Client(base, a.cookie);
  await back.until(() => back.room?.seats[back.seat]?.auto === false, "trả quyền");
});

test("cả bàn rớt mạng thì ván vẫn tự kết thúc và được lưu", async () => {
  const { a, b } = await table(base, { ...RULES, maxRounds: 5, turnSeconds: 15 });
  const code = a.room!.code;
  a.ws.terminate(); b.ws.terminate();
  for (let i = 0; i < 300 && s.lobby.rooms.get(code)?.status === "playing"; i++) await new Promise((r) => setTimeout(r, 50));
  assert.equal(s.lobby.rooms.get(code)?.status, "done");
});

test("thoát giữa ván là đầu hàng, người còn lại thắng", async () => {
  const { a, b } = await table(base);
  a.send({ t: "leave" });
  await b.until(() => !!b.result, "kết quả");
  assert.equal(b.last!.state.ranking![0], b.seat);
  await a.until(() => a.room === null, "A rời phòng");
  a.send({ t: "create", rules: RULES });
  await a.until(() => a.room?.status === "waiting", "A tạo phòng mới");
  b.send({ t: "rematch" });
  await b.until(() => b.room?.status === "waiting", "B về phòng chờ");
  assert.equal(b.room!.seats.length, 1);
  a.send({ t: "chat", text: "vẫn ở phòng mới" });
  await a.until(() => a.raw.some((m) => m.includes("vẫn ở phòng mới")), "A vẫn trong phòng của mình");
});

test("phòng: mã sai, phòng đầy, chỉ chủ phòng được chỉnh, chuyển chủ phòng", async () => {
  const [a, b, c] = await Promise.all(["A", "B", "C"].map((n) => join(base, n)));
  c!.send({ t: "join", code: "ZZZZZZ" });
  await c!.until(() => c!.errors.includes("no_room"), "no_room");
  a!.send({ t: "create", rules: RULES });
  await a!.until(() => !!a!.room, "phòng");
  b!.send({ t: "join", code: a!.room!.code });
  await b!.until(() => !!b!.room, "vào phòng");
  b!.send({ t: "addBot", level: "hard" });
  await b!.until(() => b!.errors.includes("not_host"), "not_host");
  a!.send({ t: "addBot", level: "hard" }); a!.send({ t: "addBot", level: "easy" });
  await a!.until(() => a!.room!.seats.length === 4, "đủ 4");
  c!.send({ t: "join", code: a!.room!.code });
  await c!.until(() => c!.errors.includes("full"), "full");
  a!.send({ t: "rules", rules: { ...RULES, startCash: 1e9 } });
  await a!.until(() => a!.errors.includes("bad_rules"), "bad_rules");
  a!.send({ t: "leave" });
  await b!.until(() => b!.room!.host === b!.id, "B thành chủ phòng");
  b!.send({ t: "kick", id: b!.room!.seats.find((x) => x.bot)!.id });
  await b!.until(() => b!.room!.seats.length === 2, "đuổi bot");
});

test("ghép trận xếp hạng: 4 người vào một bàn, điểm thay đổi, tổng gần 0", async () => {
  const cs = await Promise.all(["Q1", "Q2", "Q3", "Q4"].map((n) => join(base, n)));
  for (const c of cs) { c.autoplay = true; c.send({ t: "queue", mode: "quick" }); }
  await Promise.all(cs.map((c) => c.until(() => !!c.result, "xong ván xếp hạng", 40_000)));
  assert.equal(new Set(cs.map((c) => c.room!.code)).size, 1);
  const d = Object.values(cs[0]!.result!.deltas);
  assert.equal(d.length, 4);
  assert.ok(Math.abs(d.reduce((x, y) => x + y, 0)) <= 2);
  const { top } = await (await fetch(`${base}/api/leaderboard`)).json() as { top: { games: number }[] };
  assert.equal(top.length, 4);
});

test("bảo mật: chặn nguồn lạ, thiếu phiên, phiên giả, tin nhắn hỏng, gửi dồn dập", async () => {
  const cookie = await guest(base, "Kiểm");
  const evil = await fetch(`${base}/api/guest`, { method: "POST", headers: { origin: "https://evil.example", "content-type": "application/json" }, body: "{}" });
  assert.equal(evil.status, 403);
  const closed = async (c: Client) => { await c.until(() => c.closed !== null, "đóng"); return c.closed; };
  assert.equal(await closed(new Client(base, cookie, "https://evil.example")), 1006);
  assert.equal(await closed(new Client(base, "")), 1006);
  assert.equal(await closed(new Client(base, cookie.slice(0, -4) + "AAAA")), 1006);
  const bad = new Client(base, cookie);
  await bad.until(() => !!bad.id, "hello");
  bad.ws.send("{oops");
  assert.equal(await closed(bad), 1007);
  const big = new Client(base, cookie);
  await big.until(() => !!big.id, "hello");
  big.ws.send("x".repeat(9000));
  assert.equal(await closed(big), 1009);
  const strict = await start({ messagesPerSecond: undefined });
  const flood = new Client(strict.base, await guest(strict.base, "Dồn"));
  await flood.until(() => !!flood.id, "hello");
  for (let i = 0; i < 60; i++) flood.send({ t: "ping" });
  assert.equal(await closed(flood), 1008);
  await strict.app.close();
  const first = new Client(base, cookie);
  await first.until(() => !!first.id, "hello");
  const second = new Client(base, cookie);
  assert.equal(await closed(first), 4001);
  second.ws.close();
});

test("hành động dị dạng không làm sập server", async () => {
  const { a, b } = await table(base);
  const me = actor(a.last!.state) === a.seat ? a : b;
  const junk: unknown[] = [null, {}, { t: "__proto__" }, { t: "build", tile: "x" }, { t: "build", tile: "__proto__" }, { t: "propose" },
    { t: "propose", to: 9, give: "a", get: null, giveCash: NaN, getCash: 0 }, { t: "bid", amount: 1e308 }];
  for (const x of junk) me.ws.send(JSON.stringify({ t: "act", v: 0, a: x }));
  await me.until(() => me.errors.length >= junk.length, "đều bị từ chối");
  assert.ok(!me.errors.includes("server_error"), me.errors.join());
  assert.equal(me.last!.v, 0);
});

test("chat: bỏ ký tự điều khiển, giới hạn tốc độ", async () => {
  const { a, b } = await table(base);
  a.send({ t: "chat", text: "  xin\u0000chào\u202e " });
  await b.until(() => b.raw.some((m) => m.includes("xin chào")), "nhận chat");
  assert.ok(!b.raw.some((m) => m.includes("\u202e")));
  for (let i = 0; i < 8; i++) a.send({ t: "chat", text: `n${i}` });
  await a.until(() => a.errors.includes("slow_down"), "slow_down");
});

test("luật và Elo", () => {
  assert.throws(() => parseRules({ ...RULES, maxRounds: 0 }));
  assert.throws(() => parseRules(null));
  assert.deepEqual(eloDeltas([{ id: "a", mmr: 1000 }, { id: "b", mmr: 1000 }]), { a: 16, b: -16 });
  assert.ok(eloDeltas([{ id: "a", mmr: 800 }, { id: "b", mmr: 1200 }]).a! > 28);
});

test("giới hạn theo IP: không lách được bằng X-Forwarded-For giả", async () => {
  const t = await start({ guestLimit: 3, trustProxy: true, ipHeader: "cf-connecting-ip" });
  const hit = async (h: Record<string, string>) => (await fetch(`${t.base}/api/guest`, { method: "POST", headers: { origin: t.base, "content-type": "application/json", ...h }, body: '{"name":"x"}' })).status;
  const spoof = [];
  for (let i = 0; i < 5; i++) spoof.push(await hit({ "x-forwarded-for": `9.9.9.${i}, 1.1.1.1` }));
  assert.deepEqual(spoof, [200, 200, 200, 429, 429]);
  assert.equal(await hit({ "cf-connecting-ip": "5.5.5.5", "x-forwarded-for": "1.1.1.1" }), 200);
  await t.app.close();
});
