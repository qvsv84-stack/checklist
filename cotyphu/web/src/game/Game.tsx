import { actor, netWorth, type Action, type PublicState } from "@ctp/engine";
import type { Seat } from "@ctp/protocol";
import { useEffect, useState, type ReactNode } from "react";
import { useApp } from "../app.ts";
import { usePrefs } from "../prefs.ts";
import type { Session } from "../session.ts";
import { Btn, COLORS, Cat, Face, Icon, Sheet } from "../ui.tsx";
import { Actions } from "./Actions.tsx";
import { Board, Dice } from "./Board.tsx";
import { Assets, TileSheet } from "./Deeds.tsx";
import { describe } from "./log.ts";
import { useStage, type Stage } from "./stage.ts";
import { Trade } from "./Trade.tsx";

export type Open = { k: "tile"; i: number } | { k: "assets" | "trade" | "chat" | "quit" } | null;
/** Phần chỉ có khi chơi qua mạng. */
export type Live = {
  connected: boolean; deadline: number;
  /** Đã gửi một nước, đang chờ server trả lời. */
  pending: boolean;
  /** Lấy lại quyền điều khiển từ máy. */
  comeBack: () => void;
  chat: { count: number; panel: ReactNode };
};
export type SeatInfo = Pick<Seat, "name" | "avatar" | "bot" | "online" | "auto">;
export type CoachProps = { stage: Stage; mine: boolean; sheetOpen: boolean };
type GameProps = {
  session: Session; seats: SeatInfo[]; live?: Live; onQuit: () => void;
  /** Lời hướng dẫn hiện giữa bàn cờ. */
  coach?: (c: CoachProps) => ReactNode;
  footer?: ReactNode; result?: ReactNode;
};

export function Game({ session, seats, live, onQuit, coach, footer, result }: GameProps) {
  const prefs = usePrefs(), { t, m } = prefs, { openSettings } = useApp();
  const stage = useStage(session, prefs);
  const [open, setOpen] = useState<Open>(null);
  const [hideEnd, setHideEnd] = useState(false);
  const { state, busy } = stage, me = session.me;
  const names = seats.map((s) => s.name);
  const who = actor(state), mine = who !== null && who === me && !busy && !live?.pending;

  useEffect(() => { if (!busy) session.idle?.(); }, [busy, state, session]);
  useEffect(() => { document.title = mine ? `● ${t.yourTurn}` : t.title; return () => { document.title = t.title; }; }, [mine, t]);
  // Bảng đang mở có thể không còn hợp lệ khi đến lượt người khác.
  useEffect(() => { if (!mine) setOpen((o) => (o?.k === "trade" ? null : o)); }, [mine]);
  useEffect(() => { if (state.phase !== "over") setHideEnd(false); }, [state.phase]);

  const send = (a: Action) => { if (mine) session.send(a); };
  const lines = stage.log.map(({ key, e }) => ({ key, text: describe(e, names, t, m) })).filter((l) => l.text);
  const actorName = who === null ? "" : names[who]!;
  const highlight = state.auction?.tile ?? (state.phase === "buy" && !busy ? state.players[state.turn]!.pos : null);

  return (
    <div className={`game ${prefs.fast ? "fast" : ""}`}>
      <header className="bar">
        <button type="button" className="x" aria-label={t.quit} onClick={() => (me === null || state.phase === "over" ? onQuit() : setOpen({ k: "quit" }))}><Icon n="back" /></button>
        <b>{t.round(state.round, state.rules.maxRounds)}</b>
        {state.pot > 0 && <span className="potline">{t.pot(m(state.pot))}</span>}
        <span className="grow" />
        {live && <ChatButton count={live.chat.count} open={open?.k === "chat"} onOpen={() => setOpen({ k: "chat" })} />}
        <button type="button" className="x" aria-label={t.settings} onClick={openSettings}><Icon n="gear" /></button>
      </header>
      {live && !live.connected && <p className="netbar" role="status">{t.offline}</p>}

      <ul className="players" aria-label={t.players}>
        {state.players.map((p, i) => (
          <li key={p.id} className={`${who === i ? "now" : ""} ${p.bankrupt ? "out" : ""}`} style={{ "--own": COLORS[i] } as React.CSSProperties}>
            <Face p={i} src={seats[i]!.avatar} />
            <span><b>{names[i]}</b>
              <small>{p.bankrupt ? t.out : seats[i]!.auto ? t.autoTag : !seats[i]!.online ? t.away : p.bot ? t.levels[p.bot] : p.jail ? t.inJail : `${t.worth} ${m(netWorth(state, i))}`}</small></span>
            <strong>{m(stage.cash[i]!)}</strong>
            {who === i && live && <Timer deadline={live.deadline} total={state.rules.turnSeconds} />}
          </li>))}
      </ul>

      <div className="table">
        <Board stage={stage} names={names} highlight={highlight} onTile={(i) => setOpen({ k: "tile", i })}>
          {stage.card
            ? <div className="chance-card" role="status"><Cat p={stage.card.p} /><b>{t.chance}</b><p>{t.cards[stage.card.id]}</p></div>
            : <><p className="turnline">{state.phase === "over" ? t.ev.over : who === me ? t.yourTurn : t.turnOf(names[state.turn]!)}</p>
              <Dice d={stage.dice} rolling={stage.rolling} />
              <p className="last">{lines.at(-1)?.text ?? t.tapTile}</p></>}
          {coach?.({ stage, mine, sheetOpen: open !== null })}
        </Board>
      </div>

      <section className="dock" aria-label={t.yourTurn}>
        {footer ?? (live && seats[me ?? -1]?.auto
          ? <div className="prompt"><p>{t.autoOn}</p><Btn kind="main" onClick={() => live.comeBack()}>{t.imBack}</Btn></div>
          : mine ? <Actions s={state} me={me!} names={names} send={send} open={setOpen} />
            : <div className="prompt idle"><p>{state.phase === "over" ? t.ev.over : busy ? lines.at(-1)?.text : state.players[who ?? -1]?.bot ? t.thinking(actorName) : t.waiting(actorName)}</p>
              {me !== null && <div className="row"><Btn icon="deed" onClick={() => setOpen({ k: "assets" })}>{t.assets}</Btn></div>}</div>)}
      </section>

      <section className="log" aria-label={t.log}>
        <h2>{t.log}</h2>
        <ol aria-live="polite">{lines.slice(-30).reverse().map((l) => <li key={l.key}>{l.text}</li>)}</ol>
      </section>

      {open?.k === "tile" && <TileSheet i={open.i} s={state} me={me} names={names} can={mine} send={send} onClose={() => setOpen(null)} />}
      {open?.k === "assets" && me !== null && <Assets s={state} me={me} can={mine} send={send} onClose={() => setOpen(null)} />}
      {open?.k === "trade" && me !== null && <Trade s={state} me={me} names={names} onClose={() => setOpen(null)} send={(a) => { send(a); setOpen(null); }} />}
      {open?.k === "chat" && live && <Sheet title={t.chat} onClose={() => setOpen(null)}>{live.chat.panel}</Sheet>}
      {open?.k === "quit" && (
        <Sheet title={t.quit} onClose={() => setOpen(null)}>
          <p>{live ? t.quitOnline : t.quitLocal}</p>
          <div className="row"><Btn onClick={() => setOpen(null)}>{t.cancel}</Btn><Btn kind="danger" onClick={onQuit}>{t.quitOk}</Btn></div>
        </Sheet>)}
      {state.phase === "over" && !busy && !hideEnd && result && <End s={state} me={me} names={names} seats={seats} onClose={() => setHideEnd(true)}>{result}</End>}
    </div>
  );
}

