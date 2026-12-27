import type { Look } from "@ctp/protocol/tienlen";
import { useEffect, useRef, useState, type ButtonHTMLAttributes, type ReactNode } from "react";
import { Cat, coatOf, type Mood } from "./Cat.tsx";
import { FRAMES } from "./looks.tsx";
import { play } from "./sound.ts";
import { xu } from "./text.ts";

const PATHS = {
  back: "M15 5l-7 7 7 7", close: "M6 6l12 12M18 6L6 18", chat: "M4 5h16v11H10l-5 4v-4H4z", sound: "M4 9v6h4l5 4V5L8 9zM16 9a4 4 0 0 1 0 6M18.500 6.500a8 8 0 0 1 0 11", mute: "M4 9v6h4l5 4V5L8 9zM16 9.500l5 5M21 9.500l-5 5",
  cards: "M4 7l9-3 4 13-9 3zM15 6l5 1.500-3 11", shop: "M5 9h14l-1 11H6zM9 9V7a3 3 0 0 1 6 0v2", cup: "M7 4h10v6a5 5 0 0 1-10 0zM7 6H4c0 3 1 5 3.500 5M17 6h3c0 3-1 5-3.500 5M12 15v3M8 20h8", book: "M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3zM5 17a3 3 0 0 1 3-3h11",
  gift: "M4 10h16v10H4zM3 7h18v3H3zM12 7v13M12 7C9 7 7 3 9.500 3S12 7 12 7s0-4 2.500-4S15 7 12 7z", bot: "M5 11V4l4.500 3h5L19 4v7c1.500 5-2 9-7 9s-8.500-4-7-9zM9 12.500v1M15 12.500v1M10.500 16.500q1.500 1 3 0", plus: "M12 5v14M5 12h14", bulb: "M9 18h6M10 21h4M12 3a6 6 0 0 0-3.500 10.900V15h7v-1.100A6 6 0 0 0 12 3z", link: "M10 14a4 4 0 0 0 6 0l3-3a4 4 0 0 0-6-6l-1 1M14 10a4 4 0 0 0-6 0l-3 3a4 4 0 0 0 6 6l1-1",
} as const;
export type IconName = keyof typeof PATHS;
export const Icon = ({ n }: { n: IconName }) => <svg className="icon" viewBox="0 0 24 24" aria-hidden="true"><path d={PATHS[n]} /></svg>;

type BtnProps = ButtonHTMLAttributes<HTMLButtonElement> & { kind?: "gold" | "red" | "glass" | "round"; icon?: IconName };
export const Btn = ({ kind = "glass", icon, children, onClick, className = "", ...rest }: BtnProps) => (
  <button type="button" {...rest} className={`btn ${kind} ${className}`} onClick={(e) => { play("tap"); onClick?.(e); }}>{icon && <Icon n={icon} />}{children}</button>);

/** Ảnh đại diện từ hồ sơ Đảo Mèo, trong khung đang trang bị. Không có ảnh hoặc ảnh hỏng thì là một chú mèo. `mood` là nét mặt lúc này; người có ảnh thì hiện thành miếng dán ở góc. */
export function Avatar({ name, src, frame, mood, children }: { name: string; src: string | null; frame: Look["frame"]; mood?: Mood; children?: ReactNode }) {
  const [broken, setBroken] = useState<string | null>(null);
  const photo = src && src !== broken, coat = coatOf(name);
  return (
    <span className={`avatar ${frame}`}>
      {photo ? <img src={src} alt="" referrerPolicy="no-referrer" onError={() => setBroken(src)} /> : <span className="kitty"><Cat coat={coat} mood={mood} /></span>}
      <svg viewBox="0 0 100 100" aria-hidden="true">{FRAMES[frame]}</svg>{children}{photo && mood && mood !== "calm" && <span className="mood" key={mood}><Cat coat={coat} mood={mood} /></span>}
    </span>);
}
/** Số xu; khi đổi thì chạy dần đến số mới. */
export function Coins({ n }: { n: number }) {
  const [shown, setShown] = useState(n), from = useRef(n);
  useEffect(() => {
    const a = from.current, start = performance.now();
    if (a === n) return;
    let id = 0;
    const step = (t: number) => {
      const k = Math.min(1, (t - start) / 700);
      from.current = Math.round(a + (n - a) * (1 - (1 - k) ** 3));
      setShown(from.current);
      if (k < 1) id = requestAnimationFrame(step);
    };
    id = requestAnimationFrame(step);
    return () => cancelAnimationFrame(id);
  }, [n]);
  return <span className="coins"><i aria-hidden="true" />{xu(shown)}<span className="sr"> xu</span></span>;
}
export function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { const d = ref.current!; if (!d.open) d.showModal(); return () => d.close(); }, []);
  return (
    <dialog ref={ref} className="sheet" aria-label={title} onCancel={(e) => { e.preventDefault(); onClose(); }} onClick={(e) => { if (e.target === ref.current) onClose(); }}>
      <div><header><h2>{title}</h2><Btn kind="round" icon="close" aria-label="Đóng" onClick={onClose} /></header>{children}</div>
    </dialog>);
}
export function Chips<T extends string | number>({ label, value, options, onChange }: { label: string; value: T; options: { v: T; text: string }[]; onChange: (v: T) => void }) {
  return (
    <fieldset className="chips"><legend>{label}</legend>{options.map((o) => (
      <label key={o.v}><input type="radio" name={label} checked={o.v === value} onChange={() => { play("tap"); onChange(o.v); }} /><span>{o.text}</span></label>))}
    </fieldset>);
}
