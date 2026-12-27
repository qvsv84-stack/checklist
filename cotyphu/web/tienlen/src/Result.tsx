import type { View } from "@ctp/tienlen";
import type { Room } from "@ctp/protocol/tienlen";
import { useEffect, useState } from "react";
import type { NetState } from "../../src/link.ts";
import { INSTANTS, WHYS, placeName, signed } from "./text.ts";
import { Avatar, Btn } from "./ui.tsx";

type Props = { view: View; room: Room; points: number[]; result: NetState<unknown, unknown>["result"]; onLeave: () => void };
export function Result({ view, room, points, result, onLeave }: Props) {
  const [, tick] = useState(0);
  useEffect(() => { const h = setInterval(() => tick((n) => n + 1), 500); return () => clearInterval(h); }, []);
  const ranking = view.ranking!, practice = room.seats.some((s) => s.bot);
  const notes = (p: number) => {
    const sums = new Map<string, number>();
    for (const b of view.bill) if (b.from === p || b.to === p) sums.set(WHYS[b.why], (sums.get(WHYS[b.why]) ?? 0) + (b.to === p ? b.points : -b.points));
    return [...sums].filter(([, n]) => n).map(([why, n]) => `${why} ${signed(n)}`).join(" · ");
  };
  const secs = result?.nextAt ? Math.max(0, Math.ceil((result.nextAt - Date.now()) / 1000)) : null;
  return (
    <section className="result" role="dialog" aria-label="Kết quả ván"><div>
      <h2>{view.instant ? <>{view.players[view.instant.p]!.name} tới trắng<small>{INSTANTS[view.instant.why]}</small></> : `${view.players[ranking[0]!]!.name} về nhất`}</h2>
      <ol>{ranking.map((p, i) => {
        const x = view.players[p]!, seat = room.seats.find((s) => s.id === x.id), n = practice ? points[p]! * room.rules.stake : result?.deltas[x.id];
        return (
          <li key={x.id} style={{ animationDelay: `${i * 90}ms` }}><b className="rank">{view.instant ? (i ? "" : "Thắng") : placeName(i, ranking.length)}</b><Avatar name={x.name} src={seat?.avatar ?? null} frame={seat?.look.frame ?? "plain"} />
            <span className="info"><b>{x.name}</b><small>{notes(p)}</small></span><strong className={n === undefined ? "" : n > 0 ? "up" : n < 0 ? "down" : ""}>{n === undefined ? "…" : signed(n)}</strong></li>);
      })}</ol>
      {practice && <p>Bàn tập: số trên chỉ để tham khảo, xu của bạn không đổi.</p>}
      <div className="duo"><Btn onClick={onLeave}>Rời bàn</Btn><p role="timer">{secs === null ? "Đang tính xu…" : <>Ván mới sau <b>{secs}</b> giây</>}</p></div>
    </div></section>);
}