function Timer({ deadline, total }: { deadline: number; total: number }) {
  const [left, setLeft] = useState(0);
  useEffect(() => {
    const f = () => setLeft(Math.max(0, deadline - Date.now()) / 1000);
    f();
    const h = setInterval(f, 250);
    return () => clearInterval(h);
  }, [deadline]);
  return <i className={`timer ${left < 8 ? "low" : ""}`} style={{ "--left": Math.min(1, left / total) } as React.CSSProperties} role="timer" aria-label={`${Math.ceil(left)}s`} />;
}

function ChatButton({ count, open, onOpen }: { count: number; open: boolean; onOpen: () => void }) {
  const { t } = usePrefs();
  const [seen, setSeen] = useState(count);
  useEffect(() => { if (open) setSeen(count); }, [open, count]);
  return <button type="button" className={`x ${count > seen ? "unread" : ""}`} aria-label={t.chat} onClick={onOpen}><Icon n="chat" /></button>;
}

function End({ s, me, names, seats, children, onClose }: { s: PublicState; me: number | null; names: string[]; seats: SeatInfo[]; children: ReactNode; onClose: () => void }) {
  const { t, m } = usePrefs();
  const r = s.ranking!, first = r[0]!;
  return (
    <Sheet title={first === me ? t.won : t.lost(names[first]!)} onClose={onClose}>
      {first === me && <div className="confetti" aria-hidden="true">{Array.from({ length: 26 }, (_, i) => <i key={i} style={{ "--i": i, left: `${(i * 37) % 100}%`, background: ["#d5301f", "#f7d154", "#2f6a4a", "#58a9c9"][i % 4] } as React.CSSProperties} />)}</div>}
      <ol className="ranking">{r.map((p, k) => <li key={p} className={p === me ? "me" : ""}><b>{t.place(k + 1)}</b><Face p={p} src={seats[p]!.avatar} /><span>{names[p]}</span><strong>{s.players[p]!.bankrupt ? t.out : m(netWorth(s, p))}</strong></li>)}</ol>
      {children}
    </Sheet>);
}
