import { randomBytes } from "node:crypto";
import { buildApp } from "./app.ts";
import { daoMeo } from "./member.ts";
import { MemoryStore, PgStore } from "./store.ts";

const env = process.env;
const production = env.NODE_ENV === "production";
if (production && (env.JWT_SECRET?.length ?? 0) < 32) throw new Error("JWT_SECRET phải dài ít nhất 32 ký tự");
if (production && !env.DATABASE_URL) throw new Error("Thiếu DATABASE_URL");

const store = env.DATABASE_URL ? await PgStore.open(env.DATABASE_URL) : new MemoryStore();

const list = (s?: string): string[] => (s ?? "").split(",").map((x) => x.trim()).filter(Boolean);
const { app, lobbies } = await buildApp({
  store, production, log: true,
  secret: env.JWT_SECRET ?? randomBytes(32).toString("hex"),
  ipHeader: env.CLIENT_IP_HEADER?.toLowerCase(),
  origins: list(env.ALLOWED_ORIGINS),
  hostApp: env.APP_SUPABASE_URL && env.APP_SUPABASE_KEY ? daoMeo(env.APP_SUPABASE_URL, env.APP_SUPABASE_KEY, list(env.APP_ORIGINS)) : undefined,
  metricsToken: env.METRICS_TOKEN,
});
const restored = (await Promise.all(Object.values(lobbies).map((l) => l.restore()))).reduce((a, b) => a + b, 0);
await app.listen({ port: Number(env.PORT ?? 8080), host: env.HOST ?? (production ? "0.0.0.0" : "127.0.0.1") });
app.log.info({ restored, database: !!env.DATABASE_URL }, "ready");

for (const sig of ["SIGTERM", "SIGINT"] as const) {
  process.once(sig, () => { app.close().then(() => process.exit(0), (e: unknown) => { console.error(e); process.exit(1); }); });
}
