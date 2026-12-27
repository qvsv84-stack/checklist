import type { Card } from "@ctp/tienlen";
import { useLayoutEffect, useRef, useState, type CSSProperties, type PointerEvent } from "react";
import { Face, cardName } from "./Card.tsx";
import { play } from "./sound.ts";

/** Bài trên tay: chạm để chọn, hoặc kéo ngang qua nhiều lá. Lá xếp chồng vừa khít bề ngang. */
export function Hand({ cards, picked, onPick, dim }: { cards: Card[]; picked: Card[]; onPick: (c: Card[]) => void; dim: boolean }) {
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const drag = useRef<{ on: boolean; seen: Set<Card>; now: Card[] } | null>(null);
  useLayoutEffect(() => {
    const el = box.current!, watch = new ResizeObserver(() => setWidth(el.clientWidth));
    setWidth(el.clientWidth);
    watch.observe(el);
    return () => watch.disconnect();
  }, []);
  const w = Math.min(innerHeight < 480 ? 58 : 92, Math.max(58, width / 6)), n = cards.length;
  const step = n > 1 ? Math.min(w * 0.62, (width - w) / (n - 1)) : 0, start = (width - (w + step * (n - 1))) / 2;

  const touch = (e: PointerEvent) => {
    const x = e.clientX - box.current!.getBoundingClientRect().left - start;
    if (x < 0 || x > w + step * (n - 1)) return;
    const c = cards[Math.min(n - 1, Math.floor(x / (step || 1)))]!, d = drag.current ??= { on: !picked.includes(c), seen: new Set(), now: picked };
    if (d.seen.has(c)) return;
    d.seen.add(c);
    if (d.now.includes(c) === d.on) return;
    d.now = d.on ? [...d.now, c] : d.now.filter((x) => x !== c);
    play("tap"); onPick(d.now);
  };
  const end = () => { drag.current = null; };
  return (
    <div ref={box} className={`hand ${dim ? "dim" : ""}`} style={{ "--w": `${w}px` } as CSSProperties}
      onPointerDown={(e) => { drag.current = null; touch(e); e.currentTarget.setPointerCapture(e.pointerId); }} onPointerMove={(e) => { if (drag.current) touch(e); }} onPointerUp={end} onPointerCancel={end}>
      {width > 0 && cards.map((c, i) => (
        <button type="button" key={c} aria-pressed={picked.includes(c)} aria-label={cardName(c)} style={{ left: start + i * step, "--i": i, "--lean": i - (n - 1) / 2 } as CSSProperties}
          onClick={(e) => { if (e.detail === 0) onPick(picked.includes(c) ? picked.filter((x) => x !== c) : [...picked, c]); }}><Face c={c} /></button>))}
    </div>);
}
