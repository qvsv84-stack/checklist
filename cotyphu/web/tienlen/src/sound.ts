import { knock, playSound, tone } from "../../src/sound.ts";

const SOUNDS = {
  tap: () => tone(700, 0, 0.04, "sine", 0.04),
  deal: () => { for (let i = 0; i < 9; i++) knock(i * 0.09, 0.35); },
  card: () => { knock(0, 0.9); tone(180, 0, 0.07, "sine", 0.09, 0.6); },
  pass: () => tone(300, 0, 0.12, "sine", 0.05, 0.7),
  turn: () => [587, 880].forEach((f, i) => tone(f, i * 0.1, 0.22, "sine", 0.1)),
  chop: () => { for (let i = 0; i < 4; i++) knock(i * 0.03, 1.4); tone(110, 0, 0.6, "sawtooth", 0.14, 0.4); tone(880, 0.05, 0.3, "square", 0.04, 0.3); },
  coins: () => [988, 1319, 1175, 1568].forEach((f, i) => tone(f, i * 0.06, 0.14, "sine", 0.07)),
  win: () => [523, 659, 784, 1047, 784, 1047].forEach((f, i) => tone(f, i * 0.11, 0.34)),
  lose: () => [392, 349, 294].forEach((f, i) => tone(f, i * 0.16, 0.3, "triangle", 0.07)),
};
export const play = (name: keyof typeof SOUNDS): void => playSound(SOUNDS[name]);
