import { RANKS, SUITS, TWO, isRed, rankOf, suitOf, type Card } from "@ctp/tienlen";
import type { Look } from "@ctp/protocol/tienlen";
import type { CSSProperties } from "react";
import { Cat } from "./Cat.tsx";
import { BACKS } from "./looks.tsx";

const SUIT_NAMES = ["bích", "chuồn", "rô", "cơ"];
export const cardName = (c: Card): string => `${RANKS[rankOf(c)]} ${SUIT_NAMES[suitOf(c)]}`;
const J = 8, K = 10;

/** J, Q, K là mèo đội mũ nồi, cài hoa, đội vương miện; lá 2 là chú heo, đúng như cách gọi trên bàn bài. */
function Portrait({ rank, red }: { rank: number; red: boolean }) {
  if (rank === TWO) return (
    <svg viewBox="0 0 40 40"><path d="M8 13L7 4l9 5zM32 13l1-9-9 5z" fill="#f58fa8" /><circle cx="20" cy="22" r="14.500" fill="#ffc6d3" /><circle cx="10.500" cy="26" r="2.600" fill="#ff9db5" /><circle cx="29.500" cy="26" r="2.600" fill="#ff9db5" /><ellipse cx="20" cy="25" rx="5.500" ry="4" fill="#f58fa8" /><circle cx="18" cy="25" r="1.200" fill="#a33b57" /><circle cx="22" cy="25" r="1.200" fill="#a33b57" /><path d="M17 31q3 2.500 6 0" fill="none" stroke="#a33b57" strokeWidth="1.400" strokeLinecap="round" /><circle cx="13.500" cy="19" r="2" fill="#3a1a22" /><circle cx="26.500" cy="19" r="2" fill="#3a1a22" /></svg>);
  return (
    <svg viewBox="0 -10 40 48"><svg x="1" y="2" width="38" height="35"><Cat coat={red ? "tabby" : "ink"} mood={rank === J + 1 ? "happy" : rank === K ? "smug" : "calm"} /></svg>
      {rank === J && <g fill="#8a6bd1" stroke="#5a3f9e" strokeWidth="1.200"><path d="M20-3v-4" /><path d="M9 8C6-1 34-6 33 7q-12 4-24 1z" /></g>}
      {rank === J + 1 && <g transform="translate(29 7)">{[0, 72, 144, 216, 288].map((a) => <ellipse key={a} cx="0" cy="-4.600" rx="3" ry="4" transform={`rotate(${a})`} fill="#ff9fc0" stroke="#d5568a" strokeWidth=".8" />)}<circle r="2.500" fill="#f7d154" /></g>}
      {rank === K && <path d="M10 9L8-4l7 5 5-8 5 8 7-5-2 13z" fill="#ffd85a" stroke="#a86b09" strokeWidth="1.300" strokeLinejoin="round" />}
    </svg>);
}
/** Ngón chân mèo: chất của lá bài là phần đệm thịt lớn. */
const Toes = () => <svg className="toes" viewBox="0 0 40 16"><ellipse cx="5.500" cy="11" rx="3.600" ry="4.600" /><ellipse cx="14.500" cy="5.500" rx="3.600" ry="4.800" /><ellipse cx="25.500" cy="5.500" rx="3.600" ry="4.800" /><ellipse cx="34.500" cy="11" rx="3.600" ry="4.600" /></svg>;
export function Face({ c }: { c: Card }) {
  const r = rankOf(c), rank = RANKS[r], suit = SUITS[suitOf(c)];
  return (
    <span className={`card ${isRed(c) ? "red" : "black"}`}>
      <span className="idx"><b className={rank === "10" ? "ten" : ""}>{rank}</b><i>{suit}</i></span>
      <span className="art">{(r >= J && r <= K) || r === TWO ? <Portrait rank={r} red={isRed(c)} /> : <><Toes /><i>{suit}</i></>}</span>
    </span>);
}
export const Back = ({ look, style }: { look: Look["back"]; style?: CSSProperties }) => <span className="card back" style={{ ...BACKS[look], ...style }} />;
