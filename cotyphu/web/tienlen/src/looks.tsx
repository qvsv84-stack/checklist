/** Phần vẽ của từng món trong shop. Mỗi món ở `SHOP` phải có một mục ở đây. */
import type { Look } from "@ctp/protocol/tienlen";
import type { CSSProperties, ReactNode } from "react";

const svg = (w: number, h: number, body: string): string => `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' width='${w}' height='${h}' viewBox='0 0 ${w} ${h}'>${body}</svg>`)}")`;
const scales = (fill: string, line: string): string => {
  const s = (x: number, y: number) => [14, 10, 6].map((r) => `<circle cx='${x}' cy='${y}' r='${r}' fill='${fill}' stroke='${line}'/>`).join("");
  return svg(28, 14, [[0, 0], [28, 0], [14, 7], [0, 14], [28, 14], [14, 21], [0, 28], [28, 28]].map(([x, y]) => s(x!, y!)).join(""));
};
const FACE = "M6 5l9 5.4a15.5 15.5 0 0 1 10 0L34 5l-.4 14.6a14 14 0 1 1-27.2 0z";
/** Dấu chân mèo quanh gốc tọa độ, rộng khoảng 20. */
const PAW = "<ellipse cx='0' cy='4' rx='6' ry='5'/><ellipse cx='-7.500' cy='-2' rx='2.400' ry='3.200'/><ellipse cx='-2.700' cy='-6' rx='2.400' ry='3.200'/><ellipse cx='2.700' cy='-6' rx='2.400' ry='3.200'/><ellipse cx='7.500' cy='-2' rx='2.400' ry='3.200'/>";
const paws = (fill: string): string => svg(72, 72, `<g fill='${fill}'><g transform='translate(18 20) rotate(-18)'>${PAW}</g><g transform='translate(54 56) rotate(16)'>${PAW}</g></g>`);
const STARS = svg(60, 60, "<g fill='#fff6cf'><circle cx='8' cy='12' r='1.1'/><circle cx='34' cy='6' r='.8'/><circle cx='50' cy='24' r='1.4'/><circle cx='20' cy='34' r='.9'/><circle cx='42' cy='46' r='1'/><circle cx='10' cy='52' r='1.3'/></g>");

export const BACKS: Record<Look["back"], CSSProperties> = {
  beans: { background: `${svg(40, 56, `<g transform='translate(20 29) scale(1.500)' fill='#ff8fb3'>${PAW}</g>`)} center / 92% no-repeat, radial-gradient(circle, #ffffff8c 0 14%, transparent 16%) 0 0 / 9px 9px, linear-gradient(160deg, #ffd9e5, #ffb8cf)` },
  calico: { background: `${svg(60, 84, "<path d='M0 0h34c4 16-8 26-20 24C6 23 2 30 0 32zM60 46c-14-4-24 6-20 18 3 9 12 8 20 20z' fill='#f6a04d'/><path d='M60 0v26c-9 5-17-2-15-11 1-6 0-10-2-15zM0 54c12-3 20 6 17 16-2 6-8 7-9 14H0z' fill='#6d5560'/>")} center / 100% 100% no-repeat, #fff6ee` },
  wave: { background: `${scales("#1c5a41", "#2f7d5c")}, #1c5a41` },
  lacquer: { background: "radial-gradient(circle, #f7d15466 0 12%, transparent 13%), repeating-linear-gradient(45deg, #f7d15455 0 1px, transparent 1px 9px), repeating-linear-gradient(-45deg, #f7d15455 0 1px, transparent 1px 9px), linear-gradient(160deg, #c22a1d, #7a120c)" },
  koi: { background: `${svg(60, 84, "<g fill='none' stroke='#8fe0dc' stroke-opacity='.5'><circle cx='30' cy='42' r='14'/><circle cx='30' cy='42' r='22'/><circle cx='30' cy='42' r='30'/></g><g id='k'><path d='M14 32c4-12 18-16 26-8-4 2-5 5-5 8-7 6-15 6-21 0z' fill='#ff7a3d'/><path d='M14 32l-8-6 2 7-3 5z' fill='#ffd0a8'/><path d='M22 26c3 3 3 6 1 9' stroke='#fff' stroke-width='3' fill='none'/><circle cx='35' cy='25' r='1.3' fill='#222'/></g><g transform='rotate(180 30 42)'><path d='M14 32c4-12 18-16 26-8-4 2-5 5-5 8-7 6-15 6-21 0z' fill='#fff'/><path d='M14 32l-8-6 2 7-3 5z' fill='#ffd0a8'/><path d='M20 27c4 2 5 5 4 8' stroke='#e8402c' stroke-width='4' fill='none'/><circle cx='35' cy='25' r='1.3' fill='#222'/></g>")} center / 100% 100% no-repeat, linear-gradient(160deg, #13858f, #0a4457)` },
  night: { background: `radial-gradient(circle at 68% 28%, #fff3c4 0 11%, #fff3c433 12% 18%, transparent 19%), ${STARS}, linear-gradient(170deg, #101a4d, #44287a 70%, #8d3f86)` },
  tabby: { background: `${svg(40, 56, `<g transform='translate(0 8)'><path d='${FACE}' fill='#fff3dc'/><path d='M20 11v6M15 12l1 5M25 12l-1 5' stroke='#8a4210' stroke-width='2.2' stroke-linecap='round'/><circle cx='15' cy='22' r='2.3' fill='#3c1d07'/><circle cx='25' cy='22' r='2.3' fill='#3c1d07'/><path d='M17.800 26h4.400L20 28.500z' fill='#e0573f'/><path d='M8 25l-5-1M8 28l-5 1M32 25l5-1M32 28l5 1' stroke='#8a4210'/></g>`)} center / 74% no-repeat, repeating-linear-gradient(100deg, #e98a34 0 9px, #b85c17 9px 13px)` },
};

