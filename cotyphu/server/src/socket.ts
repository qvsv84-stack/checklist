import type { FastifyInstance } from "fastify";
import type { IncomingMessage } from "node:http";
import { WebSocketServer } from "ws";
import type { ClientMsg, User } from "@ctp/protocol";
import type { AnyLobby, Conn } from "./lobby.ts";

const MAX_CONNS_PER_IP = 30;
type Options = {
  sameOrigin(req: IncomingMessage): boolean; clientIp(req: IncomingMessage): string; userOf(req: IncomingMessage): Promise<User | null>;
  messagesPerSecond: number;
};

/** Cổng WebSocket: xác thực, giới hạn tốc độ, phát hiện kết nối chết, rồi giao tin nhắn cho sảnh của game ở địa chỉ đó. */
export function attachSocket(app: FastifyInstance, lobbies: Record<string, AnyLobby>, o: Options): void {
  const wss = new WebSocketServer({
    noServer: true, maxPayload: 8192,
    // Mỗi trạng thái là JSON 2-4 KB lặp lại nhiều; nén để đỡ tốn băng thông của gói miễn phí và mạng di động.
    perMessageDeflate: { threshold: 512, serverNoContextTakeover: true, clientNoContextTakeover: true },
  });
  const perIp = new Map<string, number>();
  app.server.on("upgrade", (req, socket, head) => {
    const refuse = (line: string) => { socket.end(`HTTP/1.1 ${line}\r\nConnection: close\r\n\r\n`); };
    socket.on("error", () => socket.destroy());
    void (async () => {
      const lobby = lobbies[req.url?.split("?")[0] ?? ""];
      if (!lobby) return refuse("404 Not Found");
      if (!o.sameOrigin(req)) return refuse("403 Forbidden");
      const ip = o.clientIp(req);
      if ((perIp.get(ip) ?? 0) >= MAX_CONNS_PER_IP) return refuse("429 Too Many Requests");
      const user = await o.userOf(req);
      if (!user) return refuse("401 Unauthorized");
      const enter = await lobby.admit(user);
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
        const buckets = { all: bucket(3 * o.messagesPerSecond, o.messagesPerSecond), join: bucket(8, 0.2), chat: bucket(5, 0.5) };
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
        enter(conn);
      });
    })().catch((err: unknown) => { app.log.error({ err }, "upgrade failed"); refuse("500 Internal Server Error"); });
  });
  // preClose: phải ngắt WebSocket trước, nếu không server.close() sẽ chờ mãi.
  app.addHook("preClose", async () => {
    await Promise.all(Object.values(lobbies).map((l) => l.shutdown()));
    const t = setTimeout(() => { for (const c of wss.clients) c.terminate(); }, 500);
    await Promise.all([...wss.clients].map((c) => new Promise((r) => c.once("close", r))));
    clearTimeout(t);
  });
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
