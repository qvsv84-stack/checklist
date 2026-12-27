/** Kết nối tới server, dùng chung cho mọi game: phiên đăng nhập, API, và WebSocket tự nối lại. */
import { CLOSE_REPLACED, WS_PROTOCOL, addChat, type ClientMsg, type RoomView, type ServerMsg } from "@ctp/protocol";
import { useCallback, useEffect, useState, useSyncExternalStore } from "react";

export type NetState<R, B> = {
  link: "off" | "connecting" | "on" | "lost" | "replaced";
  /** Mã của chính mình. */
  id: string; room: RoomView<R, B> | null; started: boolean;
  queue: { mode: string; size: number; since: number } | null; deadline: number; pending: boolean;
  /** `nextAt` là lúc ván kế tự bắt đầu, null khi phòng không tự chơi tiếp. */
  result: { matchId: string; deltas: Record<string, number>; nextAt: number | null } | null;
};
const EMPTY: NetState<never, never> = { link: "off", id: "", room: null, started: false, queue: null, deadline: 0, pending: false, result: null };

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

export class Link<R, B, A, S, E> {
  state: NetState<R, B> = EMPTY;
  onRooms: (rooms: Extract<ServerMsg<R, B, S, E>, { t: "rooms" }>["rooms"]) => void = () => {};
  private path: string;
  constructor(path: string) { this.path = path; }
  onError: (code: string) => void = () => {};
  private ws: WebSocket | null = null;
  private listeners = new Set<() => void>();
  private updates = new Set<(u: { state: S; events: E[] }) => void>();
  private game: S | null = null;
  private v = 0;
  private tries = 0;
  private retry: ReturnType<typeof setTimeout> | undefined;
  private beat: ReturnType<typeof setInterval> | undefined;
  private heard = 0;

  subscribe = (cb: () => void) => { this.listeners.add(cb); return () => { this.listeners.delete(cb); }; };
  snapshot = () => this.state;
  private patch(p: Partial<NetState<R, B>>) { this.state = { ...this.state, ...p }; for (const l of this.listeners) l(); }

  connect(): void {
    if (this.ws) return;
    clearTimeout(this.retry);
    this.patch({ link: this.tries ? "lost" : "connecting" });
    const ws = new WebSocket(`${location.protocol === "https:" ? "wss" : "ws"}://${location.host}${this.path}`, session ? [WS_PROTOCOL, session] : []);
    this.ws = ws;
    this.heard = Date.now();
    clearInterval(this.beat);
    // Mạng di động hay "chết lặng": không thấy tin gì trong 12 giây thì tự nối lại.
    this.beat = setInterval(() => {
      if (Date.now() - this.heard > 12_000) return this.drop(ws);
      if (ws.readyState === WebSocket.OPEN) ws.send('{"t":"ping"}');
    }, 4000);
    ws.onmessage = (e) => { if (this.ws !== ws) return; this.heard = Date.now(); this.receive(JSON.parse(String(e.data)) as ServerMsg<R, B, S, E>); };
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
  send(m: ClientMsg<R, A>): boolean {
    if (this.ws?.readyState !== WebSocket.OPEN) { this.onError("lost"); return false; }
    this.ws.send(JSON.stringify(m));
    return true;
  }
  private receive(m: ServerMsg<R, B, S, E>) {
    switch (m.t) {
      case "hello": this.tries = 0; this.patch({ link: "on", id: m.id }); break;
      case "room":
        if (m.why && m.why !== "left") this.onError(m.why);
        if (!m.room || m.room.status === "waiting") { this.game = null; this.patch({ room: m.room, started: false, result: null, pending: false }); }
        else this.patch({ room: m.room });
        break;
      case "state":
        this.game = m.state; this.v = m.v;
        // Nước số 0 là ván mới, nên kết quả đang giữ là của ván trước.
        this.patch({ started: true, pending: false, deadline: Date.now() + m.left, ...(m.v === 0 && { result: null }) });
        for (const u of this.updates) u(m);
        break;
      case "chat": if (this.state.room) this.patch({ room: { ...this.state.room, chat: addChat(this.state.room.chat, m.line) } }); break;
      case "queue": this.patch({ queue: m.mode ? { mode: m.mode, size: m.size, since: this.state.queue?.since ?? Date.now() } : null }); break;
      case "rooms": this.onRooms(m.rooms); break;
      case "result": this.patch({ result: { matchId: m.matchId, deltas: m.deltas, nextAt: m.next === null ? null : Date.now() + m.next } }); break;
      case "error": this.patch({ pending: false }); this.onError(m.code); break;
      case "pong": break;
    }
  }
  current = (): S | null => this.game;
  onUpdate = (cb: (u: { state: S; events: E[] }) => void) => { this.updates.add(cb); return () => { this.updates.delete(cb); }; };
  /** Gửi một nước đi. Đang chờ server trả lời nước trước thì bỏ qua, để bấm hai lần không thành hai nước. */
  act = (a: A): void => { if (!this.state.pending && this.send({ t: "act", v: this.v, a })) this.patch({ pending: true }); };
}
export const useLink = <R, B, A, S, E>(link: Link<R, B, A, S, E>): NetState<R, B> => useSyncExternalStore(link.subscribe, link.snapshot);
