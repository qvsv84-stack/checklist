import compress from "@fastify/compress";
import cookie from "@fastify/cookie";
import helmet from "@fastify/helmet";
import rateLimit from "@fastify/rate-limit";
import serveStatic from "@fastify/static";
import Fastify, { type FastifyReply } from "fastify";
import { existsSync } from "node:fs";
import type { IncomingMessage } from "node:http";
import { fileURLToPath } from "node:url";
import { WS_PATHS, type ApiErrorCode } from "@ctp/protocol";
import { sessions } from "./auth.ts";
import { cotyphu } from "./cotyphu.ts";
import { Lobby, type AnyLobby, type Timing } from "./lobby.ts";
import type { HostApp } from "./member.ts";
import { attachSocket } from "./socket.ts";
import type { Store } from "./store.ts";
import { cleanName } from "./text.ts";
import { tienlen } from "./tienlen/kind.ts";
import { tienlenRoutes } from "./tienlen/routes.ts";

export type Config = {
  store: Store; secret: string; production: boolean; log?: boolean;
  /** Header do proxy ghi, chứa IP thật của người chơi. Bỏ trống khi không có proxy phía trước. */
  ipHeader?: string;
  hostApp?: HostApp;
  origins?: string[]; metricsToken?: string; timing?: Partial<Timing>; guestLimit?: number; messagesPerSecond?: number;
};
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;

const refuse = (reply: FastifyReply, status: number, error: ApiErrorCode) => reply.code(status).send({ error });

