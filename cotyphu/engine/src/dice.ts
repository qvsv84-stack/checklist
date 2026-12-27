import { int, seedFrom, type Rng } from "@ctp/common";

export const rollDice = (r: Rng): [number, number] => [int(r, 6) + 1, int(r, 6) + 1];
/** Hạt giống mà lần gieo kế tiếp ra đúng cặp này. Dùng cho bài hướng dẫn và kiểm thử. */
export function seedForDice(a: number, b: number): Rng {
  for (let n = 1; ; n++) {
    const r = seedFrom(n), [x, y] = rollDice([...r]);
    if (x === a && y === b) return r;
  }
}
