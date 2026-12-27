import assert from "node:assert/strict";
import { test } from "node:test";
import { Client, start, table } from "./helpers.ts";
import { readFile } from "node:fs/promises";
import pg from "pg";
import { PgStore, type Store } from "../src/store.ts";

/** Chạy trên bộ nhớ, và trên PostgreSQL thật khi có TEST_DATABASE_URL (CI luôn có). */
const url = process.env.TEST_DATABASE_URL;
async function scenario(open: () => Promise<Store>) {
  const s1 = await start({}, await open());
  const { a, b } = await table(s1.base);
  a.play();
  await a.until(() => a.last!.v >= 1 || a.seat !== a.last!.state.turn, "có nước đi");
  a.autoplay = false;
  await new Promise((r) => setTimeout(r, 50));
  await s1.app.close();
  await Promise.all([a, b].map((c) => c.until(() => c.closed !== null, "mất kết nối")));

  const s2 = await start({}, await open());
  const a2 = new Client(s2.base, a.cookie), b2 = new Client(s2.base, b.cookie);
  await Promise.all([a2, b2].map((c) => c.until(() => !!c.last, "vào lại ván")));
  assert.deepEqual(a2.last!.state.players.map((p) => p.pos), a.last!.state.players.map((p) => p.pos));
  a2.play(); b2.play();
  await Promise.all([a2, b2].map((c) => c.until(() => !!c.result, "xong ván")));
  assert.ok(await s2.store.getMatch(a2.result!.matchId));
  assert.equal((await s2.store.history(a2.id, 5)).length, 1);
  assert.equal((await s2.store.loadRooms("cotyphu")).length, 0);

  const rec = (await s2.store.getMatch(a2.result!.matchId))!;
  const id = crypto.randomUUID(), res = [{ userId: a2.id, place: 1, delta: 16 }, { userId: b2.id, place: 2, delta: -16 }];
  await s2.store.finishMatch(id, true, rec, res);
  await s2.store.finishMatch(id, true, rec, res);
  assert.equal((await s2.store.getUser(a2.id))!.mmr, 1016);
  assert.ok((await s2.store.leaderboard(50)).some((u) => u.id === a2.id && u.wins === 1));
  await s2.app.close();
}

test("server khởi động lại giữa ván (bộ nhớ)", async () => {
  const { MemoryStore } = await import("../src/store.ts");
  const m = new MemoryStore();
  await scenario(async () => m);
});
test("server khởi động lại giữa ván (PostgreSQL)", { skip: !url && "thiếu TEST_DATABASE_URL" }, async () => {
  await scenario(async () => { return PgStore.open(url!); });
});
test("một phòng lưu hỏng không chặn server khởi động", async () => {
  const { MemoryStore } = await import("../src/store.ts");
  const m = new MemoryStore();
  await m.saveRoom("cotyphu", "HONG22", { code: "HONG22", status: "playing", seats: [{ id: "x", bot: null }], game: {} });
  const s = await start({}, m);
  assert.equal(s.lobby.rooms.size, 0);
  await s.app.close();
});
test("phòng lưu theo dạng cũ được chuyển sang dạng mới", { skip: !url && "thiếu TEST_DATABASE_URL" }, async () => {
  const p = await PgStore.open(url!), db = new pg.Client(url!);
  await db.connect();
  const seats = [{ id: "a", name: "An", bot: null, online: true, auto: false, mmr: 1000 }, { id: "b", name: "Mướp", bot: "easy", online: true, auto: false, mmr: 1000 }];
  const old = { code: "CUCU22", rules: { dealt: 3 }, seats, game: { id: "g", seed: [1, 2, 3, 4], state: { turn: 1 }, v: 1, log: [[0, { t: "roll" }]], saved: false } };
  await p.saveRoom("cotyphu", "CUCU22", old);
  await db.query(await readFile(new URL("../migrations/002_room_record.sql", import.meta.url), "utf8"));
  const { rows } = await db.query("select data from rooms where code = 'CUCU22'");
  assert.deepEqual(rows[0].data, { ...old, game: { id: "g", state: { turn: 1 }, record: { seed: [1, 2, 3, 4], rules: { dealt: 3 }, log: [[0, { t: "roll" }]], players: [{ id: "a", name: "An", bot: null }, { id: "b", name: "Mướp", bot: "easy" }] } } });
  await p.deleteRoom("CUCU22");
  await db.end(); await p.close();
});
test("cơ sở dữ liệu ngủ và cắt kết nối rảnh: server không sập, lần sau tự nối lại", { skip: !url && "thiếu TEST_DATABASE_URL" }, async () => {
  const p = await PgStore.open(url!);
  const u = await p.createUser("Ngủ");
  const admin = new pg.Client(url!);
  await admin.connect();
  const cut = await admin.query("select pg_terminate_backend(pid) from pg_stat_activity where pid <> pg_backend_pid() and backend_type = 'client backend' and state = 'idle'");
  assert.ok(cut.rowCount! > 0);
  await admin.end();
  await new Promise((r) => setTimeout(r, 200));
  assert.equal((await p.getUser(u.id))!.name, "Ngủ");
  await p.close();
});
