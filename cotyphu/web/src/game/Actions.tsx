import { BOARD, JAIL_FEE, allowed, liquidity, minBid, price, stepOf, type Action, type PublicState } from "@ctp/engine";
import { usePrefs } from "../prefs.ts";
import { Btn } from "../ui.tsx";
import type { Open } from "./Game.tsx";
import { Goods } from "./Trade.tsx";

/** Các nút cho người đang phải quyết định. */
export function Actions({ s, me, names, send, open }: { s: PublicState; me: number; names: string[]; send: (a: Action) => void; open: (o: Open) => void }) {
  const { t, m } = usePrefs();
  const p = s.players[me]!;
  const manage = (
    <div className="row">
      <Btn icon="deed" data-tut="assets" onClick={() => open({ k: "assets" })}>{t.assets}</Btn>
      {allowed(s, "propose") && <Btn icon="swap" onClick={() => open({ k: "trade" })}>{t.trade}</Btn>}
    </div>);
  switch (stepOf(s)) {
    case "trade": {
      const o = s.trade!;
      return (
        <div className="prompt"><h3>{t.offerFrom(names[o.from]!)}</h3>
          <div className="deal"><div><small>{t.theyGive}</small><Goods tiles={o.give} cash={o.giveCash} /></div><div><small>{t.theyGet}</small><Goods tiles={o.get} cash={o.getCash} /></div></div>
          <div className="row"><Btn kind="main" onClick={() => send({ t: "accept" })}>{t.accept}</Btn><Btn onClick={() => send({ t: "reject" })}>{t.reject}</Btn></div>
        </div>);
    }
    case "auction": {
      const a = s.auction!, min = minBid(s);
      const bids = [min, min + 20, min + 50].filter((b) => b <= p.cash);
      return (
        <div className="prompt"><h3>{t.auction}: {t.tiles[BOARD[a.tile]!.id]} <small>({m(price(a.tile))})</small></h3>
          <p>{a.bidder === null ? t.noBid : t.topBid(names[a.bidder]!, m(a.bid))}</p>
          <div className="row">{bids.map((b, i) => <Btn key={b} kind={i ? "plain" : "main"} onClick={() => send({ t: "bid", amount: b })}>{t.bid(m(b))}</Btn>)}<Btn kind="ghost" onClick={() => send({ t: "pass" })}>{t.passBid}</Btn></div>
        </div>);
    }
    case "debt": {
      const d = s.debt!, hopeless = liquidity(s, me) < d.amount;
      return (
        <div className="prompt"><h3>{t.debt}</h3><p>{hopeless ? t.debtNoWay : t.debtText(m(d.amount), m(p.cash))}</p>
          <div className="row">{hopeless
            ? <Btn kind="danger" onClick={() => send({ t: "bankrupt" })}>{t.bankrupt}</Btn>
            : <><Btn kind="main" disabled={p.cash < d.amount} onClick={() => send({ t: "payDebt" })}>{t.payDebt(m(d.amount))}</Btn><Btn icon="deed" onClick={() => open({ k: "assets" })}>{t.assets}</Btn></>}</div>
        </div>);
    }
    case "buy": {
      const cost = price(p.pos), poor = p.cash < cost;
      return (
        <div className="prompt"><h3>{t.tiles[BOARD[p.pos]!.id]}</h3>{poor && <p>{t.noCash}</p>}
          <Btn kind="main" className="big" data-tut="buy" disabled={poor} onClick={() => send({ t: "buy" })}>{t.buy(m(cost))}</Btn>
          <div className="row"><Btn onClick={() => send({ t: "decline" })}>{s.rules.auction ? t.declineAuction : t.decline}</Btn><Btn icon="deed" onClick={() => open({ k: "assets" })}>{t.assets}</Btn></div>
        </div>);
    }
    case "roll": return (
      <div className="prompt">
        {p.jail > 0 && <><h3>{t.jailTitle}</h3><p>{t.jailText(p.jail)}</p></>}
        <Btn kind="main" className="big" data-tut="roll" onClick={() => send({ t: "roll" })}>{p.jail ? t.rollJail : s.doubles ? t.rollAgain : t.roll}</Btn>
        {p.jail > 0 && <div className="row"><Btn disabled={p.cash < JAIL_FEE} onClick={() => send({ t: "payJail" })}>{t.payJail(m(JAIL_FEE))}</Btn>{p.passes > 0 && <Btn onClick={() => send({ t: "usePass" })}>{t.usePass}</Btn>}</div>}
        {manage}
      </div>);
    default: return <div className="prompt"><Btn kind="main" className="big" data-tut="end" onClick={() => send({ t: "end" })}>{s.doubles && !p.jail ? t.rollAgain : t.end}</Btn>{manage}</div>;
  }
}
