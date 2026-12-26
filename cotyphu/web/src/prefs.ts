import { createContext, useContext, useEffect, useMemo, useState } from "react";
import { DICTS, money, type Dict, type Lang } from "./i18n.ts";
import { setSound } from "./sound.ts";

export function load<T>(key: string, fallback: T): T {
  try { const v = localStorage.getItem(`ctp.${key}`); return v === null ? fallback : (JSON.parse(v) as T); } catch { return fallback; }
}
export function store(key: string, v: unknown): void {
  try { if (v === null) localStorage.removeItem(`ctp.${key}`); else localStorage.setItem(`ctp.${key}`, JSON.stringify(v)); } catch { /* chế độ riêng tư hoặc hết chỗ */ }
}
export type Prefs = { lang: Lang; sound: boolean; calm: boolean; fast: boolean };
type Ctx = Prefs & { t: Dict; m: (n: number) => string; set: (p: Partial<Prefs>) => void };

export const PrefsContext = createContext<Ctx>(null!);
export const usePrefs = (): Ctx => useContext(PrefsContext);
export function usePrefsState(): Ctx {
  const [p, setP] = useState<Prefs>(() => load("prefs", {
    lang: navigator.language.startsWith("vi") ? "vi" : navigator.language.startsWith("en") ? "en" : "vi",
    sound: true, calm: matchMedia("(prefers-reduced-motion: reduce)").matches, fast: false,
  }));
  useEffect(() => {
    store("prefs", p); setSound(p.sound);
    document.documentElement.lang = p.lang;
    document.documentElement.classList.toggle("calm", p.calm);
  }, [p]);
  return useMemo(() => ({ ...p, t: DICTS[p.lang], m: (n) => money(p.lang, n), set: (x) => setP((o) => ({ ...o, ...x })) }), [p]);
}
