import { LIMITS, type User } from "@ctp/protocol";
import { useState } from "react";
import { useApp } from "./app.ts";
import { api } from "./link.ts";
import { usePrefs } from "./prefs.ts";
import { Btn } from "./ui.tsx";

export function NameForm({ initial = "", onDone }: { initial?: string; onDone: (u: User) => void }) {
  const { t } = usePrefs(), { oops } = useApp();
  const [name, setName] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(false);
  const go = async () => {
    setBusy(true);
    try { onDone((await api<{ user: User }>("/api/guest", { name })).user); } catch (e) { const c = (e as Error).message; if (c === "bad_name") oops(c); else setErr(true); }
    setBusy(false);
  };
  return (
    <form className="name" onSubmit={(e) => { e.preventDefault(); void go(); }}>
      <label htmlFor="name">{t.yourName}</label>
      <input id="name" value={name} maxLength={LIMITS.name} placeholder={t.namePh} autoComplete="nickname" onChange={(e) => setName(e.target.value)} />
      <small>{t.nameHint}</small>{err && <p className="warn">{t.noServer}</p>}
      <Btn kind="main" type="submit" disabled={busy || !name.trim()}>{initial ? t.save : t.go}</Btn>
    </form>);
}
