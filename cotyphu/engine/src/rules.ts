export const MIN_PLAYERS = 2;
export const MAX_PLAYERS = 4;
export const BOT_LEVELS = ["easy", "medium", "hard"] as const;
export type BotLevel = (typeof BOT_LEVELS)[number];
/** Đủ cho một bàn toàn máy. */
export const BOT_NAMES = ["Mướp", "Tam Thể", "Mun", "Bạc Hà"] as const;

export type Rules = {
  startCash: number;
  /** 0 = chơi đến khi còn một người. */
  maxRounds: number;
  /** Số ô đất chia sẵn cho mỗi người. */
  dealt: number;
  auction: boolean;
  /** Tiền thuế và tiền phạt dồn vào ô Lễ hội. */
  festivalPot: boolean;
  turnSeconds: number;
};
export const PRESETS = {
  quick: { startCash: 1000, maxRounds: 12, dealt: 3, auction: false, festivalPot: true, turnSeconds: 25 },
  classic: { startCash: 1500, maxRounds: 40, dealt: 0, auction: true, festivalPot: false, turnSeconds: 45 },
} as const satisfies Record<string, Rules>;
export type Mode = keyof typeof PRESETS;
export const MODES = Object.keys(PRESETS) as Mode[];

type Range = { min: number; max: number; step: number };
/** Khoảng người chơi được tùy chỉnh. Thanh kéo trên giao diện và phần kiểm tra ở server cùng đọc bảng này. */
export const RULE_RANGES = {
  startCash: { min: 500, max: 3000, step: 100 },
  maxRounds: { min: 5, max: 80, step: 5 },
  dealt: { min: 0, max: 4, step: 1 },
  turnSeconds: { min: 15, max: 120, step: 5 },
} as const satisfies Partial<Record<keyof Rules, Range>>;

/** Đọc luật từ nguồn không tin cậy: chỉ lấy các trường đã biết, trong khoảng cho phép. Sai thì trả về null. */
export function parseRules(raw: unknown): Rules | null {
  const o = (raw ?? {}) as Record<string, unknown>;
  const { auction, festivalPot } = o;
  if (typeof auction !== "boolean" || typeof festivalPot !== "boolean") return null;
  const out = { auction, festivalPot } as Rules;
  for (const k of Object.keys(RULE_RANGES) as (keyof typeof RULE_RANGES)[]) {
    const v = o[k], { min, max } = RULE_RANGES[k];
    if (typeof v !== "number" || !Number.isInteger(v) || v < min || v > max) return null;
    out[k] = v;
  }
  return out;
}
