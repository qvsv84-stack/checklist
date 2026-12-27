/** Mèo của Tiến Lên: một khuôn mặt, nhiều màu lông và nét mặt. */
import type { ReactNode } from "react";

export type Mood = "calm" | "happy" | "love" | "smug" | "angry" | "scared" | "cry" | "sleep";
type Coat = { fur: string; ear: string; line: string; eye: string; marks?: ReactNode };
const LEFT = "M14 40L12 10Q13 4 19 8L38 21Q40 37 28 42 20 45 14 40z", RIGHT = "M86 40L88 10Q87 4 81 8L62 21Q58 38 72 43 80 45 86 40z";
const stripes = (c: string) => <path d="M50 19v12M41 21l2 9M59 21l-2 9M11 58l9 1M11 66l9-1M89 58l-9 1M89 66l-9-1" stroke={c} strokeWidth="4" strokeLinecap="round" fill="none" />;
export const COATS = {
  milk: { fur: "#fffaf5", ear: "#ffb3c9", line: "#5b1f3f", eye: "#4a2440" },
  tabby: { fur: "#ffc27d", ear: "#ff9fb0", line: "#6b3410", eye: "#4a2408", marks: stripes("#ec8f3c") },
  calico: { fur: "#fffaf5", ear: "#ffb3c9", line: "#5b2f1f", eye: "#40241a", marks: <><path d={LEFT} fill="#f6a04d" /><path d={RIGHT} fill="#6d5560" /></> },
  ink: { fur: "#5a4a66", ear: "#ff9dba", line: "#fff0f5", eye: "#ffe27a" },
  mist: { fur: "#cfd3e6", ear: "#ffb3c9", line: "#3f4266", eye: "#33365a", marks: stripes("#a5abcb") },
  latte: { fur: "#f2dcc4", ear: "#ffab9e", line: "#5f3b2c", eye: "#3d6f9e", marks: <ellipse cx="50" cy="62" rx="21" ry="17" fill="#b98f73" opacity=".55" /> },
} satisfies Record<string, Coat>;
export type CoatName = keyof typeof COATS;

/** Máy tên mèo nào thì mang lông mèo đó; người chơi chưa có ảnh thì tên nào luôn ra màu lông ấy. */
const NAMED: Record<string, CoatName> = { "Mun": "ink", "Mướp": "tabby", "Tam Thể": "calico", "Bạc Hà": "mist" };
const ANY = Object.keys(COATS) as CoatName[];
export const coatOf = (name: string): CoatName => NAMED[name] ?? ANY[[...name].reduce((h, c) => (h * 31 + c.codePointAt(0)!) >>> 0, 7) % ANY.length]!;

const HEART = "c-3-5-10-2-7 4l7 7 7-7c3-6-4-9-7-4z";
function eyes(mood: Mood, c: Coat): ReactNode {
  const arc = (d: string) => <path d={d} fill="none" stroke={c.line} strokeWidth="4" strokeLinecap="round" />;
  const round = (r: number) => [33, 67].map((x) => <g key={x}><circle cx={x} cy="52" r={r} fill={c.eye} />{c === COATS.ink && <ellipse cx={x} cy="52" rx="2.500" ry={r - 1} fill="#2c2036" />}<circle cx={x + 2} cy="49.500" r="2.200" fill="#fff" /></g>);
  switch (mood) {
    case "happy": return arc("M26 54q7-10 14 0M60 54q7-10 14 0");
    case "sleep": case "cry": return arc("M26 51q7 7 14 0M60 51q7 7 14 0");
    case "love": return <path d={`M33 50${HEART}M67 50${HEART}`} fill="#f0477f" />;
    case "smug": return <>{round(6.5)}<path d="M24 43h18v7.500H24zM58 43h18v7.500H58z" fill={c.fur} />{arc("M25 50h16M59 50h16")}</>;
    case "angry": return <>{round(6)}{arc("M25 41l14 6M75 41l-14 6")}</>;
    case "scared": return <>{[33, 67].map((x) => <g key={x}><circle cx={x} cy="51" r="9" fill="#fff" stroke={c === COATS.ink ? "#2c2036" : c.line} strokeWidth="2.500" /><circle cx={x} cy="51" r="3" fill="#2c2036" /></g>)}</>;
    case "calm": return <g className="blink">{round(6.5)}</g>;
  }
}
const MOUTHS: Record<Mood, string> = {
  calm: "M50 64q-5 7-11 2M50 64q5 7 11 2", happy: "M40 65q10 4 20 0-2 13-10 13t-10-13z", love: "M41 65q9 4 18 0-2 11-9 11t-9-11z", smug: "M50 64q-4 5-9 1M50 64q7 9 15-1",
  angry: "M41 71q9-9 18 0", scared: "M40 70l5-4 5 4 5-4 5 4", cry: "M42 72q8-8 16 0", sleep: "M50 64q-4 5-8 1M50 64q4 5 8 1",
};
const EXTRAS: Partial<Record<Mood, ReactNode>> = {
  love: <path d={`M88 20${HEART}`} fill="#f0477f" />,
  angry: <path d="M80 18l4 6 6-3M92 32l-6-3 2-7" fill="none" stroke="#e23b6d" strokeWidth="3.500" strokeLinecap="round" />,
  scared: <path d="M90 34c-6 8-7 12-3 14s8-3 3-14z" fill="#7cc8f5" />,
  cry: <><path d="M31 58c-5 8-5 12-1 13s6-5 1-13zM69 58c-5 8-5 12-1 13s6-5 1-13z" fill="#7cc8f5" /></>,
  sleep: <path d="M76 22h9l-9 9h9M89 6h7l-7 7h7" fill="none" stroke="#8a6bd1" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />,
};

export function Cat({ coat, mood = "calm" }: { coat: CoatName; mood?: Mood }) {
  const c: Coat = COATS[coat], open = mood === "happy" || mood === "love";
  return (
    <svg className={`cat ${mood}`} viewBox="0 0 100 92" aria-hidden="true">
      <path d="M14 40L12 10Q13 4 19 8L38 21Q50 18 62 21L81 8Q87 4 88 10L86 40Q94 52 90 64 84 88 50 88 16 88 10 64 6 52 14 40z" fill={c.fur} />
      {c.marks}<path d="M19 16l1 15 11-8zM81 16l-1 15-11-8z" fill={c.ear} />
      <ellipse cx="22" cy="65" rx="7" ry="4.500" fill="#ff8fb0" opacity=".65" /><ellipse cx="78" cy="65" rx="7" ry="4.500" fill="#ff8fb0" opacity=".65" />
      {eyes(mood, c)}<path d="M46 58.500h8L50 63z" fill="#f0688f" stroke="#f0688f" strokeWidth="2" strokeLinejoin="round" />
      <path d={MOUTHS[mood]} fill={open ? "#d8406f" : "none"} stroke={c.line} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
      {EXTRAS[mood]}
    </svg>);
}