export async function buildApp(cfg: Config) {
  const app = Fastify({
    logger: cfg.log ? { redact: ["req.headers.cookie", "req.headers.authorization"] } : false,
    bodyLimit: 16_384,
  });
  const auth = sessions(cfg.store, cfg.secret, cfg.production);
  const lobbies = {
    cotyphu: new Lobby(cotyphu(cfg.store), cfg.store, app.log, cfg.timing),
    tienlen: new Lobby(tienlen(cfg.store.wallets), cfg.store, app.log, cfg.timing),
  };

  await app.register(helmet, {
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"], scriptSrc: ["'self'"], styleSrc: ["'self'", "'unsafe-inline'"], imgSrc: ["'self'", "data:", ...(cfg.hostApp ? [cfg.hostApp.avatarOrigin] : [])],
        connectSrc: ["'self'"], objectSrc: ["'none'"], baseUri: ["'none'"], frameAncestors: cfg.hostApp?.origins ?? ["'none'"], formAction: ["'self'"],
        upgradeInsecureRequests: cfg.production ? [] : null,
      },
    },
    hsts: cfg.production,
    xFrameOptions: false, // frame-ancestors ở trên đã lo, và header này không ghi được danh sách trang
  });
  /** Chỉ tin phần tử cuối của header: đó là phần proxy ghi thêm, các phần trước có thể do client giả. */
  const clientIp = (req: IncomingMessage): string => {
    const named = cfg.ipHeader ? String(req.headers[cfg.ipHeader] ?? "").split(",").at(-1)!.trim() : "";
    return named || req.socket.remoteAddress || "";
  };
  await app.register(compress);
  await app.register(cookie);
  await app.register(rateLimit, { max: 300, timeWindow: "1 minute", keyGenerator: (req) => clientIp(req.raw) });

  const sameOrigin = (req: { headers: { origin?: string; host?: string } }): boolean => {
    const o = req.headers.origin;
    if (!o) return false;
    if (cfg.origins?.includes(o)) return true;
    try { return new URL(o).host === req.headers.host; } catch { return false; }
  };
  app.addHook("onRequest", async (req, reply) => {
    if (req.method !== "GET" && req.method !== "HEAD" && !sameOrigin(req)) return refuse(reply, 403, "bad_origin");
  });

  app.get("/healthz", { config: { rateLimit: false } }, async (_req, reply) => {
    reply.header("cross-origin-resource-policy", "cross-origin"); // app gọi để đánh thức server trước khi nhúng game
    return { ok: true };
  });
  app.get("/metrics", async (req, reply) => {
    if (!cfg.metricsToken || req.headers.authorization !== `Bearer ${cfg.metricsToken}`) return refuse(reply, 404, "not_found");
    const all: AnyLobby[] = Object.values(lobbies);
    const lines = (type: "gauge" | "counter", name: string, value: (l: AnyLobby) => number) => [`# TYPE ctp_${name} ${type}`, ...all.map((l) => `ctp_${name}{game="${l.kind.name}"} ${value(l)}`)];
    return reply.type("text/plain").send([
      "# TYPE ctp_rss_bytes gauge", `ctp_rss_bytes ${process.memoryUsage().rss}`,
      ...lines("gauge", "connections", (l) => l.conns.size), ...lines("gauge", "rooms", (l) => l.rooms.size), ...lines("gauge", "queue", (l) => l.queued),
      ...(Object.keys(all[0]!.stats) as (keyof AnyLobby["stats"])[]).flatMap((k) => lines("counter", `${k}_total`, (l) => l.stats[k])),
    ].join("\n") + "\n");
  });
  app.get("/api/me", async (req, reply) => {
    const u = await auth.userOf(req.headers);
    if (u) await auth.issue(reply, u.id);
    return { user: u };
  });
  app.post("/api/guest", { config: { rateLimit: { max: cfg.guestLimit ?? 20, timeWindow: "10 minutes" } } }, async (req, reply) => {
    const name = cleanName((req.body as { name?: unknown } | null)?.name);
    if (!name) return refuse(reply, 400, "bad_name");
    const old = await auth.userOf(req.headers);
    const user = old ? (await cfg.store.rename(old.id, name))! : await cfg.store.createUser(name);
    await auth.issue(reply, user.id);
    return { user };
  });
  app.post("/api/app-login", { config: { rateLimit: { max: 60, timeWindow: "10 minutes" } } }, async (req, reply) => {
    const sent = (req.body as { token?: unknown } | null)?.token;
    if (!cfg.hostApp || typeof sent !== "string") return refuse(reply, 401, "no_session");
    let member;
    try { member = await cfg.hostApp.verify(sent); } catch (err) { req.log.error({ err }, "app login failed"); return refuse(reply, 503, "app_down"); }
    if (!member) return refuse(reply, 401, "no_session");
    const user = await cfg.store.saveMember(member);
    return { user, token: await auth.tokenFor(user.id) };
  });
  app.get("/api/leaderboard", async () => ({ top: await cfg.store.leaderboard(50) }));
  app.get("/api/matches", async (req, reply) => {
    const u = await auth.userOf(req.headers);
    return u ? { matches: await cfg.store.history(u.id, 20) } : refuse(reply, 401, "no_session");
  });
  app.get<{ Params: { id: string } }>("/api/matches/:id", async (req, reply) => {
    const m = UUID.test(req.params.id) ? await cfg.store.getMatch(req.params.id) : null;
    if (!m) return refuse(reply, 404, "not_found");
    // Mã người chơi không cần cho việc xem lại, nên không gửi ra ngoài.
    return { match: { ...m, players: m.players.map((p, i) => ({ ...p, id: String(i) })) } };
  });

  tienlenRoutes(app, { wallets: cfg.store.wallets, lobby: lobbies.tienlen, userOf: (req) => auth.userOf(req.headers) });

  const dist = fileURLToPath(new URL("../../web/dist", import.meta.url));
  if (existsSync(dist)) {
    await app.register(serveStatic, {
      root: dist, cacheControl: false,
      setHeaders: (res, path) => { res.header("cache-control", /[\\/](assets|fonts)[\\/]/.test(path) ? "public, max-age=31536000, immutable" : "no-cache"); },
    });
  }
  app.setNotFoundHandler((req, reply) => {
    if (existsSync(dist) && req.method === "GET" && !/^\/(tienlen\/)?api\//.test(req.url) && !/\.\w+$/.test(req.url.split("?")[0]!)) return reply.sendFile(/^\/tienlen(\/|\?|$)/.test(req.url) ? "tienlen/index.html" : "index.html");
    return refuse(reply, 404, "not_found");
  });

  attachSocket(app, { [WS_PATHS.cotyphu]: lobbies.cotyphu, [WS_PATHS.tienlen]: lobbies.tienlen }, { sameOrigin, clientIp, userOf: (req) => auth.userOf(req.headers), messagesPerSecond: cfg.messagesPerSecond ?? 10 });
  app.addHook("onClose", () => cfg.store.close());
  return { app, lobbies };
}
