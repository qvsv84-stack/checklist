/** Những gì luật của mọi game đều cần. Không phụ thuộc game nào. */
export * from "./rng.ts";

export const BOT_LEVELS = ["easy", "medium", "hard"] as const;
export type BotLevel = (typeof BOT_LEVELS)[number];
/** Đủ cho một bàn toàn máy. */
export const BOT_NAMES = ["Mướp", "Tam Thể", "Mun", "Bạc Hà"] as const;
export type Player = { id: string; name: string; bot: BotLevel | null };

/** Nước đi sai luật. `code` là mã để giao diện đổi ra câu báo. */
export class RuleError<C extends string = string> extends Error {
  code: C;
  constructor(code: C) { super(code); this.code = code; }
}