const felt = (light: string, dark: string, pattern = scales("#00000000", "#ffffff10")): CSSProperties =>
  ({ background: `radial-gradient(ellipse 75% 60% at 50% 42%, #ffffff1c, transparent 70%), ${pattern}, radial-gradient(ellipse at 50% 40%, ${light}, ${dark} 78%)` });
export const FELTS: Record<Look["felt"], CSSProperties> = {
  berry: felt("#ffc6d8", "#ee86aa", paws("#ffffff4d")),
  picnic: felt("#fff3f6", "#f3b6c9", "linear-gradient(90deg, #f0648f4d 50%, transparent 50%) 0 0 / 56px 56px, linear-gradient(#f0648f4d 50%, transparent 50%) 0 0 / 56px 56px"),
  candy: felt("#e9d8ff", "#8fb8f0", svg(130, 90, "<g fill='#ffffff73'><path d='M14 38a11 11 0 0 1 4-21 15 15 0 0 1 28 1 10 10 0 0 1 3 20z'/><path d='M78 82a9 9 0 0 1 3-17 12 12 0 0 1 23 1 8 8 0 0 1 2 16z'/></g>")),
  moss: felt("#2f8158", "#0c2b1e"),
  ruby: felt("#a8283a", "#3a0713", "repeating-linear-gradient(45deg, #ffffff09 0 2px, transparent 2px 18px), repeating-linear-gradient(-45deg, #ffffff09 0 2px, transparent 2px 18px)"),
  indigo: felt("#3156a5", "#0c1638", svg(48, 48, "<g fill='none' stroke='#fff' stroke-opacity='.08'><path d='M24 4l20 20-20 20L4 24z'/><path d='M24 14l10 10-10 10-10-10z'/></g>")),
  wood: felt("#a0622f", "#3b1c0b", "repeating-linear-gradient(90deg, #00000026 0 1px, transparent 1px 84px), repeating-linear-gradient(88deg, #ffffff0a 0 3px, transparent 3px 11px)"),
  festival: felt("#6b2a86", "#150a2e", svg(120, 120, "<g opacity='.55'><path d='M30 0v18' stroke='#f7d154'/><ellipse cx='30' cy='28' rx='11' ry='10' fill='#e8402c'/><path d='M30 38v9' stroke='#f7d154' stroke-width='2'/><path d='M90 50v14' stroke='#f7d154'/><ellipse cx='90' cy='73' rx='9' ry='8' fill='#f39a2c'/><path d='M90 81v8' stroke='#f7d154' stroke-width='2'/></g>")),
};

