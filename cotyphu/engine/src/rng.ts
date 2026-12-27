/** sfc32: trạng thái 128 bit nên không dò ngược được từ vài lần gieo xúc xắc. Trạng thái không bao giờ gửi cho client. */
export type Rng = [number, number, number, number];

export function next(r: Rng): number {
  const t = (((r[0] + r[1]) | 0) + r[3]) | 0;
  r[3] = (r[3] + 1) | 0;
  r[0] = r[1] ^ (r[1] >>> 9);
  r[1] = (r[2] + (r[2] << 3)) | 0;
  r[2] = ((r[2] << 21) | (r[2] >>> 11)) + t | 0;
  return (t >>> 0) / 4294967296;
}
export const int = (r: Rng, n: number): number => Math.floor(next(r) * n);
export function shuffle<T>(r: Rng, items: readonly T[]): T[] {
  const a = [...items];
  for (let i = a.length - 1; i > 0; i--) {
    const j = int(r, i + 1);
    [a[i], a[j]] = [a[j]!, a[i]!];
  }
  return a;
}
export function randomSeed(): Rng {
  const [a, b, c, d] = crypto.getRandomValues(new Int32Array(4));
  return [a!, b!, c!, d!];
}
export function seedFrom(n: number): Rng {
  const r: Rng = [n | 0, 0x9e3779b9 | 0, 0x243f6a88, 1];
  for (let i = 0; i < 12; i++) next(r);
  return r;
}
export const rollDice = (r: Rng): [number, number] => [int(r, 6) + 1, int(r, 6) + 1];
/** Hạt giống mà lần gieo kế tiếp ra đúng cặp này. Dùng cho bài hướng dẫn và kiểm thử. */
export function seedForDice(a: number, b: number): Rng {
  for (let n = 1; ; n++) {
    const r = seedFrom(n), [x, y] = rollDice([...r]);
    if (x === a && y === b) return r;
  }
}
