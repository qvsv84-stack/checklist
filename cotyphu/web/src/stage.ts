import { BOARD, SIZE, type GameEvent, type PublicState } from "@ctp/engine";
import { useEffect, useRef, useState } from "react";
import type { Dict } from "./i18n.ts";
import type { Session, Update } from "./session.ts";
import { play } from "./sound.ts";

export type Float = { key: number; p: number; amount: number };
export type Stage = {
  /** Trạng thái đang hiện trên màn hình; chậm hơn trạng thái thật trong lúc diễn hoạt cảnh. */
  state: PublicState; pos: number[]; cash: number[]; dice: [number, number] | null; rolling: boolean;
  floats: Float[]; card: { id: string; p: number } | null; log: { key: number; e: GameEvent }[]; busy: boolean;
};
let seq = 0;
const from = (state: PublicState): Pick<Stage, "state" | "pos" | "cash" | "dice"> => ({
  state, pos: state.players.map((p) => p.pos), cash: state.players.map((p) => p.cash), dice: state.dice,
});

/** Nhận từng nước đi, diễn lần lượt: xúc xắc, quân đi từng ô, thẻ bài, tiền bay. */
export function useStage(session: Session, opts: { calm: boolean; fast: boolean }): Stage {
  const [stage, setStage] = useState<Stage>(() => ({ ...from(session.current()), rolling: false, floats: [], card: null, log: [], busy: false }));
  const o = useRef(opts);
  o.current = opts;

  useEffect(() => {
    let alive = true, running = false;
    const queue: Update[] = [];
    const patch = (f: (s: Stage) => Partial<Stage>) => { if (alive) setStage((s) => ({ ...s, ...f(s) })); };
    patch(() => ({ ...from(session.current()), rolling: false, floats: [], card: null, busy: false }));
    const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

    const show = async (e: GameEvent, skip: boolean) => {
      const { calm, fast } = o.current, k = fast ? 0.5 : 1;
      patch((s) => ({ log: [...s.log.slice(-79), { key: ++seq, e }] }));
      switch (e.t) {
        case "dice":
          if (!skip) { play("dice"); patch(() => ({ rolling: true, dice: e.d })); await wait(calm ? 250 : 850 * k); }
          return patch(() => ({ rolling: false, dice: e.d }));
        case "move": {
          const put = (at: number) => patch((s) => ({ pos: s.pos.map((x, i) => (i === e.p ? at : x)) }));
          if (skip || calm || e.how === "jump") { put(e.to); return skip ? undefined : wait(420 * k); }
          const dir = e.how === "back" ? -1 : 1, n = (((e.to - e.from) * dir) % SIZE + SIZE) % SIZE;
          // Đoạn đường dài đi nhanh hơn để không phải chờ lâu.
          const pace = Math.min(150, 1600 / n) * k;
          for (let i = 1; i <= n && alive; i++) { put((e.from + dir * i + SIZE) % SIZE); play("step"); await wait(pace); }
          return wait(130 * k);
        }
        case "cash": {
          const add: Float[] = [{ key: ++seq, p: e.p, amount: e.amount }, ...(e.to !== undefined ? [{ key: ++seq, p: e.to, amount: -e.amount }] : [])];
          patch((s) => ({
            cash: s.cash.map((c, i) => c + (i === e.p ? e.amount : 0) - (i === e.to ? e.amount : 0)),
            floats: skip ? s.floats : [...s.floats, ...add],
          }));
          if (skip) return;
          setTimeout(() => patch((s) => ({ floats: s.floats.filter((f) => !add.includes(f)) })), 1500);
          if (e.why !== "buy" && e.why !== "auction" && e.why !== "build") play(e.amount > 0 ? "gain" : "pay");
          return wait(260 * k);
        }
        case "card":
          if (skip) return;
          play("card"); patch(() => ({ card: { id: e.card, p: e.p } }));
          await wait(Math.max(1500, 2100 * k));
          return patch(() => ({ card: null }));
        case "own": return skip ? undefined : play("buy");
        case "level": return skip ? undefined : play("build");
        case "bid": return skip ? undefined : play("bid");
        case "jail": if (!skip && e.in) play("jail"); return;
        case "bankrupt": return skip ? undefined : play("bust");
        case "turn": if (e.p === session.me) play("turn"); return;
        case "over": return play(session.me === null || e.ranking[0] === session.me ? "win" : "bust");
      }
    };
    const run = async () => {
      if (running) return;
      running = true;
      patch(() => ({ busy: true }));
      for (let u: Update | undefined; alive && (u = queue.shift());) {
        // Bị tụt lại (tab ẩn, mạng dồn gói) thì bỏ hoạt cảnh để đuổi kịp ván.
        const skip = document.hidden || queue.length > 2;
        for (const e of u.events) { if (!alive) return; await show(e, skip); }
        const { state } = u;
        patch(() => from(state));
      }
      running = false;
      patch(() => ({ busy: false }));
    };
    const off = session.subscribe((u) => { queue.push(u); void run(); });
    return () => { alive = false; off(); };
  }, [session]);
  return stage;
}

export function describe(e: GameEvent, names: string[], t: Dict, m: (n: number) => string): string | null {
  const n = (i: number) => names[i] ?? "?", tile = (i: number) => t.tiles[TILE_ID(i)] ?? "";
  switch (e.t) {
    case "dice": return t.ev.dice(n(e.p), ...e.d);
    case "own": return e.how === "auction" ? t.ev.won(n(e.p), tile(e.tile)) : t.ev.buy(n(e.p), tile(e.tile));
    case "unsold": return t.ev.unsold(tile(e.tile));
    case "cash":
      if (e.why === "buy" || e.why === "auction") return null;
      return e.amount < 0 ? t.ev.pay(n(e.p), m(-e.amount), t.why[e.why], e.to === undefined ? undefined : n(e.to)) : t.ev.get(n(e.p), m(e.amount), t.why[e.why]);
    case "level": return t.ev.level(n(e.p), tile(e.tile), e.level);
    case "mortgage": return t.ev.mort(n(e.p), tile(e.tile), e.on);
    case "card": return `${t.chance}: ${t.cards[e.card]}`;
    case "jail": return t.ev.jail(n(e.p), e.in);
    case "auction": return t.ev.auction(tile(e.tile));
    case "bid": return t.ev.bid(n(e.p), m(e.amount));
    case "offer": return t.ev.offer(n(e.p), n(e.to));
    case "answer": return t.ev.answer(n(e.p), e.ok);
    case "bankrupt": return t.ev.bankrupt(n(e.p), e.resigned);
    case "turn": return t.ev.turn(n(e.p));
    case "over": return t.ev.over;
    case "move": return null;
  }
}
const TILE_ID = (i: number): string => BOARD[i]!.id;
