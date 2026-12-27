import { LIMITS, type User } from "@ctp/protocol";
import { DAILY_GIFT, type Profile } from "@ctp/protocol/tienlen";
import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { embedded, enterFromHost, tellHost } from "../../src/host.ts";
import { api } from "../../src/link.ts";
import { setSound } from "../../src/sound.ts";
import { load, store } from "../../src/storage.ts";
import { Cat } from "./Cat.tsx";
import { Hall } from "./Hall.tsx";
import { MeContext, type Me, type Page } from "./me.ts";
import { net, useNet } from "./net.ts";
import { RulesPage } from "./RulesPage.tsx";
import { Shop } from "./Shop.tsx";
import { play } from "./sound.ts";
import { Table } from "./Table.tsx";
import { errorText, xu } from "./text.ts";
import { Top } from "./Top.tsx";
import { Avatar, Btn, Coins, Icon, type IconName } from "./ui.tsx";

const INVITE = new RegExp(`^/tienlen/r/([A-Za-z0-9]{${LIMITS.roomCode}})$`);
const TABS: { k: Page; name: string; icon: IconName }[] = [{ k: "play", name: "Sảnh", icon: "cards" }, { k: "shop", name: "Shop", icon: "shop" }, { k: "top", name: "Đại gia", icon: "cup" }, { k: "rules", name: "Luật", icon: "book" }];
type Entry = "asking" | "guest" | "failed";

function SoundButton() {
  const [on, setOn] = useState(() => load("tienlen.sound", true));
  useEffect(() => { setSound(on); store("tienlen.sound", on); }, [on]);
  return <Btn kind="round" icon={on ? "sound" : "mute"} aria-label={on ? "Tắt tiếng" : "Bật tiếng"} onClick={() => setOn(!on)} />;
}
function NameForm({ onDone, say }: { onDone: (u: User) => void; say: (t: string) => void }) {
  const [name, setName] = useState("");
  const go = () => api<{ user: User }>("/api/guest", { name }).then((r) => onDone(r.user), () => say(errorText("other")));
  return (
    <form className="gate" onSubmit={(e) => { e.preventDefault(); void go(); }}>
      <label htmlFor="name">Mọi người gọi bạn là gì?</label>
      <input id="name" value={name} maxLength={LIMITS.name} placeholder="Tên của bạn" autoComplete="nickname" onChange={(e) => setName(e.target.value)} />
      <Btn kind="gold" type="submit" disabled={!name.trim()}>Vào chơi</Btn>
    </form>);
}

export function App() {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [entry, setEntry] = useState<Entry>("asking");
  const [page, setPage] = useState<Page>("play");
  const [invite, setInvite] = useState(() => INVITE.exec(location.pathname)?.[1]?.toUpperCase() ?? null);
  const [toast, setToast] = useState<{ id: number; text: string } | null>(null);
  const { link, room, result, id } = useNet();
  const say = useCallback((text: string) => setToast({ id: Date.now(), text }), []);

  const signIn = useCallback(async (u: User) => {
    setUser(u);
    setProfile((await api<{ profile: Profile }>("/tienlen/api/me")).profile);
    net.connect();
  }, []);
  const enter = useCallback(() => {
    setEntry("asking");
    (embedded ? enterFromHost() : api<{ user: User | null }>("/api/me").then((r) => r.user))
      .then((u) => (u ? signIn(u) : setEntry("guest"))).catch(() => setEntry("failed"));
  }, [signIn]);
  useEffect(enter, [enter]);
  useEffect(() => { net.onError = (code) => say(errorText(code)); }, [say]);
  useEffect(() => { if (!toast) return; const h = setTimeout(() => setToast(null), 3200); return () => clearTimeout(h); }, [toast]);
  useEffect(() => {
    if (link !== "on" || !invite) return;
    net.send({ t: "join", code: invite });
    setInvite(null);
    history.replaceState(null, "", "/tienlen/");
  }, [link, invite]);
  // Ghế của mình trong phòng luôn mang số xu mới nhất.
  const coins = room?.seats.find((s) => s.id === id)?.coins;
  useEffect(() => { if (coins !== undefined) setProfile((p) => p && { ...p, coins }); }, [coins]);
  useEffect(() => { if (result && Object.keys(result.deltas).length) api<{ profile: Profile }>("/tienlen/api/me").then((r) => setProfile(r.profile), () => {}); }, [result]);

  const me = useMemo((): Me | null => user && profile && {
    user, profile, say,
    update: (path, item) => api<{ profile: Profile }>(`/tienlen/api/${path}`, { item }).then((r) => { setProfile(r.profile); return true; }, (e: Error) => { say(errorText(e.message)); return false; }),
  }, [user, profile, say]);

  let view: ReactNode;
  if (!me) view = (
    <main className="hall"><div className="hero"><span className="host"><Cat coat="calico" mood={entry === "failed" ? "cry" : entry === "guest" ? "happy" : "calm"} /></span><h1>Tiến Lên</h1><p>Miền Nam, 2 đến 4 người</p></div>
      {entry === "asking" ? <p className="gate" role="status">Mèo đang trải bàn…</p>
        : entry === "failed" ? <div className="gate"><p>Chưa kết nối được với server.</p><Btn kind="gold" onClick={enter}>Thử lại</Btn></div>
          : embedded ? <div className="gate"><p>Đăng nhập Đảo Mèo để chơi bằng tên và ảnh của bạn.</p><Btn kind="gold" onClick={() => tellHost("login")}>Đăng nhập</Btn></div>
            : <NameForm say={say} onDone={(u) => void signIn(u).catch(() => setEntry("failed"))} />}
    </main>);
  else if (room) view = <Table key={room.code} room={room} />;
  else view = (
    <main className="hall">
      <header className="top">
        {embedded && <Btn kind="round" icon="close" aria-label="Đóng game" onClick={() => tellHost("close")} />}
        <Avatar name={me.user.name} src={me.user.avatar} frame={me.profile.look.frame} />
        <div className="who"><b>{me.user.name}</b><Coins n={me.profile.coins} /></div>
        {me.profile.giftReady && <Btn kind="gold" icon="gift" className="gift" onClick={() => void me.update("gift").then((ok) => { if (ok) { play("coins"); say(`Quà hôm nay: +${xu(DAILY_GIFT)} xu`); } })}>Nhận {xu(DAILY_GIFT)}</Btn>}
        <SoundButton />
      </header>
      {link === "replaced" ? <div className="netbar"><span>Game đang mở ở nơi khác.</span><Btn onClick={() => net.connect()}>Chơi ở đây</Btn></div>
        : link !== "on" && <p className="netbar" role="status">{link === "lost" ? "Mất kết nối. Đang nối lại…" : "Đang kết nối…"}</p>}
      <div className="page" key={page}>{page === "play" ? <Hall /> : page === "shop" ? <Shop /> : page === "top" ? <Top /> : <RulesPage />}</div>
      <nav>{TABS.map((t) => <button type="button" key={t.k} aria-current={t.k === page ? "page" : undefined} onClick={() => { play("tap"); setPage(t.k); }}><Icon n={t.icon} />{t.name}</button>)}</nav>
    </main>);
  return (
    <MeContext.Provider value={me!}>{view}
      <div className="toasts" role="alert">{toast && <p key={toast.id}>{toast.text}</p>}</div>
    </MeContext.Provider>);
}
