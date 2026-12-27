/** Âm thanh tổng hợp bằng Web Audio nên không phải tải tệp nào. */
let ctx: AudioContext | null = null;
let on = true;
export const setSound = (v: boolean): void => { on = v; };

export function tone(freq: number, at: number, dur: number, type: OscillatorType = "triangle", vol = 0.12, slide = 0): void {
  if (!ctx) return;
  const t = ctx.currentTime + at, o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  if (slide) o.frequency.exponentialRampToValueAtTime(freq * slide, t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.008);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(ctx.destination);
  o.start(t); o.stop(t + dur + 0.02);
}
export function knock(at: number, vol: number): void {
  if (!ctx) return;
  const len = ctx.sampleRate * 0.05, buf = ctx.createBuffer(1, len, ctx.sampleRate), d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len) ** 4;
  const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
  s.buffer = buf; f.type = "bandpass"; f.frequency.value = 900 + Math.random() * 900; g.gain.value = vol;
  s.connect(f).connect(g).connect(ctx.destination);
  s.start(ctx.currentTime + at);
}
// Âm giai ngũ cung cho hợp không khí bàn cờ.
const SOUNDS = {
  tap: () => tone(620, 0, 0.05, "sine", 0.05),
  dice: () => { for (let i = 0; i < 7; i++) knock(i * 0.085 + Math.random() * 0.03, 0.9 - i * 0.08); },
  step: () => tone(440 + Math.random() * 60, 0, 0.06, "sine", 0.06),
  gain: () => [659, 784, 988].forEach((f, i) => tone(f, i * 0.06, 0.16)),
  pay: () => [494, 392, 330].forEach((f, i) => tone(f, i * 0.07, 0.16)),
  buy: () => [392, 523, 659, 784].forEach((f, i) => tone(f, i * 0.055, 0.2)),
  build: () => { knock(0, 1); knock(0.13, 1); tone(784, 0.24, 0.22); },
  card: () => tone(880, 0, 0.22, "sine", 0.08, 1.5),
  jail: () => { tone(196, 0, 0.3, "sawtooth", 0.07); tone(147, 0.22, 0.45, "sawtooth", 0.07); },
  bid: () => tone(740, 0, 0.09, "square", 0.035),
  turn: () => [523, 784].forEach((f, i) => tone(f, i * 0.12, 0.25, "sine", 0.12)),
  bust: () => [330, 294, 247, 196].forEach((f, i) => tone(f, i * 0.16, 0.3, "sawtooth", 0.05)),
  win: () => [523, 587, 659, 784, 880, 1047].forEach((f, i) => tone(f, i * 0.11, 0.4)),
};
export const play = (name: keyof typeof SOUNDS): void => playSound(SOUNDS[name]);
export function playSound(make: () => void): void {
  if (!on) return;
  try {
    ctx ??= new AudioContext();
    // Trình duyệt khóa âm thanh cho đến khi người dùng chạm vào trang.
    if (ctx.state === "suspended") void ctx.resume();
    make();
  } catch { /* máy không có âm thanh */ }
}
