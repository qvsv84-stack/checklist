import { BOARD, MAX_TRADES, canTradeTile, groupOf, ownedBy, price, type Action, type PublicState } from "@ctp/engine";
import { useState } from "react";
import { usePrefs } from "../prefs.ts";
import { Btn, Cat, Sheet } from "../ui.tsx";

export function Goods({ tiles, cash }: { tiles: number[]; cash: number }) {
  const { t, m } = usePrefs();
  return <ul className="goods">{tiles.map((i) => <li key={i} className={`g-${groupOf(i) ?? "S"}`}>{t.tiles[BOARD[i]!.id]}</li>)}{cash > 0 && <li className="cash">{m(cash)}</li>}{!tiles.length && !cash && <li className="cash">{t.nothing}</li>}</ul>;
}

export function Trade({ s, me, names, send, onClose }: { s: PublicState; me: number; names: string[]; send: (a: Action) => void; onClose: () => void }) {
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
