import {
  BOARD, MAX_LEVEL, STATION_RENT, groupOf, hasSet, houseCost, landRent, mortgageValue, netWorth, ownedBy, price, redeemCost, rentFor, whyNot,
  type Action, type PlainTileId, type PublicState,
} from "@ctp/engine";
import { errorText } from "../i18n.ts";
import { usePrefs } from "../prefs.ts";
import { Btn, Cat, Sheet } from "../ui.tsx";

function Manage({ i, s, me, can, send }: { i: number; s: PublicState; me: number; can: boolean; send: (a: Action) => void }) {
  const { t, m } = usePrefs();
  const d = s.deeds[i]!, land = groupOf(i) !== null;
  const acts = [
    ...(land && d.level < MAX_LEVEL ? [{ a: { t: "build", tile: i } as const, label: t.build(m(houseCost(i))) }] : []),
    ...(d.level ? [{ a: { t: "sell", tile: i } as const, label: t.sell(m(houseCost(i) / 2)) }] : []),
    d.mortgaged ? { a: { t: "redeem", tile: i } as const, label: t.redeem(m(redeemCost(i))) } : { a: { t: "mortgage", tile: i } as const, label: t.mortgage(m(mortgageValue(i))) },
  ];
  const whys = acts.map(({ a }) => (can ? whyNot(s, me, a) : null));
  return (
    <div className="manage"><div className="row">{acts.map(({ a, label }, k) => <Btn key={a.t} data-tut={a.t === "build" ? `build-${i}` : undefined} disabled={!can || !!whys[k]} onClick={() => send(a)}>{label}</Btn>)}</div>
      {whys[0] && <small>{errorText(t, whys[0])}</small>}</div>);
}

export function TileSheet({ i, s, me, names, can, send, onClose }: { i: number; s: PublicState; me: number | null; names: string[]; can: boolean; send: (a: Action) => void; onClose: () => void }) {
  const { t, m } = usePrefs();
  const tile = BOARD[i]!, d = s.deeds[i], g = groupOf(i);
  const now = d && d.owner !== null ? rentFor(s, i) : -1;
  const rows: [string, number][] = g
    ? [[t.rentBase, landRent(i, 0)], [t.rentSet, landRent(i, 0) * 2], ...Array.from({ length: MAX_LEVEL }, (_, k): [string, number] => [t.houses(k + 1), landRent(i, k + 1)])]
    : tile.kind === "station" ? STATION_RENT.slice(1).map((rent, k) => [t.stations(k + 1), rent]) : [];
  return (
    <Sheet title={t.tiles[tile.id]} onClose={onClose}>
      {!d ? <p>{t.tileInfo[tile.id as PlainTileId]}</p> : <>
        <div className={`deed-head ${g ? `g-${g}` : "g-S"}`}><span>{d.owner === null ? t.unowned : <><Cat p={d.owner} /> {names[d.owner]}</>}</span><b>{m(price(i))}</b></div>
        {d.mortgaged && <p className="warn">{t.mortgaged}</p>}
        <table><caption>{t.rent}</caption><tbody>{rows.map(([k, v]) => <tr key={k} className={v === now ? "cur" : ""}><th scope="row">{k}</th><td>{m(v)}</td></tr>)}</tbody></table>
        <dl>{g && <div><dt>{t.houseCost}</dt><dd>{m(houseCost(i))}</dd></div>}<div><dt>{t.mortgageVal}</dt><dd>{m(mortgageValue(i))}</dd></div></dl>
        {me !== null && d.owner === me && <Manage {...{ i, s, me, can, send }} />}
      </>}
    </Sheet>);
}

export function Assets({ s, me, can, send, onClose }: { s: PublicState; me: number; can: boolean; send: (a: Action) => void; onClose: () => void }) {
  const { t, m } = usePrefs();
  const tiles = ownedBy(s, me);
  return (
    <Sheet title={t.assets} onClose={onClose} wide>
      <p className="sum"><span>{t.cash} <b>{m(s.players[me]!.cash)}</b></span><span>{t.worth} <b>{m(netWorth(s, me))}</b></span></p>
      {!tiles.length && <p>{t.noAssets}</p>}
      <ul className="assets">{tiles.map((i) => {
        const d = s.deeds[i]!;
        return <li key={i} className={`g-${groupOf(i) ?? "S"} ${hasSet(s, me, i) ? "set" : ""}`}>
          <div><b>{t.tiles[BOARD[i]!.id]}</b><small>{d.mortgaged ? t.mortgaged : `${t.rent} ${m(rentFor(s, i))}`}{d.level ? ` · ${t.houses(d.level)}` : ""}</small></div>
          <Manage {...{ i, s, me, can, send }} /></li>;
      })}</ul>
    </Sheet>);
}
