import {
  BOARD, JAIL_FEE, MAX_TRADES, STATION_RENT, actor, canTradeTile, groupOf, hasSet, houseCost, landRent, liquidity, minBid, mortgageValue, netWorth, ownedBy, price, redeemCost, rentFor, whyNot,
  type Action, type PublicState,
} from "@ctp/engine";
import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { Board, Dice } from "./Board.tsx";
import { net } from "./net.ts";
import { usePrefs } from "./prefs.ts";
import type { SeatInfo, Session } from "./session.ts";
import { describe, useStage } from "./stage.ts";
import { Tutorial } from "./Tutorial.tsx";
import { Btn, COLORS, Cat, Icon, Sheet } from "./ui.tsx";

type Open = { k: "tile"; i: number } | { k: "assets" | "trade" | "chat" | "quit" } | null;
export type GameProps = {
  session: Session; seats: SeatInfo[]; tutorial?: boolean; onQuit: () => void; onSettings: () => void;
  footer?: ReactNode; result?: (s: PublicState) => ReactNode;
};

export function Game({ session, seats, tutorial, onQuit, onSettings, footer, result }: GameProps) {
  const prefs = usePrefs(), { t, m } = prefs;
  const stage = useStage(session, prefs);
  const online = useSyncExternalStore(net.subscribe, net.snapshot);
  const [open, setOpen] = useState<Open>(null);
  const [hideEnd, setHideEnd] = useState(false);
  const { state, busy } = stage, me = session.me;
  const names = useMemo(() => state.players.map((p, i) => (i === me && session.kind === "local" ? t.you : p.name)), [state.players, me, session, t]);
  const who = actor(state), mine = who !== null && who === me && !busy && !(session.kind === "online" && online.pending);
  const isOnline = session.kind === "online";

  useEffect(() => { if (!busy) session.idle?.(); }, [busy, state, session]);
  useEffect(() => { document.title = mine ? `● ${t.yourTurn}` : t.title; return () => { document.title = t.title; }; }, [mine, t]);
  // Bảng đang mở có thể không còn hợp lệ khi đến lượt người khác.
  useEffect(() => { if (!mine) setOpen((o) => (o?.k === "trade" ? null : o)); }, [mine]);
  useEffect(() => { if (state.phase !== "over") setHideEnd(false); }, [state.phase]);

  const send = (a: Action) => { if (mine) session.send(a); };
  const lines = stage.log.map(({ key, e }) => ({ key, text: describe(e, names, t, m) })).filter((l) => l.text);
  const actorName = who === null ? "" : names[who]!;
  const highlight = state.auction?.tile ?? (state.phase === "buy" && !busy ? state.players[state.turn]!.pos : null);
  const chat = online.room?.chat ?? [];

  return (
    <div className={`game ${prefs.fast ? "fast" : ""}`}>
      <header className="bar">
        <button type="button" className="x" aria-label={t.quit} onClick={() => (session.kind === "replay" || state.phase === "over" ? onQuit() : setOpen({ k: "quit" }))}><Icon n="back" /></button>
        <b>{t.round(state.round, state.rules.maxRounds)}</b>
        {state.pot > 0 && <span className="potline">{t.pot(m(state.pot))}</span>}
        <span className="grow" />
        {isOnline && <ChatButton count={chat.length} open={open?.k === "chat"} onOpen={() => setOpen({ k: "chat" })} />}
        <button type="button" className="x" aria-label={t.settings} onClick={onSettings}><Icon n="gear" /></button>
      </header>
      {isOnline && online.link !== "on" && <p className="netbar" role="status">{t.offline}</p>}

      <ul className="players" aria-label={t.players}>
        {state.players.map((p, i) => (
          <li key={p.id} className={`${who === i ? "now" : ""} ${p.bankrupt ? "out" : ""}`} style={{ "--own": COLORS[i] } as React.CSSProperties}>
            <Cat p={i} />
            <span><b>{names[i]}</b>
              <small>{p.bankrupt ? t.out : seats[i]?.auto ? t.autoTag : isOnline && !seats[i]?.online ? t.away : seats[i]?.bot ? t.levels[seats[i]!.bot!] : p.jail ? t.inJail : `${t.worth} ${m(netWorth(state, i))}`}</small></span>
            <strong>{m(stage.cash[i]!)}</strong>
            {who === i && isOnline && state.phase !== "over" && <Timer deadline={online.deadline} total={state.rules.turnSeconds} />}
          </li>))}
      </ul>

      <div className="table">
        <Board stage={stage} names={names} highlight={highlight} onTile={(i) => setOpen({ k: "tile", i })}>
          {stage.card
            ? <div className="chance-card" role="status"><Cat p={stage.card.p} /><b>{t.chance}</b><p>{t.cards[stage.card.id]}</p></div>
            : <><p className="turnline">{state.phase === "over" ? t.ev.over : who === me ? t.yourTurn : t.turnOf(names[state.turn]!)}</p>
              <Dice d={stage.dice} rolling={stage.rolling} />
              <p className="last">{lines.at(-1)?.text ?? t.tapTile}</p></>}
          {tutorial && <Tutorial stage={stage} mine={mine} sheetOpen={open !== null} onHome={onQuit} />}
        </Board>
      </div>

      <section className="dock" aria-label={t.yourTurn}>
        {footer ?? (seats[me ?? -1]?.auto
          ? <div className="prompt"><p>{t.autoOn}</p><Btn kind="main" onClick={() => net.connectAgain()}>{t.imBack}</Btn></div>
          : mine ? <Actions s={state} me={me!} names={names} send={send} open={setOpen} />
            : <div className="prompt idle"><p>{state.phase === "over" ? t.ev.over : busy ? lines.at(-1)?.text : seats[who ?? -1]?.bot ? t.thinking(actorName) : t.waiting(actorName)}</p>
              {me !== null && <div className="row"><Btn icon="deed" onClick={() => setOpen({ k: "assets" })}>{t.assets}</Btn></div>}</div>)}
      </section>

      <section className="log" aria-label={t.log}>
        <h2>{t.log}</h2>
        <ol aria-live="polite">{lines.slice(-30).reverse().map((l) => <li key={l.key}>{l.text}</li>)}</ol>
      </section>

      {open?.k === "tile" && <TileSheet i={open.i} s={state} me={me} names={names} can={mine} send={send} onClose={() => setOpen(null)} />}
      {open?.k === "assets" && me !== null && <Assets s={state} me={me} can={mine} send={send} onClose={() => setOpen(null)} />}
      {open?.k === "trade" && me !== null && <Trade s={state} me={me} names={names} onClose={() => setOpen(null)} send={(a) => { send(a); setOpen(null); }} />}
      {open?.k === "chat" && <Chat onClose={() => setOpen(null)} />}
      {open?.k === "quit" && (
        <Sheet title={t.quit} onClose={() => setOpen(null)}>
          <p>{isOnline ? t.quitOnline : t.quitLocal}</p>
          <div className="row"><Btn onClick={() => setOpen(null)}>{t.cancel}</Btn><Btn kind="danger" onClick={onQuit}>{t.quitOk}</Btn></div>
        </Sheet>)}
      {state.phase === "over" && !busy && !hideEnd && result && <End s={state} me={me} names={names} onClose={() => setHideEnd(true)}>{result(state)}</End>}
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

function Actions({ s, me, names, send, open }: { s: PublicState; me: number; names: string[]; send: (a: Action) => void; open: (o: Open) => void }) {
  const { t, m } = usePrefs();
  const p = s.players[me]!;
  const manage = (
    <div className="row">
      <Btn icon="deed" data-tut="assets" onClick={() => open({ k: "assets" })}>{t.assets}</Btn>
      {(s.phase === "roll" || s.phase === "manage") && <Btn icon="swap" onClick={() => open({ k: "trade" })}>{t.trade}</Btn>}
    </div>);
  if (s.trade) {
    const o = s.trade;
    return (
      <div className="prompt"><h3>{t.offerFrom(names[o.from]!)}</h3>
        <div className="deal"><div><small>{t.theyGive}</small><Goods tiles={o.give} cash={o.giveCash} /></div><div><small>{t.theyGet}</small><Goods tiles={o.get} cash={o.getCash} /></div></div>
        <div className="row"><Btn kind="main" onClick={() => send({ t: "accept" })}>{t.accept}</Btn><Btn onClick={() => send({ t: "reject" })}>{t.reject}</Btn></div>
      </div>);
  }
  if (s.auction) {
    const a = s.auction, min = minBid(s);
    const bids = [min, min + 20, min + 50].filter((b) => b <= p.cash);
    return (
      <div className="prompt"><h3>{t.auction}: {t.tiles[BOARD[a.tile]!.id]} <small>({m(price(a.tile))})</small></h3>
        <p>{a.bidder === null ? t.noBid : t.topBid(names[a.bidder]!, m(a.bid))}</p>
        <div className="row">{bids.map((b, i) => <Btn key={b} kind={i ? "plain" : "main"} onClick={() => send({ t: "bid", amount: b })}>{t.bid(m(b))}</Btn>)}<Btn kind="ghost" onClick={() => send({ t: "pass" })}>{t.passBid}</Btn></div>
      </div>);
  }
  if (s.debt) {
    const d = s.debt, hopeless = liquidity(s, me) < d.amount;
    return (
      <div className="prompt"><h3>{t.debt}</h3><p>{hopeless ? t.debtNoWay : t.debtText(m(d.amount), m(p.cash))}</p>
        <div className="row">{hopeless
          ? <Btn kind="danger" onClick={() => send({ t: "bankrupt" })}>{t.bankrupt}</Btn>
          : <><Btn kind="main" disabled={p.cash < d.amount} onClick={() => send({ t: "payDebt" })}>{t.payDebt(m(d.amount))}</Btn><Btn icon="deed" onClick={() => open({ k: "assets" })}>{t.assets}</Btn></>}</div>
      </div>);
  }
  if (s.phase === "buy") {
    const cost = price(p.pos), poor = p.cash < cost;
    return (
      <div className="prompt"><h3>{t.tiles[BOARD[p.pos]!.id]}</h3>{poor && <p>{t.noCash}</p>}
        <Btn kind="main" className="big" data-tut="buy" disabled={poor} onClick={() => send({ t: "buy" })}>{t.buy(m(cost))}</Btn>
        <div className="row"><Btn onClick={() => send({ t: "decline" })}>{s.rules.auction ? t.declineAuction : t.decline}</Btn><Btn icon="deed" onClick={() => open({ k: "assets" })}>{t.assets}</Btn></div>
      </div>);
  }
  if (s.phase === "roll") return (
    <div className="prompt">
      {p.jail > 0 && <><h3>{t.jailTitle}</h3><p>{t.jailText(p.jail)}</p></>}
      <Btn kind="main" className="big" data-tut="roll" onClick={() => send({ t: "roll" })}>{p.jail ? t.rollJail : s.doubles ? t.rollAgain : t.roll}</Btn>
      {p.jail > 0 && <div className="row"><Btn disabled={p.cash < JAIL_FEE} onClick={() => send({ t: "payJail" })}>{t.payJail(m(JAIL_FEE))}</Btn>{p.passes > 0 && <Btn onClick={() => send({ t: "usePass" })}>{t.usePass}</Btn>}</div>}
      {manage}
    </div>);
  return <div className="prompt"><Btn kind="main" className="big" data-tut="end" onClick={() => send({ t: "end" })}>{s.doubles && !p.jail ? t.rollAgain : t.end}</Btn>{manage}</div>;
}

function Goods({ tiles, cash }: { tiles: number[]; cash: number }) {
  const { t, m } = usePrefs();
  return <ul className="goods">{tiles.map((i) => <li key={i} className={`g-${groupOf(i) ?? "S"}`}>{t.tiles[BOARD[i]!.id]}</li>)}{cash > 0 && <li className="cash">{m(cash)}</li>}{!tiles.length && !cash && <li className="cash">{t.nothing}</li>}</ul>;
}

function Manage({ i, s, me, can, send }: { i: number; s: PublicState; me: number; can: boolean; send: (a: Action) => void }) {
  const { t, m } = usePrefs();
  const d = s.deeds[i]!, land = groupOf(i) !== null;
  const acts = [
    ...(land && d.level < 5 ? [{ a: { t: "build", tile: i } as const, label: t.build(m(houseCost(i))) }] : []),
    ...(d.level ? [{ a: { t: "sell", tile: i } as const, label: t.sell(m(houseCost(i) / 2)) }] : []),
    d.mortgaged ? { a: { t: "redeem", tile: i } as const, label: t.redeem(m(redeemCost(i))) } : { a: { t: "mortgage", tile: i } as const, label: t.mortgage(m(mortgageValue(i))) },
  ];
  const whys = acts.map(({ a }) => (can ? whyNot(s, me, a) : null));
  return (
    <div className="manage"><div className="row">{acts.map(({ a, label }, k) => <Btn key={a.t} data-tut={a.t === "build" ? `build-${i}` : undefined} disabled={!can || !!whys[k]} onClick={() => send(a)}>{label}</Btn>)}</div>
      {whys[0] && <small>{t.err[whys[0]]}</small>}</div>);
}

function TileSheet({ i, s, me, names, can, send, onClose }: { i: number; s: PublicState; me: number | null; names: string[]; can: boolean; send: (a: Action) => void; onClose: () => void }) {
  const { t, m } = usePrefs();
  const tile = BOARD[i]!, d = s.deeds[i], g = groupOf(i);
  const now = d && d.owner !== null ? rentFor(s, i) : -1;
  const rows: [string, number][] = g
    ? [[t.rentBase, landRent(i, 0)], [t.rentSet, landRent(i, 0) * 2], ...[1, 2, 3, 4].map((l): [string, number] => [t.houses(l), landRent(i, l)]), [t.resort, landRent(i, 5)]]
    : tile.kind === "station" ? [1, 2, 3, 4].map((n) => [t.stations(n), STATION_RENT[n as 1 | 2 | 3 | 4]]) : [];
  return (
    <Sheet title={t.tiles[tile.id]!} onClose={onClose}>
      {!d ? <p>{t.tileInfo[tile.id]}</p> : <>
        <div className={`deed-head ${g ? `g-${g}` : "g-S"}`}><span>{d.owner === null ? t.unowned : <><Cat p={d.owner} /> {names[d.owner]}</>}</span><b>{m(price(i))}</b></div>
        {d.mortgaged && <p className="warn">{t.mortgaged}</p>}
        <table><caption>{t.rent}</caption><tbody>{rows.map(([k, v]) => <tr key={k} className={v === now ? "cur" : ""}><th scope="row">{k}</th><td>{m(v)}</td></tr>)}</tbody></table>
        <dl>{g && <div><dt>{t.houseCost}</dt><dd>{m(houseCost(i))}</dd></div>}<div><dt>{t.mortgageVal}</dt><dd>{m(mortgageValue(i))}</dd></div></dl>
        {me !== null && d.owner === me && <Manage {...{ i, s, me, can, send }} />}
      </>}
    </Sheet>);
}

function Assets({ s, me, can, send, onClose }: { s: PublicState; me: number; can: boolean; send: (a: Action) => void; onClose: () => void }) {
  const { t, m } = usePrefs();
  const tiles = ownedBy(s, me);
  return (
    <Sheet title={t.assets} onClose={onClose} wide>
      <p className="sum"><span>{t.cash} <b>{m(s.players[me]!.cash)}</b></span><span>{t.worth} <b>{m(netWorth(s, me))}</b></span></p>
      {!tiles.length && <p>{t.noAssets}</p>}
      <ul className="assets">{tiles.map((i) => {
        const d = s.deeds[i]!;
        return <li key={i} className={`g-${groupOf(i) ?? "S"} ${hasSet(s, me, i) ? "set" : ""}`}>
          <div><b>{t.tiles[BOARD[i]!.id]}</b><small>{d.mortgaged ? t.mortgaged : `${t.rent} ${m(rentFor(s, i))}`}{d.level ? ` · ${d.level === 5 ? t.resort : t.houses(d.level)}` : ""}</small></div>
          <Manage {...{ i, s, me, can, send }} /></li>;
      })}</ul>
    </Sheet>);
}

function Trade({ s, me, names, send, onClose }: { s: PublicState; me: number; names: string[]; send: (a: Action) => void; onClose: () => void }) {
  const { t, m } = usePrefs();
  const others = s.players.flatMap((p, i) => (i === me || p.bankrupt ? [] : [i]));
  const [to, setTo] = useState(others[0]!);
  const [pick, setPick] = useState<number[]>([]);
  const [cash, setCash] = useState(0);
  const spent = s.tradesThisTurn >= MAX_TRADES;
  const list = (p: number) => ownedBy(s, p).filter((i) => canTradeTile(s, i));
  const toggle = (i: number) => setPick((x) => (x.includes(i) ? x.filter((k) => k !== i) : [...x, i]));
  const mine = pick.filter((i) => s.deeds[i]!.owner === me), theirs = pick.filter((i) => s.deeds[i]!.owner === to);
  const col = (p: number, title: string) => (
    <fieldset><legend>{title}</legend>{list(p).map((i) => (
      <label key={i} className={`pick g-${groupOf(i) ?? "S"}`}><input type="checkbox" checked={pick.includes(i)} onChange={() => toggle(i)} /><span>{t.tiles[BOARD[i]!.id]}</span><small>{m(price(i))}</small></label>))}
      {!list(p).length && <small>{t.nothing}</small>}</fieldset>);
  const lo = -s.players[to]!.cash, hi = s.players[me]!.cash;
  return (
    <Sheet title={t.trade} onClose={onClose} wide>
      <div className="row tabs" role="group" aria-label={t.tradeWith}>{others.map((i) => <button key={i} type="button" aria-pressed={to === i} onClick={() => { setTo(i); setPick(mine); setCash(0); }}><Cat p={i} />{names[i]}</button>)}</div>
      <div className="cols">{col(me, t.youGive)}{col(to, t.youGet)}</div>
      <label className="slider"><span>{t.cash}: <b>{cash > 0 ? `${t.youGive} ${m(cash)}` : cash < 0 ? `${t.youGet} ${m(-cash)}` : m(0)}</b></span>
        <input type="range" min={Math.ceil(lo / 10) * 10} max={Math.floor(hi / 10) * 10} step={10} value={cash} onChange={(e) => setCash(Number(e.target.value))} /></label>
      <small>{spent ? t.tradeLimit : t.tradeHint}</small>
      <Btn kind="main" className="big" disabled={spent || !pick.length} onClick={() => send({ t: "propose", to, give: mine, get: theirs, giveCash: Math.max(0, cash), getCash: Math.max(0, -cash) })}>{t.offer}</Btn>
    </Sheet>);
}

function ChatButton({ count, open, onOpen }: { count: number; open: boolean; onOpen: () => void }) {
  const { t } = usePrefs();
  const [seen, setSeen] = useState(count);
  useEffect(() => { if (open) setSeen(count); }, [open, count]);
  return <button type="button" className={`x ${count > seen ? "unread" : ""}`} aria-label={t.chat} onClick={onOpen}><Icon n="chat" /></button>;
}
export function Chat({ onClose }: { onClose?: () => void }) {
  const { t } = usePrefs();
  const { room } = useSyncExternalStore(net.subscribe, net.snapshot);
  const [text, setText] = useState("");
  const [muted, setMuted] = useState(false);
  const end = useRef<HTMLLIElement>(null);
  const n = room?.chat.length ?? 0;
  useEffect(() => { end.current?.scrollIntoView({ block: "nearest" }); }, [n]);
  const say = (s: string) => { if (s.trim() && net.send({ t: "chat", text: s })) setText(""); };
  const body = (
    <div className="chat">
      {!muted && <ol aria-live="polite">{room?.chat.map((c) => <li key={c.id} className={c.from === net.id ? "me" : ""}><b>{c.name}</b> {c.text}</li>)}<li ref={end} /></ol>}
      <div className="row quick">{t.quickChat.map((q) => <button type="button" key={q} onClick={() => say(q)}>{q}</button>)}</div>
      <form onSubmit={(e) => { e.preventDefault(); say(text); }}><input value={text} maxLength={200} placeholder={t.say} aria-label={t.say} onChange={(e) => setText(e.target.value)} /><Btn kind="main" type="submit">{t.send}</Btn></form>
      <label className="toggle"><span>{t.mute}</span><input type="checkbox" role="switch" checked={muted} onChange={(e) => setMuted(e.target.checked)} /></label>
    </div>);
  return onClose ? <Sheet title={t.chat} onClose={onClose}>{body}</Sheet> : body;
}

function End({ s, me, names, children, onClose }: { s: PublicState; me: number | null; names: string[]; children: ReactNode; onClose: () => void }) {
  const { t, m } = usePrefs();
  const r = s.ranking!, first = r[0]!;
  return (
    <Sheet title={first === me ? t.won : t.lost(names[first]!)} onClose={onClose}>
      {first === me && <div className="confetti" aria-hidden="true">{Array.from({ length: 26 }, (_, i) => <i key={i} style={{ "--i": i, left: `${(i * 37) % 100}%`, background: ["#d5301f", "#f7d154", "#2f6a4a", "#58a9c9"][i % 4] } as React.CSSProperties} />)}</div>}
      <ol className="ranking">{r.map((p, k) => <li key={p} className={p === me ? "me" : ""}><b>{t.place(k + 1)}</b><Cat p={p} /><span>{names[p]}</span><strong>{s.players[p]!.bankrupt ? t.out : m(netWorth(s, p))}</strong></li>)}</ol>
      {children}
    </Sheet>);
}
