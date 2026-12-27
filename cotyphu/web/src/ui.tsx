import { useEffect, useRef, useState, type ReactNode } from "react";
import { usePrefs } from "./prefs.ts";
import { play } from "./sound.ts";

/** Màu và họa tiết của từng quân; hình khác nhau để không phải phân biệt chỉ bằng màu. */
export const COLORS = ["#c42a1b", "#1c5fa8", "#c98a00", "#6b3fa8"] as const;

export function Cat({ p, title }: { p: number; title?: string }) {
  const c = COLORS[p % 4];
  return (
    <svg className="cat" viewBox="0 0 40 40" role={title ? "img" : undefined} aria-label={title} aria-hidden={title ? undefined : true}>
      <path d="M6 5l9 5.4a15.5 15.5 0 0 1 10 0L34 5l-.4 14.6a14 14 0 1 1-27.2 0z" fill={c} stroke="#fffffc" strokeWidth="2.4" strokeLinejoin="round" />
      {p === 1 && <path d="M20 11v5M15.5 12l1 4M24.500 12l-1 4" stroke="#fffffc" strokeWidth="2" strokeLinecap="round" />}
      {p === 2 && <path d="M20 10.200c6 0 11 3 12.200 9.400A12 12 0 0 1 20 34z" fill="#fffffc" opacity=".38" />}
      {p === 3 && <path d="M8.500 20c4-4 8-3.500 11.500-1 3.500-2.500 7.500-3 11.500 1-2 5-8 6-11.500 3-3.500 3-9.500 2-11.500-3z" fill="#fffffc" opacity=".38" />}
      <circle cx="15" cy="21" r="2.300" fill="#fffffc" /><circle cx="25" cy="21" r="2.300" fill="#fffffc" />
      <path d="M17.800 25.500h4.400L20 28z" fill="#fffffc" />
    </svg>
  );
}

/** Ảnh đại diện trong app Đảo Mèo, viền theo màu quân. Không có ảnh hoặc ảnh hỏng thì hiện quân mèo. */
export function Face({ p, src }: { p: number; src: string | null | undefined }) {
  const [broken, setBroken] = useState<string | null>(null);
  if (!src || src === broken) return <Cat p={p} />;
  return <img className="cat avatar" src={src} alt="" referrerPolicy="no-referrer" style={{ borderColor: COLORS[p % 4] }} onError={() => setBroken(src)} />;
}

const PATHS: Record<string, string> = {
  back: "M15 5l-7 7 7 7", close: "M6 6l12 12M18 6L6 18", gear: "M4 7h9M19 7h1M4 17h1M11 17h9M16 4.500a2.500 2.500 0 1 0 0 5 2.500 2.500 0 0 0 0-5zM8 14.500a2.500 2.500 0 1 0 0 5 2.500 2.500 0 0 0 0-5z",
  chat: "M4 5h16v11H10l-5 4v-4H4z", deed: "M4 20V9l8-5 8 5v11zM9 20v-6h6v6", swap: "M4 8h14l-3-3M20 16H6l3 3", bot: "M5 9h14v10H5zM12 9V5M9 13.500v1M15 13.500v1", friends: "M9 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM3 19c0-3.500 2.500-5 6-5s6 1.500 6 5M16 5.500a3 3 0 0 1 0 5.200M17.500 14.300c2.200.6 3.500 2 3.500 4.700",
  cup: "M7 4h10v6a5 5 0 0 1-10 0zM7 6H4c0 3 1 5 3.500 5M17 6h3c0 3-1 5-3.500 5M12 15v3M8 20h8", book: "M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3zM5 17a3 3 0 0 1 3-3h11", clock: "M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16zM12 8v4l3 2", play: "M8 5l11 7-11 7z", pause: "M8 5v14M16 5v14", step: "M6 5l9 7-9 7zM18 5v14", learn: "M3 9l9-4 9 4-9 4zM7 11v5c3 2 7 2 10 0v-5", door: "M10 4H5v16h5M14 8l4 4-4 4M18 12H9",
};
export const Icon = ({ n }: { n: string }) => (
  <svg className="icon" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d={PATHS[n]} /></svg>
);

type BtnProps = React.ButtonHTMLAttributes<HTMLButtonElement> & { kind?: "main" | "plain" | "ghost" | "danger"; icon?: string };
export function Btn({ kind = "plain", icon, children, onClick, className = "", ...rest }: BtnProps) {
  return (
    <button type="button" {...rest} className={`btn ${kind} ${className}`} onClick={(e) => { play("tap"); onClick?.(e); }}>
      {icon && <Icon n={icon} />}{children}
    </button>
  );
}

/** Dùng <dialog> gốc của trình duyệt: tự giữ tiêu điểm bên trong và đóng bằng Esc. */
export function Sheet({ title, onClose, children, wide }: { title: string; onClose: () => void; children: ReactNode; wide?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null);
  const { t } = usePrefs();
  useEffect(() => { const d = ref.current!; if (!d.open) d.showModal(); return () => d.close(); }, []);
  return (
    <dialog ref={ref} className={wide ? "sheet wide" : "sheet"} aria-label={title} onCancel={(e) => { e.preventDefault(); onClose(); }}
      onClick={(e) => { if (e.target === ref.current) onClose(); }}>
      <div className="sheet-in">
        <header><h2>{title}</h2><button type="button" className="x" aria-label={t.close} onClick={onClose}><Icon n="close" /></button></header>
        {children}
      </div>
    </dialog>
  );
}
export function Choice<T extends string | number>({ label, value, options, onChange }: { label: string; value: T; options: { v: T; label: string; sub?: string }[]; onChange: (v: T) => void }) {
  return (
    <fieldset className="choice"><legend>{label}</legend>
      <div>{options.map((o) => (
        <label key={o.v} className={o.v === value ? "on" : ""}>
          <input type="radio" name={label} checked={o.v === value} onChange={() => { play("tap"); onChange(o.v); }} /><b>{o.label}</b>{o.sub && <small>{o.sub}</small>}
        </label>))}
      </div>
    </fieldset>
  );
}
export function Toggle({ label, value, onChange }: { label: string; value: boolean; onChange: (v: boolean) => void }) {
  return <label className="toggle"><span>{label}</span><input type="checkbox" role="switch" checked={value} onChange={(e) => { onChange(e.target.checked); play("tap"); }} /></label>;
}
