import { WebSocket } from "ws";
import { PRESETS, actor, decide, type Rules } from "@ctp/engine";
import { buildApp, type Config } from "../src/app.ts";
import { WS_PROTOCOL, type ClientMsg, type RoomView, type ServerMsg } from "@ctp/protocol";
import { MemoryStore, type Store } from "../src/store.ts";

export const FAST = { show: 0.001, bot: 1, waitGrace: 60, doneTtl: 60_000, tick: 10, second: 20 };
export const RULES: Rules = { ...PRESETS.quick, turnSeconds: 120 };

export async function start(over: Partial<Config> = {}, store: Store = new MemoryStore()) {
  const { app, lobbies } = await buildApp({ store, secret: "x".repeat(40), production: false, timing: FAST, guestLimit: 1000, messagesPerSecond: 10_000, ...over });
  await Promise.all(Object.values(lobbies).map((l) => l.restore()));
  await app.listen({ port: 0, host: "127.0.0.1" });
  const base = `http://127.0.0.1:${(app.server.address() as { port: number }).port}`;
  return { app, lobby: lobbies.cotyphu, lobbies, store, base };
}
export async function guest(base: string, name: string): Promise<string> {
  const r = await fetch(`${base}/api/guest`, { method: "POST", headers: { origin: base, "content-type": "application/json" }, body: JSON.stringify({ name }) });
  if (!r.ok) throw new Error(`guest ${r.status}`);
  return r.headers.get("set-cookie")!.split(";")[0]!;
}

type StateMsg = Extract<ServerMsg, { t: "state" }>;
export class Client {
  id = ""; room: RoomView | null = null; last: StateMsg | null = null;
  result: Extract<ServerMsg, { t: "result" }> | null = null;
  errors: string[] = []; raw: string[] = []; closed: number | null = null; autoplay = false;
  private waiters = new Set<() => void>();
  ws: WebSocket;
  constructor(base: string, cookie: string, origin = base, token?: string) {
    this.ws = new WebSocket(`${base.replace("http", "ws")}/ws`, token ? [WS_PROTOCOL, token] : [], { headers: { cookie, origin } });
    this.ws.on("error", () => {});
    this.ws.on("close", (c) => { this.closed = c; this.poke(); });
    this.ws.on("message", (d) => {
      this.raw.push(String(d));
      const m = JSON.parse(String(d)) as ServerMsg;
      if (m.t === "hello") this.id = m.id;
      if (m.t === "room") this.room = m.room;
      if (m.t === "state") this.last = m;
      if (m.t === "error") this.errors.push(m.code);
      if (m.t === "result") this.result = m;
      if (this.autoplay && m.t === "state") this.move();
      this.poke();
    });
  }
  private poke() { for (const w of this.waiters) w(); }
  get seat() { return this.room?.seats.findIndex((s) => s.id === this.id) ?? -1; }
  send(m: ClientMsg) { this.ws.send(JSON.stringify(m)); }
  move() { if (this.last && actor(this.last.state) === this.seat) this.send({ t: "act", v: this.last.v, a: decide(this.last.state, "medium") }); }
  play() { this.autoplay = true; this.move(); }
  until(ok: () => boolean, what: string, ms = 20_000): Promise<void> {
    if (ok()) return Promise.resolve();
    return new Promise((res, rej) => {
      const done = () => { if (!ok()) return; clearTimeout(t); this.waiters.delete(done); res(); };
      const t = setTimeout(() => { this.waiters.delete(done); rej(new Error(`hết giờ chờ: ${what}`)); }, ms);
      this.waiters.add(done);
    });
  }
}
export async function join(base: string, name: string): Promise<Client & { cookie: string }> {
  const cookie = await guest(base, name);
  const c = Object.assign(new Client(base, cookie), { cookie });
  await c.until(() => !!c.id, "hello");
  return c;
}
/** Hai người vào cùng phòng và bắt đầu ván. */
export async function table(base: string, rules = RULES) {
  const a = await join(base, "An"), b = await join(base, "Bình");
  a.send({ t: "create", rules });
  await a.until(() => !!a.room, "tạo phòng");
  b.send({ t: "join", code: a.room!.code.toLowerCase() });
  await a.until(() => a.room!.seats.length === 2, "đủ hai người");
  a.send({ t: "start" });
  await Promise.all([a, b].map((c) => c.until(() => !!c.last && c.room?.status === "playing", "bắt đầu")));
  return { a, b };
}
