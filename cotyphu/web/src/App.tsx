import { LIMITS, type MatchRecord, type User } from "@ctp/protocol";
import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { AppContext, type AppActions, type Page } from "./app.ts";
import { errorText } from "./i18n.ts";
import { embedded, enterFromHost, tellHost } from "./host.ts";
import { NameForm } from "./NameForm.tsx";
import { api } from "./link.ts";
import { net, useNet } from "./net.ts";
import { BotSetup, LocalGame } from "./pages/Bot.tsx";
import { History } from "./pages/History.tsx";
import { Home } from "./pages/Home.tsx";
import { Leaderboard } from "./pages/Leaderboard.tsx";
import { Online } from "./pages/Online.tsx";
import { Ranked } from "./pages/Ranked.tsx";
import { Replay } from "./pages/Replay.tsx";
import { PrefsContext, usePrefsState } from "./prefs.ts";
import { Settings } from "./Settings.tsx";
import { Shell } from "./Shell.tsx";
import { Btn } from "./ui.tsx";

const INVITE = new RegExp(`^/r/([A-Za-z0-9]{${LIMITS.roomCode}})$`);
const inviteCode = (): string | null => INVITE.exec(location.pathname)?.[1]?.toUpperCase() ?? null;

export function App() {
  const prefs = usePrefsState(), { t } = prefs;
  const [invite, setInvite] = useState(inviteCode);
  const [page, setPage] = useState<Page>({ k: invite ? "online" : "home" });
  const [user, setUser] = useState<User | null>(null);
  /** Đang hỏi server xem mình là ai. */
  const [entry, setEntry] = useState<"asking" | "done" | "failed">("asking");
  const [settings, setSettings] = useState(false);
  const [toast, setToast] = useState<{ id: number; text: string } | null>(null);
  const { room } = useNet();

  const say = useCallback((text: string) => setToast({ id: Date.now(), text }), []);
  const oops = useCallback((code: string) => say(errorText(t, code)), [say, t]);
  const app = useMemo((): AppActions => ({
    user, setUser, say, oops, go: setPage, openSettings: () => setSettings(true),
    home: () => { if (location.pathname !== "/") history.replaceState(null, "", "/"); setInvite(null); setPage({ k: "home" }); },
    loadMatch: (id) => api<{ match: MatchRecord }>(`/api/matches/${id}`).then((r) => r.match, () => { oops("other"); return null; }),
  }), [user, say, oops]);

  useEffect(() => { if (!toast) return; const h = setTimeout(() => setToast(null), 3500); return () => clearTimeout(h); }, [toast]);
  useEffect(() => { net.onError = oops; }, [oops]);
  const enter = useCallback(() => {
    setEntry("asking");
    (embedded ? enterFromHost() : api<{ user: User | null }>("/api/me").then((r) => r.user))
      .then((u) => { setUser(u); setEntry("done"); if (u) net.connect(); }, () => setEntry("failed"));
  }, []);
  useEffect(enter, [enter]);
  // Đang có ván online dở (vừa tải lại trang) thì đưa thẳng vào ván.
  useEffect(() => { if (room) setPage((p) => (p.k === "local" || p.k === "lesson" || p.k === "online" ? p : { k: "online" })); }, [room]);

  /** Trang cần tài khoản: trong app thì dùng tài khoản app, ở trang riêng thì chỉ cần đặt tên. */
  const gate = (child: ReactNode) => {
    if (user) return child;
    if (!embedded) return <Shell title={t.yourName}><NameForm onDone={(u) => { setUser(u); net.connect(); }} /></Shell>;
    return (
      <Shell title={t.signIn}><div className="empty-note">
        {entry === "asking" ? <p role="status">{t.connecting}</p>
          : entry === "failed" ? <><p>{t.noServer}</p><Btn kind="main" onClick={enter}>{t.retry}</Btn></>
            : <><p>{t.signInWhy}</p><Btn kind="main" onClick={() => tellHost("login")}>{t.signIn}</Btn></>}
      </div></Shell>);
  };
  let view: ReactNode;
  switch (page.k) {
    case "home": view = <Home />; break;
    case "bot": view = <BotSetup />; break;
    case "local": case "lesson": view = <LocalGame key={page.s.record.seed.join()} s={page.s} lesson={page.k === "lesson"} />; break;
    case "online": view = gate(<Online invite={invite} clearInvite={() => setInvite(null)} />); break;
    case "ranked": view = gate(<Ranked />); break;
    case "board": view = <Leaderboard />; break;
    case "history": view = <History />; break;
    case "rules": view = <Shell title={t.rulesPage}><div className="rules">{t.rules.map(([h, p]) => <section key={h}><h2>{h}</h2><p>{p}</p></section>)}</div></Shell>; break;
    case "replay": view = <Replay record={page.record} />; break;
  }
  return (
    <PrefsContext.Provider value={prefs}><AppContext.Provider value={app}>
      <main>{view}</main>
      {settings && <Settings onClose={() => setSettings(false)} />}
      <div className="toasts" role="alert">{toast && <p key={toast.id}>{toast.text}</p>}</div>
    </AppContext.Provider></PrefsContext.Provider>);
}
