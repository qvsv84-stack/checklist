import { RANKS, SUITS, TWO, isRed, rankOf, suitOf, type Card } from "@ctp/tienlen";
import type { Look } from "@ctp/protocol/tienlen";
import type { CSSProperties } from "react";
import { BACKS } from "./looks.tsx";

const SUIT_NAMES = ["bích", "chuồn", "rô", "cơ"];
export const cardName = (c: Card): string => `${RANKS[rankOf(c)]} ${SUIT_NAMES[suitOf(c)]}`;
const J = 8, K = 10;

/** J, Q, K là mèo đội mũ, cài hoa, đội vương miện; lá 2 là chú heo, đúng như cách gọi trên bàn bài. */
function Portrait({ rank }: { rank: number }) {
  if (rank === TWO) return (
    <svg viewBox="0 0 40 40"><path d="M8 13L7 4l9 5zM32 13l1-9-9 5z" fill="#f58fa8" /><circle cx="20" cy="22" r="14.500" fill="#ffb3c4" /><ellipse cx="20" cy="26" rx="6.500" ry="4.800" fill="#f58fa8" /><circle cx="17.700" cy="26" r="1.400" fill="#a33b57" /><circle cx="22.300" cy="26" r="1.400" fill="#a33b57" /><circle cx="14" cy="19" r="1.900" fill="#3a1a22" /><circle cx="26" cy="19" r="1.900" fill="#3a1a22" /></svg>);
  return (
    <svg viewBox="0 -8 40 46"><path d="M6 5l9 5.400a15.500 15.500 0 0 1 10 0L34 5l-.4 14.600a14 14 0 1 1-27.200 0z" fill="currentColor" />
      <circle cx="15" cy="21" r="2.500" fill="#fffdf4" /><circle cx="25" cy="21" r="2.500" fill="#fffdf4" /><path d="M17.800 25.500h4.400L20 28z" fill="#ffb3c4" /><path d="M9 25l-6-1M9 28l-6 1M31 25l6-1M31 28l6 1" stroke="currentColor" strokeWidth="1.200" />
      {rank === J && <path d="M9 10C10 0 30 0 31 10l5 2H4z" fill="#4fb286" stroke="#1c5a41" strokeWidth="1.300" />}
      {rank === J + 1 && <g transform="translate(29 7)">{[0, 72, 144, 216, 288].map((a) => <ellipse key={a} cx="0" cy="-4.600" rx="3" ry="4" transform={`rotate(${a})`} fill="#ff9fc0" stroke="#d5568a" strokeWidth=".8" />)}<circle r="2.500" fill="#f7d154" /></g>}
      {rank === K && <path d="M9 9L7-5l7 6 6-8 6 8 7-6-2 14z" fill="#ffd85a" stroke="#a86b09" strokeWidth="1.300" strokeLinejoin="round" />}
    </svg>);
}
export function Face({ c }: { c: Card }) {
  const r = rankOf(c), rank = RANKS[r], suit = SUITS[suitOf(c)];
  return (
    <span className={`card ${isRed(c) ? "red" : "black"}`}>
      <span className="idx"><b className={rank === "10" ? "ten" : ""}>{rank}</b><i>{suit}</i></span>
      <span className="art">{(r >= J && r <= K) || r === TWO ? <Portrait rank={r} /> : <i>{suit}</i>}</span>
    </span>);
}
export const Back = ({ look, style }: { look: Look["back"]; style?: CSSProperties }) => <span className="card back" style={{ ...BACKS[look], ...style }} />;
