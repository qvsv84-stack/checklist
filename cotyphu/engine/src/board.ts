export type Group = "A" | "B" | "C" | "D" | "E" | "F" | "G" | "H";
export type Tile =
  | { kind: "start" | "jail" | "festival" | "gotojail" | "chance"; id: string }
  | { kind: "tax"; id: string; amount: number }
  | { kind: "station"; id: string; price: number }
  | { kind: "land"; id: string; group: Group; price: number };

const land = <I extends string>(id: I, group: Group, price: number) => ({ kind: "land", id, group, price }) as const;
const station = <I extends string>(id: I) => ({ kind: "station", id, price: 200 }) as const;
const chance = { kind: "chance", id: "chance" } as const;

/** Bàn cờ 32 ô. Tên hiển thị nằm ở phần dịch của web, khóa theo `id`; thiếu tên nào thì báo lỗi kiểu. */
const TILES = [
  { kind: "start", id: "start" },
  land("dongvan", "A", 60), land("mocchau", "A", 60), chance, station("ga_hanoi"),
  land("sapa", "B", 100), land("tamdao", "B", 120), { kind: "tax", id: "tax_income", amount: 100 },
  { kind: "jail", id: "jail" },
  land("trangan", "C", 140), land("halong", "C", 160), station("cang_haiphong"),
  land("phongnha", "D", 180), land("hue", "D", 180), chance, land("hoian", "D", 200),
  { kind: "festival", id: "festival" },
  land("dalat", "E", 220), land("nhatrang", "E", 240), station("sb_danang"),
  land("muine", "F", 260), land("vungtau", "F", 260), chance, land("cantho", "F", 280),
  { kind: "gotojail", id: "gotojail" },
  land("phuquoc", "G", 300), land("condao", "G", 320), station("ga_saigon"), chance,
  land("phoco", "H", 350), { kind: "tax", id: "tax_luxury", amount: 75 }, land("benthanh", "H", 400),
] as const satisfies readonly Tile[];
export type TileId = (typeof TILES)[number]["id"];
/** Các ô không mua được, chỉ có lời giải thích. */
export type PlainTileId = Exclude<(typeof TILES)[number], { price: number }>["id"];
export const BOARD: readonly (Tile & { id: TileId })[] = TILES;
export const tileAt = (id: TileId): number => BOARD.findIndex((t) => t.id === id);

export const SIZE = BOARD.length;
export const JAIL = tileAt("jail");
export const JAIL_FEE = 50;
/** Số lần được thử đổ đôi trước khi buộc nộp phạt. */
export const JAIL_TRIES = 3;
export const PASS_START = 200;
export const MAX_LEVEL = 5;
export const OWNABLE: readonly number[] = BOARD.flatMap((t, i) => ("price" in t ? [i] : []));

export const price = (tile: number): number => {
  const t = BOARD[tile];
  return t && "price" in t ? t.price : 0;
};
export const groupOf = (tile: number): Group | null => {
  const t = BOARD[tile];
  return t?.kind === "land" ? t.group : null;
};
export const tilesInGroup = (g: Group): number[] => OWNABLE.filter((i) => groupOf(i) === g);
export const houseCost = (tile: number): number => {
  const g = groupOf(tile);
  return !g ? 0 : g <= "B" ? 50 : g <= "D" ? 100 : g <= "F" ? 150 : 200;
};

const MULT = [1, 4.5, 12, 28, 36, 45];
/** Tiền thuê theo cấp 0..5 (5 là resort), chưa tính nhân đôi khi đủ bộ. */
export const landRent = (tile: number, level: number): number => {
  const base = price(tile) / 10 - 2;
  return level === 0 ? base : Math.round((base * MULT[level]!) / 5) * 5;
};
export const STATION_RENT = [0, 25, 50, 100, 200] as const;
export const mortgageValue = (tile: number): number => price(tile) / 2;
export const redeemCost = (tile: number): number => Math.ceil((price(tile) * 11) / 20);

export type Card =
  | { id: string; do: "cash"; amount: number }
  | { id: string; do: "goto"; tile: number }
  | { id: string; do: "back"; steps: number }
  | { id: string; do: "jail" | "pass" }
  | { id: string; do: "repair"; house: number; resort: number };

const DECK = [
  { id: "lixi", do: "cash", amount: 100 },
  { id: "xoso", do: "cash", amount: 150 },
  { id: "hoanthue", do: "cash", amount: 50 },
  { id: "dulich", do: "cash", amount: 75 },
  { id: "thicadao", do: "cash", amount: 25 },
  { id: "phat", do: "cash", amount: -50 },
  { id: "vienphi", do: "cash", amount: -100 },
  { id: "tiectung", do: "cash", amount: -75 },
  { id: "suachua", do: "repair", house: 25, resort: 100 },
  { id: "vestart", do: "goto", tile: tileAt("start") },
  { id: "dihoian", do: "goto", tile: tileAt("hoian") },
  { id: "diphuquoc", do: "goto", tile: tileAt("phuquoc") },
  { id: "digahanoi", do: "goto", tile: tileAt("ga_hanoi") },
  { id: "lui3", do: "back", steps: 3 },
  { id: "vaotu", do: "jail" },
  { id: "thetudo", do: "pass" },
] as const satisfies readonly Card[];
export type CardId = (typeof DECK)[number]["id"];
export const CARDS: readonly (Card & { id: CardId })[] = DECK;
export const PASS_CARD = CARDS.findIndex((c) => c.do === "pass");
