import type { Look } from "@ctp/protocol/tienlen";
import { useEffect, useRef } from "react";
import { WINS, type BurstSpec } from "./looks.tsx";

type Bit = { x: number; y: number; vx: number; vy: number; turn: number; spin: number; size: number; color: string; life: number; born: number };
const MS = 3200, any = <T,>(xs: T[]): T => xs[Math.floor(Math.random() * xs.length)]!, between = (a: number, b: number) => a + Math.random() * (b - a);

function bits({ colors, shape, count }: BurstSpec, w: number, h: number): Bit[] {
  if (shape === "spark") return Array.from({ length: count }, (_, k) => {
    const x = between(0.15, 0.85) * w, y = between(0.12, 0.45) * h, color = any(colors), power = between(170, 300);
    return Array.from({ length: 46 }, (_, i): Bit => {
      const a = (Math.PI * 2 * i) / 46, v = power * between(0.55, 1);
      return { x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, turn: 0, spin: 0, size: 3, color, life: 1200, born: k * 300 };
    });
  }).flat();
  return Array.from({ length: count }, (): Bit => ({
    x: Math.random() * w, y: between(-0.5, -0.02) * h, vx: between(-40, 40), vy: between(180, 420), turn: Math.random() * 7, spin: between(-6, 6),
    size: shape === "paw" || shape === "heart" ? between(9, 17) : between(6, shape === "coin" ? 13 : 10), color: any(colors), life: MS, born: 0,
  }));
}
/** Hiệu ứng ăn mừng phủ kín khung chứa, tự dừng. Đổi `key` để chạy lại. */
export function Burst({ kind }: { kind: Look["win"] }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current!, g = c.getContext("2d")!, spec = WINS[kind], scale = Math.min(2, devicePixelRatio);
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const w = c.clientWidth, h = c.clientHeight;
    c.width = w * scale; c.height = h * scale;
    const all = bits(spec, w, h), start = performance.now();
    let last = start, frame = 0;
    const draw = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000), t = now - start;
      last = now;
      g.setTransform(scale, 0, 0, scale, 0, 0);
      g.clearRect(0, 0, w, h);
      for (const b of all) {
        const age = t - b.born;
        if (age < 0 || age > b.life) continue;
        if (spec.shape === "spark") { b.vx *= 0.975; b.vy = b.vy * 0.975 + 90 * dt; } else b.vx += Math.sin(t / 300 + b.turn) * 3;
        b.x += b.vx * dt; b.y += b.vy * dt; b.turn += b.spin * dt;
        g.globalAlpha = Math.min(1, ((b.life - age) / b.life) * 2.5);
        g.fillStyle = b.color;
        g.save(); g.translate(b.x, b.y); g.rotate(spec.shape === "coin" ? 0 : b.turn);
        g.beginPath();
        if (spec.shape === "strip") g.rect(-b.size / 2, -b.size / 4, b.size, (b.size / 2) * Math.cos(b.turn * 2));
        else if (spec.shape === "petal") { g.moveTo(0, -b.size); g.bezierCurveTo(b.size, -b.size, b.size * 0.8, b.size * 0.6, 0, b.size); g.bezierCurveTo(-b.size * 0.8, b.size * 0.6, -b.size, -b.size, 0, -b.size); }
        else if (spec.shape === "coin") { g.ellipse(0, 0, Math.abs(Math.cos(b.turn)) * b.size + 1, b.size, 0, 0, 7); g.strokeStyle = "#a86b09"; g.stroke(); }
        else if (spec.shape === "heart") { const s = b.size; g.moveTo(0, s * 0.8); g.bezierCurveTo(-s * 1.5, -s * 0.2, -s * 0.7, -s * 1.3, 0, -s * 0.45); g.bezierCurveTo(s * 0.7, -s * 1.3, s * 1.5, -s * 0.2, 0, s * 0.8); }
        else if (spec.shape === "paw") for (const [x, y, r] of [[0, 0.35, 0.55], [-0.75, -0.15, 0.24], [-0.27, -0.6, 0.24], [0.27, -0.6, 0.24], [0.75, -0.15, 0.24]] as const) { g.moveTo((x + r) * b.size, y * b.size); g.arc(x * b.size, y * b.size, r * b.size, 0, 7); }
        else g.arc(0, 0, b.size, 0, 7);
        g.fill(); g.restore();
      }
      if (t < MS) frame = requestAnimationFrame(draw); else g.clearRect(0, 0, w, h);
    };
    frame = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(frame);
  }, [kind]);
  return <canvas ref={ref} className="burst" aria-hidden="true" />;
}
