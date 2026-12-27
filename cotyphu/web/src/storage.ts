/** localStorage có tiền tố, không ném lỗi khi trình duyệt chặn. */
export function load<T>(key: string, fallback: T): T {
  try { const v = localStorage.getItem(`ctp.${key}`); return v === null ? fallback : (JSON.parse(v) as T); } catch { return fallback; }
}
export function store(key: string, v: unknown): void {
  try { if (v === null) localStorage.removeItem(`ctp.${key}`); else localStorage.setItem(`ctp.${key}`, JSON.stringify(v)); } catch { /* chế độ riêng tư hoặc hết chỗ */ }
}
