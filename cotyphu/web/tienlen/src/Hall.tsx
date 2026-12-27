import type { BotLevel } from "@ctp/common";
import { DEFAULT_RULES, MAX_PLAYERS } from "@ctp/tienlen";
import { LIMITS } from "@ctp/protocol";
import { MIN_STAKES, type Listed } from "@ctp/protocol/tienlen";
import { useEffect, useState } from "react";
import { Face } from "./Card.tsx";
import { Cat, coatOf, type Mood } from "./Cat.tsx";
import { useMe } from "./me.ts";
import { net, useNet } from "./net.ts";
import { play } from "./sound.ts";
import { LEVELS, xu } from "./text.ts";
import { Avatar, Btn } from "./ui.tsx";

const SHOWN = [44, 33, 38, 43, 51];
function practice(level: BotLevel) {
  net.send({ t: "create", rules: DEFAULT_RULES });
  for (let i = 1; i < MAX_PLAYERS; i++) net.send({ t: "addBot", level });
  net.send({ t: "start" });
}

/** Mèo chủ nhà: vuốt thì kêu và đổi nét mặt. */
const PETTED: Mood[] = ["happy", "love", "smug", "sleep", "scared"];
function Host({ name }: { name: string }) {
  const [pets, setPets] = useState(0);
  return <button type="button" className="host" aria-label="Vuốt mèo" onClick={() => { play("meow"); setPets(pets + 1); }}><span key={pets}><Cat coat={coatOf(name)} mood={pets ? PETTED[(pets - 1) % PETTED.length] : "calm"} /></span></button>;
}

export function Hall() {
  const { user, profile } = useMe(), { link } = useNet(), off = link !== "on";
  const [rooms, setRooms] = useState<Listed[]>([]);
  const [code, setCode] = useState("");
  const [bots, setBots] = useState(false);
  useEffect(() => {
    if (off) return;
    net.onRooms = setRooms;
    const ask = () => net.send({ t: "rooms" }), h = setInterval(ask, 4000);
    ask();
    return () => { clearInterval(h); net.onRooms = () => {}; };
  }, [off]);
  const canPay = (r: Listed) => profile.coins >= r.rules.stake * MIN_STAKES;
  const now = () => {
    const open = rooms.filter(canPay).sort((a, b) => Number(a.status === "playing") - Number(b.status === "playing") || b.seats.length - a.seats.length)[0];
    net.send(open ? { t: "join", code: open.code } : { t: "create", rules: DEFAULT_RULES });
  };
  return (<>
    <section className="hero">
      <Host name={user.name} />
      <div className="fan" aria-hidden="true">{SHOWN.map((c, i) => <span key={c} style={{ "--i": i - 2 } as React.CSSProperties}><Face c={c} /></span>)}</div>
      <h1>Tiến Lên</h1>
      <Btn kind="gold" className="huge" disabled={off} onClick={now}>Chơi ngay</Btn>
      <div className="duo">
        <Btn icon="plus" disabled={off} onClick={() => net.send({ t: "create", rules: DEFAULT_RULES })}>Tạo phòng</Btn>
        <Btn icon="bot" disabled={off} aria-expanded={bots} onClick={() => setBots(!bots)}>Tập với máy</Btn>
      </div>
      {bots && <div className="duo levels"><span>Máy chơi mức:</span>{(Object.keys(LEVELS) as BotLevel[]).map((l) => <Btn key={l} disabled={off} onClick={() => practice(l)}>{LEVELS[l]}</Btn>)}</div>}
      <form className="code" onSubmit={(e) => { e.preventDefault(); net.send({ t: "join", code }); }}>
        <input value={code} aria-label="Mã phòng" placeholder="Nhập mã phòng" maxLength={LIMITS.roomCode} autoComplete="off" autoCapitalize="characters" spellCheck={false} onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ""))} />
        <Btn type="submit" disabled={off || code.length !== LIMITS.roomCode}>Vào</Btn>
      </form>
    </section>
    <section className="rooms"><h2>Bàn đang mở</h2>
      {rooms.length ? <ul>{rooms.map((r) => (
        <li key={r.code}>
          <span className="faces">{r.seats.map((s, i) => <Avatar key={i} name={s.name} src={s.avatar} frame="plain" />)}</span>
          <span className="info"><b>{r.seats.map((s) => s.name).join(", ")}</b><small>Cược {xu(r.rules.stake)} xu · {r.status === "playing" ? "đang đánh, vào chờ ván sau" : `${r.seats.length}/${MAX_PLAYERS} người`}</small></span>
          <Btn kind={canPay(r) ? "gold" : "glass"} disabled={off || !canPay(r)} aria-label={`Vào bàn ${r.code}`} onClick={() => net.send({ t: "join", code: r.code })}>{canPay(r) ? "Vào" : "Thiếu xu"}</Btn>
        </li>))}</ul>
        : <div className="empty"><span className="nap"><Cat coat="mist" mood="sleep" /></span><p>Chưa có bàn nào, mèo ngủ mất rồi. Bấm “Chơi ngay” để mở bàn, bạn bè sẽ thấy bàn của bạn ở đây.</p></div>}
    </section>
  </>);
}
