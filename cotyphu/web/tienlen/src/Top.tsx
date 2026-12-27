import type { TopRow } from "@ctp/protocol/tienlen";
import { useFetch } from "../../src/link.ts";
import { Cat } from "./Cat.tsx";
import { xu } from "./text.ts";
import { Avatar, Btn, Coins } from "./ui.tsx";

export function Top() {
  const { data, failed, run } = useFetch<{ top: TopRow[] }>("/tienlen/api/top");
  return (
    <section className="rooms"><h1>Đại gia</h1>
      {failed ? <div className="empty"><p>Chưa tải được bảng xếp hạng.</p><Btn onClick={run}>Thử lại</Btn></div>
        : !data ? <p className="empty" role="status">Đang tải…</p>
          : !data.top.length ? <div className="empty"><span className="nap"><Cat coat="calico" mood="sleep" /></span><p>Chưa ai đánh ván tính xu nào. Rủ bạn vào bàn để mở hàng nhé.</p></div>
            : <ol className="topten">{data.top.map((r, i) => (
              <li key={i}><b className="rank">{i + 1}</b><Avatar name={r.name} src={r.avatar} frame={r.frame} /><span className="info"><b>{r.name}</b><small>Thắng {xu(r.wins)}/{xu(r.games)} ván</small></span><Coins n={r.coins} /></li>))}</ol>}
    </section>);
}
