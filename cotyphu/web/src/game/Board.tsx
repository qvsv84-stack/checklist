import { BOARD, MAX_LEVEL, SIZE, groupOf, hasSet, price, type Tile, type TileId } from "@ctp/engine";
import type { ReactNode } from "react";
import { usePrefs } from "../prefs.ts";
import { COLORS, Cat } from "../ui.tsx";
import type { Stage } from "./stage.ts";

const SIDE = SIZE / 4, CORNER = 1.32, SPAN = CORNER * 2 + SIDE - 1;
const SIDES = ["south", "west", "north", "east"] as const;
/** Hàng và cột (0..SIDE), đi theo chiều kim đồng hồ từ góc dưới bên phải. */
const cell = (i: number): [number, number] => {
  const k = i % SIDE;
  return ([[SIDE, SIDE - k], [SIDE - k, 0], [0, k], [k, SIDE]] as const)[Math.floor(i / SIDE)]! as [number, number];
};
const mid = (k: number): number => ((k === 0 ? CORNER / 2 : k === SIDE ? SPAN - CORNER / 2 : CORNER + k - 0.5) / SPAN) * 100;

const ART: Partial<Record<TileId | Tile["kind"], string>> = {
  start: "M5 12h12M12 6l6 6-6 6", jail: "M6 4v16M10.700 4v16M15.300 4v16M20 4v16M4 4h18M4 20h18", festival: "M12 3v3M8 6h8l2 5-2 5H8l-2-5zM12 16v5M9 21h6",
  gotojail: "M12 3l8 3v6c0 5-4 8-8 9-4-1-8-4-8-9V6zM9 9l6 6M15 9l-6 6", chance: "M8 9a4 4 0 1 1 6 3.500c-1.500 1-2 1.600-2 3M12 19v.200", tax: "M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6", station: "M7 4h10v11H7zM7 10h10M9 19l-2 2M15 19l2 2M9 15l-1 2h8l-1-2",
  sb_danang: "M12 3v6l8 5v2l-8-2v4l2 2H10l2-2v-4l-8 2v-2l8-5", cang_haiphong: "M12 4v16M8 8h8M5 13c0 4 3 7 7 7s7-3 7-7M12 4a1.500 1.500 0 1 0 0 .010",
};

export function Board({ stage, onTile, highlight, names, children }: {
  stage: Stage; onTile: (i: number) => void; highlight: number | null; names: string[]; children: ReactNode;
}) {
  const { t, m } = usePrefs();
  const { state } = stage;
  const at = stage.pos.map((pos, p) => ({ pos, p })).filter(({ p }) => !state.players[p]!.bankrupt);
  return (
    <div className="board">
      {BOARD.map((tile, i) => {
        const [r, c] = cell(i), d = state.deeds[i], g = groupOf(i), owner = d?.owner ?? null;
        const side = i % SIDE === 0 ? "corner" : SIDES[Math.floor(i / SIDE)];
        const label = [t.tiles[tile.id], price(i) ? m(price(i)) : "", owner !== null ? `${t.owner}: ${names[owner]}` : "", d?.mortgaged ? t.mortgaged : "", d?.level ? t.houses(d.level) : ""].filter(Boolean).join(", ");
        const art = ART[tile.id] ?? ART[tile.kind];
        return (
          <button key={i} type="button" aria-label={label} onClick={() => onTile(i)} data-tile={i}
            className={`tile ${side} ${tile.kind} ${g ? `g-${g}` : ""} ${highlight === i ? "hot" : ""} ${d?.mortgaged ? "mort" : ""} ${owner !== null && hasSet(state, owner, i) ? "set" : ""}`}
            style={{ gridRow: r + 1, gridColumn: c + 1, ...(owner !== null && { "--own": COLORS[owner] }) } as React.CSSProperties}>
            {g && <i className="band">{d!.level > 0 && (d!.level === MAX_LEVEL ? <em className="resort" /> : Array.from({ length: d!.level }, (_, k) => <em key={k} />))}</i>}
            {art && <svg className="art" viewBox="0 0 24 24" aria-hidden="true"><path d={art} /></svg>}
            <span className="tname">{t.tiles[tile.id]}</span>
            {price(i) > 0 && owner === null && <span className="tprice">{price(i)}</span>}
            {owner !== null && <span className="flag" />}
          </button>
        );
      })}
      <div className="centre">{children}</div>
      {at.map(({ pos, p }) => {
        const [r, c] = cell(pos), here = at.filter((x) => x.pos === pos), k = here.findIndex((x) => x.p === p), n = here.length;
        const dx = n === 1 ? 0 : (k % 2 ? 1 : -1) * 1.700, dy = n <= 2 ? 0 : (k < 2 ? -1 : 1) * 1.700;
        return (
          <div key={p} className={`token ${state.turn === p && state.phase !== "over" ? "now" : ""} ${n > 1 ? "many" : ""}`} style={{ left: `${mid(c) + dx}%`, top: `${mid(r) + dy + 0.800}%` }}>
            <Cat key={pos} p={p} />
            {stage.floats.filter((f) => f.p === p).map((f, j) => <b key={f.key} className={f.amount > 0 ? "float up" : "float down"} style={{ marginTop: `${-j * 18}px` }}>{f.amount > 0 ? "+" : "−"}{Math.abs(f.amount)}</b>)}
          </div>
        );
      })}
    </div>
  );
}

const PIPS: Record<number, number[]> = { 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };
export function Dice({ d, rolling }: { d: [number, number] | null; rolling: boolean }) {
  const v = d ?? [1, 6];
  return (
    <div className={`dice ${rolling ? "rolling" : ""}`} role="img" aria-label={d ? `${d[0]} + ${d[1]}` : ""}>
      {v.map((n, i) => (
        <div key={i} className={`cube show${n}`}>
          {[1, 2, 3, 4, 5, 6].map((f) => <div key={f} className={`face f${f}`}>{Array.from({ length: 9 }, (_, k) => <i key={k} className={PIPS[f]!.includes(k) ? "pip" : ""} />)}</div>)}
        </div>))}
    </div>
  );
}
