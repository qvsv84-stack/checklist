import assert from "node:assert/strict";
import { createServer } from "node:http";
import { after, before, test } from "node:test";
import { SignJWT, exportJWK, generateKeyPair } from "jose";
import { daoMeo } from "../src/member.ts";
import { MemoryStore, PgStore, type Store } from "../src/store.ts";
import { Client, start } from "./helpers.ts";

const APP = "https://app.example", ID = "0b6f8f5e-6c0e-4c56-9d0c-3f1d6f1b0a11";
const good = await generateKeyPair("ES256"), other = await generateKeyPair("ES256");
let supabase = "", avatarHost = "";
/** Supabase giả: khóa công khai và hai hàm đọc hồ sơ. */
const fake = createServer(async (req, res) => {
  const reply = (x: unknown) => res.setHeader("content-type", "application/json").end(JSON.stringify(x));
  if (req.url === "/auth/v1/.well-known/jwks.json") return reply({ keys: [{ ...(await exportJWK(good.publicKey)), kid: "k", alg: "ES256" }] });
  if (req.url === "/rest/v1/rpc/rpc_get_profiles") return reply({ ok: true, data: [{ name: "Tiến Lợi", displayName: "Lợi Đẹp Trai" }] });
  if (req.url === "/rest/v1/rpc/rpc_get_avatars") return reply({ ok: true, data: [{ name: "Tiến Lợi", url: `${avatarHost}/storage/v1/object/public/avatars/a.jpg` }] });
  res.writeHead(404).end();
});
before(async () => {
  await new Promise<void>((r) => fake.listen(0, "127.0.0.1", r));
  supabase = avatarHost = `http://127.0.0.1:${(fake.address() as { port: number }).port}`;
});
after(() => { fake.close(); });

type Claims = { sub?: string; email?: string; iss?: string; aud?: string; exp?: string; key?: CryptoKey; name?: string };
const token = ({ sub = ID, email = "tienloi@daomeo.local", iss = `${supabase}/auth/v1`, aud = "authenticated", exp = "1h", key = good.privateKey, name = "Tiến Lợi" }: Claims = {}) =>
  new SignJWT({ email, user_metadata: { display_name: name } }).setProtectedHeader({ alg: "ES256", kid: "k" }).setSubject(sub).setIssuer(iss).setAudience(aud).setIssuedAt().setExpirationTime(exp).sign(key);
const launch = (store?: Store) => start({ hostApp: daoMeo(supabase, "anon", [APP]) }, store);
const login = (base: string, t: unknown) =>
  fetch(`${base}/api/app-login`, { method: "POST", headers: { origin: base, "content-type": "application/json" }, body: JSON.stringify({ token: t }) });
type In = { user: { id: string; name: string; avatar: string | null }; token: string };

test("thành viên app vào bằng tên và ảnh của app, lần sau vẫn là tài khoản đó", async () => {
  const { app, base } = await launch();
  const one = (await (await login(base, await token())).json()) as In, two = (await (await login(base, await token())).json()) as In;
  assert.equal(one.user.name, "Lợi Đẹp Trai");
  assert.equal(one.user.avatar, `${supabase}/storage/v1/object/public/avatars/a.jpg`);
  assert.equal(two.user.id, one.user.id);
  const me = (await (await fetch(`${base}/api/me`, { headers: { authorization: `Bearer ${one.token}` } })).json()) as { user: { id: string } };
  assert.equal(me.user.id, one.user.id);
  const ws = new Client(base, "", base, one.token);
  await ws.until(() => !!ws.id, "hello");
  assert.equal(ws.id, one.user.id);
  ws.send({ t: "create", rules: (await import("./helpers.ts")).RULES });
  await ws.until(() => !!ws.room, "phòng");
  assert.equal(ws.room!.seats[0]!.avatar, one.user.avatar);
  await app.close();
});
test("không mạo danh được: chữ ký lạ, hết hạn, sai nơi cấp, sai đối tượng, rỗng", async () => {
  const { app, base, store } = await launch();
  const bad = [await token({ key: other.privateKey }), await token({ exp: "-1h" }), await token({ iss: "https://evil.example/auth/v1" }), await token({ aud: "anon" }), "a.b.c", "", null];
  for (const t of bad) assert.equal((await login(base, t)).status, 401);
  assert.equal((store as MemoryStore).users.size, 0);
  // Người ngoài tự đăng ký rồi đặt tên trùng thành viên thì không lấy được tên và ảnh của họ.
  const stranger = (await (await login(base, await token({ sub: "11111111-1111-4111-8111-111111111111", email: "la@example.com" }))).json()) as In;
  assert.deepEqual([stranger.user.name, stranger.user.avatar], ["la", null]);
  await app.close();
});
test("ảnh ngoài kho của app bị bỏ", async () => {
  avatarHost = "https://evil.example";
  const { app, base } = await launch();
  assert.equal(((await (await login(base, await token())).json()) as In).user.avatar, null);
  avatarHost = supabase;
  await app.close();
});
test("chỉ app được nhúng game; không cấu hình thì không ai nhúng được", async () => {
  const a = await launch(), b = await start();
  assert.match((await fetch(`${a.base}/`)).headers.get("content-security-policy")!, /frame-ancestors https:\/\/app\.example;/);
  assert.match((await fetch(`${b.base}/`)).headers.get("content-security-policy")!, /frame-ancestors 'none';/);
  assert.equal((await login(b.base, await token())).status, 401);
  await a.app.close(); await b.app.close();
});
test("tài khoản app trong PostgreSQL", { skip: !process.env.TEST_DATABASE_URL && "thiếu TEST_DATABASE_URL" }, async () => {
  const p = await PgStore.open(process.env.TEST_DATABASE_URL!), appId = crypto.randomUUID();
  const one = await p.saveMember({ appId, name: "An", avatar: null }), two = await p.saveMember({ appId, name: "An Mới", avatar: "https://x/a.jpg" });
  assert.deepEqual(two, { ...one, name: "An Mới", avatar: "https://x/a.jpg" });
  assert.equal((await p.createUser("Khách")).avatar, null);
  await p.close();
});
