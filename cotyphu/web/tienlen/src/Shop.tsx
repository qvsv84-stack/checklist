import { SHOP, SLOTS, itemOf, type ItemId, type Look, type Slot } from "@ctp/protocol/tienlen";
import { useState } from "react";
import { Burst } from "./Burst.tsx";
import { Back, Face } from "./Card.tsx";
import { FELTS } from "./looks.tsx";
import { useMe } from "./me.ts";
import { play } from "./sound.ts";
import { SLOT_NAMES, xu } from "./text.ts";
import { Avatar, Btn, Icon } from "./ui.tsx";

function Preview({ slot, item }: { slot: Slot; item: string }) {
  const { user, profile } = useMe();
  const [shows, setShows] = useState(0);
  switch (slot) {
    case "back": return <div className="show"><Back look={item as Look["back"]} /><Back look={item as Look["back"]} /></div>;
    case "felt": return <div className="show felt" style={FELTS[item as Look["felt"]]}><Face c={51} /><Back look={profile.look.back} /></div>;
    case "frame": return <div className="show"><Avatar name={user.name} src={user.avatar} frame={item as Look["frame"]} /></div>;
    case "win": return <button type="button" className="show try" onClick={() => { play("win"); setShows(shows + 1); }}>{shows > 0 && <Burst key={shows} kind={item as Look["win"]} />}<span>Bấm xem thử</span></button>;
  }
}
export function Shop() {
  const { profile, update, say } = useMe();
  const [slot, setSlot] = useState<Slot>("back");
  /** Món đang chờ bấm lần hai để mua. */
  const [asking, setAsking] = useState<ItemId | null>(null);
  const [busy, setBusy] = useState(false);
  const run = async (path: "buy" | "wear", id: ItemId) => {
    setBusy(true);
    if (path === "wear" || await update("buy", id)) {
      if (path === "buy") { play("coins"); say(`Đã mua ${itemOf(id)!.name}`); }
      await update("wear", id);
    }
    setBusy(false); setAsking(null);
  };
  return (
    <section className="shop"><h1>Shop</h1>
      <div className="tabs" role="group" aria-label="Loại vật phẩm">{SLOTS.map((s) => <button type="button" key={s} aria-pressed={s === slot} onClick={() => { play("tap"); setSlot(s); setAsking(null); }}>{SLOT_NAMES[s]}</button>)}</div>
      <ul className="goods">{Object.keys(SHOP[slot]).map((key) => {
        const { id, name, price } = itemOf(`${slot}.${key}`)!, worn = profile.look[slot] === key, owned = !price || profile.owned.includes(id), short = price - profile.coins;
        return (
          <li key={id} className={worn ? "worn" : ""}><Preview slot={slot} item={key} /><h2>{name}</h2>
            {worn ? <p className="tag">Đang dùng</p>
              : owned ? <Btn disabled={busy} aria-label={`Dùng ${name}`} onClick={() => void run("wear", id)}>Dùng</Btn>
                : short > 0 ? <Btn disabled>Thiếu {xu(short)}</Btn>
                  : asking === id ? <Btn kind="red" disabled={busy} onClick={() => void run("buy", id)}>Mua, còn {xu(-short)}</Btn>
                    : <Btn kind="gold" disabled={busy} aria-label={`Mua ${name}, ${xu(price)} xu`} onClick={() => setAsking(id)}><i className="coin" aria-hidden="true" />{xu(price)}</Btn>}
          </li>);
      })}</ul>
      <p className="note"><Icon n="gift" />Xu có từ thắng ván và quà mỗi ngày. Xu chỉ dùng trong Tiến Lên, không đổi ra điểm chấm công hay quà thật.</p>
    </section>);
}