const around = (n: number, draw: (i: number) => ReactNode): ReactNode => Array.from({ length: n }, (_, i) => <g key={i} transform={`rotate(${(360 / n) * i} 50 50)`}>{draw(i)}</g>);
/** Vẽ trong khung 100×100, ảnh đại diện là hình tròn bán kính 36 ở giữa. */
export const FRAMES: Record<Look["frame"], ReactNode> = {
  ears: <><path d="M17 33L11 4q0-5 5-3l25 11zM83 33L89 4q0-5-5-3L59 12z" fill="#ff9fc0" stroke="#fff" strokeWidth="3" strokeLinejoin="round" /><path d="M20 23l-3-13 12 6zM80 23l3-13-12 6z" fill="#ffd9e5" /><circle cx="50" cy="50" r="39" fill="none" stroke="#fff" strokeWidth="7" /><circle cx="50" cy="50" r="39" fill="none" stroke="#ff9fc0" strokeWidth="4" /></>,
  bow: <><circle cx="50" cy="50" r="39" fill="none" stroke="#ffc2d6" strokeWidth="8" />{around(20, () => <circle cx="50" cy="7" r="4" fill="#fff" stroke="#ff9fc0" />)}
    <g transform="translate(72 14) rotate(20)" stroke="#c22f66" strokeWidth="2" strokeLinejoin="round"><path d="M0 0c-8-13-23-14-22-3 0 13 13 15 22 3zM0 0c8-13 23-14 22-3 0 13-13 15-22 3z" fill="#ff6f9f" /><circle r="5.500" fill="#ff9fc0" /></g></>,
  plain: <circle cx="50" cy="50" r="38" fill="none" stroke="#fffdf4" strokeWidth="4" />,
  bamboo: <><circle cx="50" cy="50" r="39.500" fill="none" stroke="#4f9d3f" strokeWidth="8" /><circle cx="50" cy="50" r="41" fill="none" stroke="#a6db74" strokeWidth="2" />
    {around(8, (i) => <><path d="M46 6.500h8M46 14.500h8" stroke="#2f6b27" strokeWidth="2" />{i % 2 === 0 && <path d="M50 10c3-9 10-9 14-8-2 6-7 9-14 8z" fill="#7cc653" stroke="#2f6b27" />}</>)}</>,
  lotus: <>{around(12, (i) => <path d="M50 15c-9-4-9-11 0-15 9 4 9 11 0 15z" fill={i % 2 ? "#ff9fc0" : "#ffd3e1"} stroke="#d5568a" />)}<circle cx="50" cy="50" r="37.500" fill="none" stroke="#f7d154" strokeWidth="3.500" /></>,
  gold: <><circle cx="50" cy="50" r="40" fill="none" stroke="#a86b09" strokeWidth="10" /><circle cx="50" cy="50" r="40" fill="none" stroke="#ffd85a" strokeWidth="7" />
    {around(24, () => <path d="M46.500 7a3.500 3.500 0 0 0 7 0" fill="none" stroke="#a86b09" strokeWidth="1.500" />)}
    <path d="M33 14l-3-14 11 7 9-9 9 9 11-7-3 14z" fill="#ffd85a" stroke="#a86b09" strokeWidth="2" strokeLinejoin="round" /><circle cx="50" cy="7.500" r="3" fill="#d5301f" /></>,
  flame: <><g className="flames">{around(14, (i) => <path d={i % 2 ? "M43 14c-1-6 5-7 4-15 7 4 10 10 9 15z" : "M44 14c0-4 3-5 3-9 5 3 7 6 6 9z"} fill={i % 2 ? "#ff5a1f" : "#ffb52e"} />)}</g><circle cx="50" cy="50" r="38.500" fill="none" stroke="#ffd85a" strokeWidth="4" /><circle cx="50" cy="50" r="41.500" fill="none" stroke="#e23a12" strokeWidth="2.500" /></>,
};

/** Cách các mảnh bay khi ăn mừng.. */
export type BurstSpec = { colors: string[]; shape: "strip" | "petal" | "coin" | "spark" | "paw" | "heart"; count: number };
export const WINS: Record<Look["win"], BurstSpec> = {
  paws: { colors: ["#ff8fb3", "#ffc2d6", "#c8a2f0", "#ffb37d", "#fff"], shape: "paw", count: 80 },
  hearts: { colors: ["#f0477f", "#ff8fb3", "#ffc2d6", "#c8a2f0"], shape: "heart", count: 90 },
  confetti: { colors: ["#f7d154", "#d5301f", "#4fb286", "#5aa9e6", "#fffdf4"], shape: "strip", count: 130 },
  petals: { colors: ["#ffc2d4", "#ff8fb0", "#ffe3ea"], shape: "petal", count: 110 },
  coins: { colors: ["#ffd85a", "#f2b01e"], shape: "coin", count: 90 },
  fireworks: { colors: ["#ffd85a", "#ff5a4f", "#7ce0ff", "#b98cff", "#8dff9d"], shape: "spark", count: 7 },
};
