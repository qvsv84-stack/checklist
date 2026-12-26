import { randomBytes } from "node:crypto";
import { buildApp } from "./app.ts";
import { MemoryStore, PgStore } from "./store.ts";

const env = process.env;
const production = env.NODE_ENV === "production";
if (production && (env.JWT_SECRET?.length ?? 0) < 32) throw new Error("JWT_SECRET phải dài ít nhất 32 ký tự");
if (production && !env.DATABASE_URL) throw new Error("Thiếu DATABASE_URL");

let store: MemoryStore | PgStore = new MemoryStore();
if (env.DATABASE_URL) { store = new PgStore(env.DATABASE_URL); await store.migrate(); }

const { app, lobby } = await buildApp({
  store, production, log: true,
  secret: env.JWT_SECRET ?? randomBytes(32).toString("hex"),
  trustProxy: env.TRUST_PROXY === "1",
  ipHeader: env.CLIENT_IP_HEADER?.toLowerCase(),
  origins: env.ALLOWED_ORIGINS?.split(",").map((s) => s.trim()).filter(Boolean),
  metricsToken: env.METRICS_TOKEN,
});
const restored = await lobby.restore();
await app.listen({ port: Number(env.PORT ?? 8080), host: env.HOST ?? (production ? "0.0.0.0" : "127.0.0.1") });
app.log.info({ restored, database: !!env.DATABASE_URL }, "ready");

for (const sig of ["SIGTERM", "SIGINT"] as const) {
  process.once(sig, () => { app.close().then(() => process.exit(0), (e: unknown) => { console.error(e); process.exit(1); }); });
}
