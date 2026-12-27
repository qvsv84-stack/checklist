import type { Action, Mode, PublicState } from "@ctp/engine";
import { CLOSE_REPLACED, WS_PROTOCOL, addChat, type ClientMsg, type RoomView, type ServerMsg } from "@ctp/protocol";
import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import type { Session, Update } from "./session.ts";

export type NetState = {
  link: "off" | "connecting" | "on" | "lost" | "replaced";
  /** Mã của chính mình. */
  id: string; room: RoomView | null; started: boolean;
  queue: { mode: Mode; size: number; since: number } | null; deadline: number; pending: boolean;
  result: { matchId: string; deltas: Record<string, number> } | null;
};
const EMPTY: NetState = { link: "off", id: "", room: null, started: false, queue: null, deadline: 0, pending: false, result: null };

/** Phiên khi chạy trong app, nơi trình duyệt chặn cookie. Chỉ giữ trong bộ nhớ. */
let session: string | null = null;
export const setSession = (token: string): void => { session = token; };

export async function api<T>(path: string, body?: unknown): Promise<T> {
  const headers: Record<string, string> = session ? { authorization: `Bearer ${session}` } : {};
  const r = await fetch(path, body === undefined ? { headers } : { method: "POST", headers: { ...headers, "content-type": "application/json" }, body: JSON.stringify(body) });
  if (!r.ok) throw new Error(((await r.json().catch(() => ({}))) as { error?: string }).error ?? "other");
  return (await r.json()) as T;
}

/** Tải dữ liệu khi mở trang; `path` null thì không tải. */
export function useFetch<T>(path: string | null) {
  const [data, setData] = useState<T | null>(null);
  const [failed, setFailed] = useState(false);
  const run = useCallback(() => { setFailed(false); if (path) api<T>(path).then(setData, () => setFailed(true)); }, [path]);
  useEffect(run, [run]);
  return { data, failed, run };
}

class Net {
  state = EMPTY;
  onError: (code: string) => void = () => {};
  private ws: WebSocket | null = null;
  private listeners = new Set<() => void>();
  private updates = new Set<(u: Update) => void>();
  private game: PublicState | null = null;
  private v = 0;
  private tries = 0;
  private retry: ReturnType<typeof setTimeout> | undefined;
  private beat: ReturnType<typeof setInterval> | undefined;
  private heard = 0;

  subscribe = (cb: () => void) => { this.listeners.add(cb); return () => { this.listeners.delete(cb); }; };
  snapshot = () => this.state;
  private patch(p: Partial<NetState>) { this.state = { ...this.state, ...p }; for (const l of this.listeners) l(); }

  connect(): void {
    if (this.ws) return;
    clearTimeout(this.retry);
    this.patch({ link: this.tries ? "lost" : "connecting" });
    const ws = new WebSocket(`${location.protocol === "https:" ? "wss" : "ws"}://${location.host}/ws`, session ? [WS_PROTOCOL, session] : []);
    this.ws = ws;
    this.heard = Date.now();
    clearInterval(this.beat);
    // Mạng di động hay "chết lặng": không thấy tin gì trong 12 giây thì tự nối lại.
    this.beat = setInterval(() => {
      if (Date.now() - this.heard > 12_000) return this.drop(ws);
      if (ws.readyState === WebSocket.OPEN) ws.send('{"t":"ping"}');
    }, 4000);
    ws.onmessage = (e) => { if (this.ws !== ws) return; this.heard = Date.now(); this.receive(JSON.parse(String(e.data)) as ServerMsg); };
    ws.onclose = (e) => {
      if (this.ws !== ws) return;
      if (e.code === CLOSE_REPLACED) { this.close(); this.patch({ ...EMPTY, link: "replaced" }); this.onError("replaced"); return; }
      this.drop(ws);
    };
  }
  private drop(ws: WebSocket) {
    if (this.ws !== ws) return;
    this.ws = null;
    clearInterval(this.beat);
    try { ws.close(); } catch { /* đã đóng */ }
    this.tries++;
    this.patch({ link: "lost", pending: false, queue: null });
    this.retry = setTimeout(() => this.connect(), Math.min(8000, 400 * 2 ** Math.min(this.tries, 5)) * (0.6 + Math.random() * 0.6));
  }
  /** Nối lại ngay; server thấy người chơi trở lại thì trả quyền điều khiển từ máy. */
  connectAgain(): void {
    const ws = this.ws;
    this.ws = null;
    ws?.close();
    this.connect();
  }
  close(): void {
    clearTimeout(this.retry); clearInterval(this.beat);
    const ws = this.ws;
    this.ws = null; this.tries = 0; this.game = null;
    ws?.close();
    this.patch(EMPTY);
  }
  send(m: ClientMsg): boolean {
    if (this.ws?.readyState !== WebSocket.OPEN) { this.onError("lost"); return false; }
    this.ws.send(JSON.stringify(m));
    return true;
  }
  private receive(m: ServerMsg) {
    switch (m.t) {
      case "hello": this.tries = 0; this.patch({ link: "on", id: m.id }); break;
      case "room":
        if (m.why === "kicked") this.onError("kicked");
        if (!m.room || m.room.status === "waiting") { this.game = null; this.patch({ room: m.room, started: false, result: null, pending: false }); }
        else this.patch({ room: m.room });
        break;
      case "state":
        this.game = m.state; this.v = m.v;
        this.patch({ started: true, pending: false, deadline: Date.now() + m.left });
        for (const u of this.updates) u(m);
        break;
      case "chat": if (this.state.room) this.patch({ room: { ...this.state.room, chat: addChat(this.state.room.chat, m.line) } }); break;
      case "queue": this.patch({ queue: m.mode && { mode: m.mode, size: m.size, since: this.state.queue?.since ?? Date.now() } }); break;
      case "result": this.patch({ result: { matchId: m.matchId, deltas: m.deltas } }); break;
      case "error": this.patch({ pending: false }); this.onError(m.code); break;
      case "pong": break;
    }
  }
  /** Ghế của mình được tính lúc tạo; thứ tự ghế không đổi trong ván. */
  session(): Session {
    const me = this.state.room!.seats.findIndex((s) => s.id === this.state.id);
    return {
      me,
      current: () => this.game!,
      subscribe: (cb) => { this.updates.add(cb); return () => { this.updates.delete(cb); }; },
      send: (a: Action) => { if (!this.state.pending && this.send({ t: "act", v: this.v, a })) this.patch({ pending: true }); },
    };
  }
}
export const net = new Net();
export const useNet = (): NetState => useSyncExternalStore(net.subscribe, net.snapshot);
