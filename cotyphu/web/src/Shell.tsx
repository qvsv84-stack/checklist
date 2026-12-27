import { useEffect, useRef, type ReactNode } from "react";
import { useApp } from "./app.ts";
import { usePrefs } from "./prefs.ts";
import { Icon } from "./ui.tsx";

/** Khung của mọi trang phụ. Không nói gì thì nút quay lại về trang chủ. */
export function Shell({ title, onBack, children }: { title: string; onBack?: () => void; children: ReactNode }) {
  const { t } = usePrefs(), { home } = useApp();
  const h = useRef<HTMLHeadingElement>(null);
  useEffect(() => { h.current?.focus(); scrollTo(0, 0); }, []);
  return <div className="page"><header className="bar"><button type="button" className="x" aria-label={t.back} onClick={onBack ?? home}><Icon n="back" /></button><h1 ref={h} tabIndex={-1}>{title}</h1></header><div className="page-in">{children}</div></div>;
}
