import compress from "@fastify/compress";
import cookie from "@fastify/cookie";
import helmet from "@fastify/helmet";
import rateLimit from "@fastify/rate-limit";
import serveStatic from "@fastify/static";
import Fastify, { type FastifyInstance, type FastifyRequest } from "fastify";
import { SignJWT, jwtVerify } from "jose";
import { existsSync } from "node:fs";
import type { IncomingMessage } from "node:http";
import { fileURLToPath } from "node:url";
import { WebSocketServer } from "ws";
import { Lobby, type Conn, type Timing } from "./lobby.ts";
import type { ClientMsg } from "./protocol.ts";
import type { Store, User } from "./store.ts";

export type Config = {
  store: Store; secret: string; production: boolean; log?: boolean; trustProxy?: boolean; ipHeader?: string;
  origins?: string[]; metricsToken?: string; timing?: Partial<Timing>; guestLimit?: number; messagesPerSecond?: number;
};
const COOKIE = "ctp_session";
const DAYS = 90;
const MAX_CONNS_PER_IP = 30;
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;

const cleanName = (n: unknown): string =>
  typeof n === "string" ? [...n.normalize("NFC").replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/gu, "").replace(/\s+/g, " ").trim()].slice(0, 20).join("") : "";

export async function buildApp(cfg: Config): Promise<{ app: FastifyInstance; lobby: Lobby }> {
  const app = Fastify({
    logger: cfg.log ? { redact: ["req.headers.cookie", "req.headers.authorization"] } : false,
    bodyLimit: 16_384,
  });
  const key = new TextEncoder().encode(cfg.secret);
  const lobby = new Lobby(cfg.store, app.log, cfg.timing);

  await app.register(helmet, {
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"], scriptSrc: ["'self'"], styleSrc: ["'self'", "'unsafe-inline'"], imgSrc: ["'self'", "data:"],
        connectSrc: ["'self'"], objectSrc: ["'none'"], baseUri: ["'none'"], frameAncestors: ["'none'"], formAction: ["'self'"],
        upgradeInsecureRequests: cfg.production ? [] : null,
      },
    },
    hsts: cfg.production,
  });
  /** Chỉ tin header do proxy ghi: header chỉ định sẵn, hoặc phần tử cuối của X-Forwarded-For (các phần tử trước có thể bị giả). */
  const clientIp = (req: IncomingMessage): string => {
    const named = cfg.ipHeader && req.headers[cfg.ipHeader];
    if (typeof named === "string" && named) return named;
    const last = cfg.trustProxy ? String(req.headers["x-forwarded-for"] ?? "").split(",").at(-1)!.trim() : "";
    return last || req.socket.remoteAddress || "";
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
    if (req.method !== "GET" && req.method !== "HEAD" && !sameOrigin(req)) return reply.code(403).send({ error: "bad_origin" });
  });

  const verify = async (token: string | undefined): Promise<User | null> => {
    if (!token) return null;
    try {
      const { payload } = await jwtVerify(token, key, { algorithms: ["HS256"], issuer: "cotyphu" });
      return payload.sub ? await cfg.store.getUser(payload.sub) : null;
    } catch (e) {
      if (e instanceof Error && "code" in e && String(e.code).startsWith("ERR_J")) return null;
      throw e;
    }
  };
  const session = (id: string) =>
    new SignJWT({}).setProtectedHeader({ alg: "HS256" }).setSubject(id).setIssuer("cotyphu").setIssuedAt().setExpirationTime(`${DAYS}d`).sign(key);
  const cookieOpts = { path: "/", httpOnly: true, sameSite: "lax", secure: cfg.production, maxAge: DAYS * 86400 } as const;
  const me = (req: FastifyRequest) => verify(req.cookies[COOKIE]);

  app.get("/healthz", { config: { rateLimit: false } }, async () => ({ ok: true }));
  app.get("/metrics", async (req, reply) => {
    if (!cfg.metricsToken || req.headers.authorization !== `Bearer ${cfg.metricsToken}`) return reply.code(404).send({ error: "not_found" });
    const m = { connections: lobby.conns.size, rooms: lobby.rooms.size, queue: lobby.queued, rss_bytes: process.memoryUsage().rss };
    return reply.type("text/plain").send([
      ...Object.entries(m).map(([k, v]) => `# TYPE ctp_${k} gauge\nctp_${k} ${v}`),
      ...Object.entries(lobby.stats).map(([k, v]) => `# TYPE ctp_${k}_total counter\nctp_${k}_total ${v}`),
    ].join("\n") + "\n");
  });
  app.get("/api/me", async (req, reply) => {
    const u = await me(req);
    if (u) reply.setCookie(COOKIE, await session(u.id), cookieOpts);
    return { user: u };
  });
  app.post("/api/guest", { config: { rateLimit: { max: cfg.guestLimit ?? 20, timeWindow: "10 minutes" } } }, async (req, reply) => {
    const name = cleanName((req.body as { name?: unknown } | null)?.name);
    if (!name) return reply.code(400).send({ error: "bad_name" });
    const old = await me(req);
    const user = old ? (await cfg.store.rename(old.id, name))! : await cfg.store.createUser(name);
    reply.setCookie(COOKIE, await session(user.id), cookieOpts);
    return { user };
  });
  app.get("/api/leaderboard", async () => ({
    top: (await cfg.store.leaderboard(50)).map(({ id, name, mmr, games, wins }) => ({ id, name, mmr, games, wins })),
  }));
  app.get("/api/matches", async (req, reply) => {
    const u = await me(req);
    return u ? { matches: await cfg.store.history(u.id, 20) } : reply.code(401).send({ error: "no_session" });
  });
  app.get<{ Params: { id: string } }>("/api/matches/:id", async (req, reply) => {
    const m = UUID.test(req.params.id) ? await cfg.store.getMatch(req.params.id) : null;
    if (!m) return reply.code(404).send({ error: "not_found" });
    // Mã người chơi không cần cho việc xem lại, nên không gửi ra ngoài.
    return { match: { ...m, players: m.players.map((p, i) => ({ ...p, id: String(i) })) } };
  });

  const dist = fileURLToPath(new URL("../../web/dist", import.meta.url));
  if (existsSync(dist)) {
    await app.register(serveStatic, {
      root: dist, cacheControl: false,
      setHeaders: (res, path) => { res.header("cache-control", /[\\/](assets|fonts)[\\/]/.test(path) ? "public, max-age=31536000, immutable" : "no-cache"); },
    });
  }
  app.setNotFoundHandler((req, reply) => {
    if (existsSync(dist) && req.method === "GET" && !req.url.startsWith("/api/") && !/\.\w+$/.test(req.url.split("?")[0]!)) return reply.sendFile("index.html");
    return reply.code(404).send({ error: "not_found" });
  });

  // ---------- WebSocket ----------
  const wss = new WebSocketServer({ 
    noServer: true, maxPayload: 8192,
    // Mỗi trạng thái là JSON 2-4 KB lặp lại nhiều; nén để đỡ tốn băng thông của gói miễn phí và mạng di động.
    perMessageDeflate: { threshold: 512, serverNoContextTakeover: true, clientNoContextTakeover: true },
  });
  const rate = cfg.messagesPerSecond ?? 10;
  const perIp = new Map<string, number>();
  app.server.on("upgrade", (req, socket, head) => {
    const refuse = (line: string) => { socket.end(`HTTP/1.1 ${line}\r\nConnection: close\r\n\r\n`); };
    socket.on("error", () => socket.destroy());
    void (async () => {
      if (req.url?.split("?")[0] !== "/ws") return refuse("404 Not Found");
      if (!sameOrigin(req)) return refuse("403 Forbidden");
      const ip = clientIp(req);
      if ((perIp.get(ip) ?? 0) >= MAX_CONNS_PER_IP) return refuse("429 Too Many Requests");
      const user = await verify(app.parseCookie(req.headers.cookie ?? "")[COOKIE]);
      if (!user) return refuse("401 Unauthorized");
      wss.handleUpgrade(req, socket, head, (ws) => {
        perIp.set(ip, (perIp.get(ip) ?? 0) + 1);
        const conn: Conn = {
          send: (m) => {
            // Máy nhận quá chậm thì ngắt; khi nối lại sẽ nhận trạng thái mới nhất.
            if (ws.bufferedAmount > 1_000_000) return ws.terminate();
            if (ws.readyState === ws.OPEN) ws.send(JSON.stringify(m));
          },
          close: (code, why) => ws.close(code, why),
        };
        const buckets = { all: bucket(3 * rate, rate), join: bucket(8, 0.2), chat: bucket(5, 0.5) };
        let alive = true;
        const beat = setInterval(() => { if (!alive) return ws.terminate(); alive = false; ws.ping(); }, 15_000);
        ws.on("pong", () => { alive = true; });
        ws.on("error", (err) => app.log.info({ err }, "ws error"));
        ws.on("close", () => {
          clearInterval(beat);
          const n = (perIp.get(ip) ?? 1) - 1;
          if (n) perIp.set(ip, n); else perIp.delete(ip);
          lobby.disconnect(user.id, conn);
        });
        ws.on("message", (raw) => {
          alive = true;
          if (!buckets.all()) return ws.close(1008, "rate_limit");
          let m: ClientMsg;
          try { m = JSON.parse(String(raw)) as ClientMsg; } catch { return ws.close(1007, "bad_json"); }
          if (!m || typeof m !== "object" || typeof m.t !== "string") return ws.close(1007, "bad_json");
          if ((m.t === "join" && !buckets.join()) || (m.t === "chat" && !buckets.chat())) return conn.send({ t: "error", code: "slow_down" });
          try { lobby.handle(user.id, m); } catch (err) {
            app.log.error({ err, type: m.t }, "message failed");
            conn.send({ t: "error", code: "server_error" });
          }
        });
        lobby.connect(user, conn);
      });
    })().catch((err: unknown) => { app.log.error({ err }, "upgrade failed"); refuse("500 Internal Server Error"); });
  });
  // preClose: phải ngắt WebSocket trước, nếu không server.close() sẽ chờ mãi.
  app.addHook("preClose", async () => {
    await lobby.shutdown();
    const t = setTimeout(() => { for (const c of wss.clients) c.terminate(); }, 500);
    await Promise.all([...wss.clients].map((c) => new Promise((r) => c.once("close", r))));
    clearTimeout(t);
  });
  app.addHook("onClose", () => cfg.store.close());
  return { app, lobby };
}

function bucket(size: number, perSecond: number): () => boolean {
  let tokens = size, last = Date.now();
  return () => {
    const now = Date.now();
    tokens = Math.min(size, tokens + ((now - last) / 1000) * perSecond);
    last = now;
    if (tokens < 1) return false;
    tokens--;
    return true;
  };
}
