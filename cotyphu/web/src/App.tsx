import { PRESETS, type BotLevel, type Rules } from "@ctp/engine";
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { Chat, Game } from "./Game.tsx";
import { api, net, type Mode, type User } from "./net.ts";
import { PrefsContext, load, store, usePrefs, usePrefsState } from "./prefs.ts";
import { LocalSession, ReplaySession, type LocalMatch, type Record_ } from "./session.ts";
import { Btn, Cat, Choice, Icon, Sheet, Toggle } from "./ui.tsx";

type Page = { k: "home" | "bot" | "online" | "ranked" | "board" | "history" | "rules" } | { k: "local"; s: LocalSession } | { k: "replay"; rec: Record_ };
const BOTS = ["Mướp", "Tam Thể", "Mun"];
const CUSTOM: Rules = { ...PRESETS.classic, maxRounds: 25, dealt: 2 };
const pageFor = (code: string | null): Page => (code ? { k: "online" } : { k: "home" });
const inviteCode = (): string | null => /^\/r\/([A-Za-z0-9]{6})$/.exec(location.pathname)?.[1]?.toUpperCase() ?? null;

export function App() {
  const prefs = usePrefsState(), { t } = prefs;
  const [invite, setInvite] = useState(inviteCode);
  const [page, setPage] = useState<Page>(() => pageFor(invite));
  const [user, setUser] = useState<User | null>(null);
  const [settings, setSettings] = useState(false);
  const [toast, setToast] = useState<{ id: number; text: string } | null>(null);
  const online = useSyncExternalStore(net.subscribe, net.snapshot);

  const say = useCallback((text: string) => setToast({ id: Date.now(), text }), []);
  const oops = useCallback((code: string) => say(t.err[code] ?? t.err.other!), [say, t]);
  useEffect(() => { if (!toast) return; const h = setTimeout(() => setToast(null), 3500); return () => clearTimeout(h); }, [toast]);
  useEffect(() => { net.onError = oops; if (page.k === "local") page.s.onError = oops; }, [oops, page]);
  useEffect(() => { api<{ user: User | null }>("/api/me").then((r) => { setUser(r.user); if (r.user) net.connect(); }, () => {}); }, []);
  // Đang có ván online dở (vừa tải lại trang) thì đưa thẳng vào ván.
  useEffect(() => { if (online.room) setPage((p) => (p.k === "online" || p.k === "local" ? p : { k: "online" })); }, [online.room]);

  const home = () => { if (location.pathname !== "/") history.replaceState(null, "", "/"); setInvite(null); setPage({ k: "home" }); };
  const local = (s: LocalSession) => { s.onError = oops; setPage({ k: "local", s }); };
  const gate = (child: ReactNode) => (user ? child : <Shell title={t.yourName} onBack={home}><NameForm onDone={(u) => { setUser(u); net.connect(); }} oops={oops} /></Shell>);
  const openSettings = () => setSettings(true);

  let view: ReactNode;
  switch (page.k) {
    case "home": view = <Home user={user} go={setPage} local={local} openSettings={openSettings} />; break;
    case "bot": view = <BotSetup name={user?.name ?? t.you} onBack={home} local={local} />; break;
    case "local": view = <LocalGame key={page.s.rec.seed.join()} s={page.s} onHome={() => { page.s.stop(); home(); }} again={() => setPage({ k: "bot" })} watch={(rec) => setPage({ k: "replay", rec })} openSettings={openSettings} />; break;
    case "online": view = gate(<Online invite={invite} clearInvite={() => setInvite(null)} onHome={home} say={say} openSettings={openSettings} watch={(rec) => setPage({ k: "replay", rec })} oops={oops} />); break;
    case "ranked": view = gate(<Ranked onHome={home} onBots={() => setPage({ k: "bot" })} />); break;
    case "board": view = <Leaderboard me={user?.id} onBack={home} />; break;
    case "history": view = <History signedIn={!!user} onBack={home} watch={(rec) => setPage({ k: "replay", rec })} oops={oops} />; break;
    case "rules": view = <Shell title={t.rulesPage} onBack={home}><div className="rules">{t.rules.map(([h, p]) => <section key={h}><h2>{h}</h2><p>{p}</p></section>)}</div></Shell>; break;
    case "replay": view = <Replay rec={page.rec} onBack={home} openSettings={openSettings} />; break;
  }
  return (
    <PrefsContext.Provider value={prefs}>
      <main>{view}</main>
      {settings && <Settings user={user} onUser={setUser} oops={oops} onClose={() => setSettings(false)} />}
      <div className="toasts" role="alert">{toast && <p key={toast.id}>{toast.text}</p>}</div>
    </PrefsContext.Provider>);
}

function Shell({ title, onBack, children }: { title: string; onBack: () => void; children: ReactNode }) {
  const { t } = usePrefs();
  const h = useRef<HTMLHeadingElement>(null);
  useEffect(() => { h.current?.focus(); scrollTo(0, 0); }, []);
  return <div className="page"><header className="bar"><button type="button" className="x" aria-label={t.back} onClick={onBack}><Icon n="back" /></button><h1 ref={h} tabIndex={-1}>{title}</h1></header><div className="page-in">{children}</div></div>;
}

function Home({ user, go, local, openSettings }: { user: User | null; go: (p: Page) => void; local: (s: LocalSession) => void; openSettings: () => void }) {
  const { t, lang, set } = usePrefs();
  const [saved] = useState(() => !!load("save", null));
  const [fresh] = useState(() => !load("learned", false));
  const learn = () => { store("learned", true); local(LocalSession.guided(t.you, BOTS[0]!)); };
  const card = (icon: string, title: string, sub: string, on: () => void, cls = "") => (
    <button type="button" className={`card ${cls}`} onClick={on}><Icon n={icon} /><b>{title}</b><small>{sub}</small></button>);
  return (
    <div className="home">
      <header className="hero">
        <div className="top"><button type="button" className="lang" onClick={() => set({ lang: lang === "vi" ? "en" : "vi" })} lang={lang === "vi" ? "en" : "vi"}>{lang === "vi" ? "English" : "Tiếng Việt"}</button>
          <button type="button" className="x" aria-label={t.settings} onClick={openSettings}><Icon n="gear" /></button></div>
        <div className="cats" aria-hidden="true">{[3, 0, 1, 2].map((p) => <Cat key={p} p={p} />)}</div>
        <h1>{t.title}</h1><p>{t.tagline}</p>
        {user && <p className="hello"><b>{user.name}</b> · {t.mmr} {user.mmr}</p>}
      </header>
      <nav className="cards" aria-label={t.title}>
        {saved && card("play", t.resume, t.quitLocal, () => { const s = LocalSession.resume(); if (s) local(s); }, "wide gold")}
        {fresh && !saved && card("learn", t.learn, t.learnSub, learn, "wide gold")}
        {card("friends", t.playFriends, t.playFriendsSub, () => go({ k: "online" }), "seal")}
        {card("bot", t.playBot, t.playBotSub, () => go({ k: "bot" }), "moss")}
        {card("cup", t.ranked, t.rankedSub, () => go({ k: "ranked" }), "wide deep")}
      </nav>
      <nav className="links">
        {!(fresh && !saved) && <Btn icon="learn" onClick={learn}>{t.learn}</Btn>}
        <Btn icon="book" onClick={() => go({ k: "rules" })}>{t.rulesPage}</Btn>
        <Btn icon="cup" onClick={() => go({ k: "board" })}>{t.leaderboard}</Btn>
        <Btn icon="clock" onClick={() => go({ k: "history" })}>{t.history}</Btn>
      </nav>
    </div>);
}

type Pick_ = Mode | "custom";
function RulesPicker({ value, onChange, online }: { value: Rules; onChange: (r: Rules) => void; online?: boolean }) {
  const { t, m } = usePrefs();
  const same = (a: Rules) => (Object.keys(a) as (keyof Rules)[]).every((k) => a[k] === value[k]);
  const [mode, setMode] = useState<Pick_>(same(PRESETS.quick) ? "quick" : same(PRESETS.classic) ? "classic" : "custom");
  const range = (k: "startCash" | "maxRounds" | "dealt" | "turnSeconds", label: string, min: number, max: number, step: number, fmt: (n: number) => string = String) => (
    <label className="slider"><span>{label} <b>{fmt(value[k])}</b></span><input type="range" min={min} max={max} step={step} value={value[k]} onChange={(e) => onChange({ ...value, [k]: Number(e.target.value) })} /></label>);
  return (<>
    <Choice label={t.mode} value={mode} onChange={(v) => { setMode(v); onChange({ ...(v === "custom" ? CUSTOM : PRESETS[v]) }); }}
      options={[{ v: "quick", label: t.quick, sub: t.quickSub }, { v: "classic", label: t.classic, sub: t.classicSub }, { v: "custom", label: t.custom }]} />
    {mode === "custom" && <div className="custom">
      {range("startCash", t.startCash, 500, 3000, 100, m)}{range("maxRounds", t.maxRounds, 5, 80, 5)}{range("dealt", t.dealt, 0, 4, 1)}
      {online && range("turnSeconds", t.turnSeconds, 15, 120, 5)}
      <Toggle label={t.auctionRule} value={value.auction} onChange={(v) => onChange({ ...value, auction: v })} />
      <Toggle label={t.potRule} value={value.festivalPot} onChange={(v) => onChange({ ...value, festivalPot: v })} />
    </div>}
  </>);
}

/** Giữ bản luật tại máy chủ phòng, vì chờ server phản hồi thì thanh kéo sẽ giật về giá trị cũ. Gửi gộp để kéo nhanh không vượt giới hạn tin nhắn. */
function HostControls({ initial, seats }: { initial: Rules; seats: number }) {
  const { t } = usePrefs();
  const [rules, setRules] = useState(initial);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const change = (r: Rules) => {
    setRules(r);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => net.send({ t: "rules", rules: r }), 250);
  };
  const start = () => { clearTimeout(timer.current); net.send({ t: "rules", rules }); net.send({ t: "start" }); };
  return (<>
    <RulesPicker online value={rules} onChange={change} />
    {seats < 2 && <p>{t.needTwo}</p>}
    <Btn kind="main" className="big" disabled={seats < 2} onClick={start}>{t.start}</Btn>
  </>);
}

function BotSetup({ name, onBack, local }: { name: string; onBack: () => void; local: (s: LocalSession) => void }) {
  const { t } = usePrefs();
  const [n, setN] = useState(() => load("bot.n", 2));
  const [level, setLevel] = useState<BotLevel>(() => load("bot.level", "easy"));
  const [rules, setRules] = useState<Rules>(() => load("bot.rules", { ...PRESETS.quick }));
  const go = () => {
    store("bot.n", n); store("bot.level", level); store("bot.rules", rules);
    local(LocalSession.create(name, BOTS.slice(0, n).map((b) => ({ name: b, level })), rules));
  };
  return (
    <Shell title={t.playBot} onBack={onBack}>
      <Choice label={t.opponents} value={n} onChange={setN} options={[1, 2, 3].map((v) => ({ v, label: String(v) }))} />
      <Choice label={t.level} value={level} onChange={setLevel} options={(["easy", "medium", "hard"] as const).map((v) => ({ v, label: t.levels[v] }))} />
      <RulesPicker value={rules} onChange={setRules} />
      <Btn kind="main" className="big" onClick={go}>{t.start}</Btn>
    </Shell>);
}

function LocalGame({ s, onHome, again, watch, openSettings }: { s: LocalSession; onHome: () => void; again: () => void; watch: (r: Record_) => void; openSettings: () => void }) {
  const { t } = usePrefs();
  const seats = useMemo(() => s.rec.players.map((p) => ({ name: p.name, bot: p.bot, online: true, auto: false })), [s]);
  useEffect(() => () => s.stop(), [s]);
  return <Game session={s} seats={seats} tutorial={s.tutorial} onQuit={onHome} onSettings={openSettings}
    result={() => <div className="row"><Btn kind="main" onClick={again}>{t.again}</Btn>{!s.tutorial && <Btn onClick={() => watch(s.rec)}>{t.watch}</Btn>}<Btn onClick={onHome}>{t.home}</Btn></div>} />;
}

function NameForm({ initial = "", onDone, oops }: { initial?: string; onDone: (u: User) => void; oops: (c: string) => void }) {
  const { t } = usePrefs();
  const [name, setName] = useState(initial);
  const [busy, setBusy] = useState(false);
  const go = async () => {
    setBusy(true);
    try { onDone((await api<{ user: User }>("/api/guest", { name })).user); } catch (e) { const c = (e as Error).message; if (c === "bad_name") oops(c); else setErr(true); }
    setBusy(false);
  };
  const [err, setErr] = useState(false);
  return (
    <form className="name" onSubmit={(e) => { e.preventDefault(); void go(); }}>
      <label htmlFor="name">{t.yourName}</label>
      <input id="name" value={name} maxLength={20} placeholder={t.namePh} autoComplete="nickname" onChange={(e) => setName(e.target.value)} />
      <small>{t.nameHint}</small>{err && <p className="warn">{t.noServer}</p>}
      <Btn kind="main" type="submit" disabled={busy || !name.trim()}>{initial ? t.save : t.go}</Btn>
    </form>);
}

function Online({ invite, clearInvite, onHome, say, openSettings, watch, oops }: {
  invite: string | null; clearInvite: () => void; onHome: () => void; say: (s: string) => void; openSettings: () => void; watch: (r: Record_) => void; oops: (c: string) => void;
}) {
  const { t } = usePrefs();
  const { link, room, started, result } = useSyncExternalStore(net.subscribe, net.snapshot);
  const [code, setCode] = useState("");
  const [rules, setRules] = useState<Rules>({ ...PRESETS.quick });
  useEffect(() => { net.connect(); }, []);
  useEffect(() => { if (link === "on" && invite) { net.send({ t: "join", code: invite }); clearInvite(); } }, [link, invite, clearInvite]);
  const playing = started && !!room && room.status !== "waiting";
  // Phiên chỉ tạo lại khi sang ván khác, không tạo lại mỗi lần phòng cập nhật.
  const session = useMemo(() => (playing ? net.session() : null), [playing, room?.code]);
  const leave = () => { net.send({ t: "leave" }); onHome(); };

  if (session && room) return (
    <Game session={session} seats={room.seats} onQuit={leave} onSettings={openSettings}
      result={() => <>
        {result && Object.keys(result.deltas).length > 0 && <p className="delta">{t.mmr} <b>{(result.deltas[net.id] ?? 0) >= 0 ? "+" : "−"}{Math.abs(result.deltas[net.id] ?? 0)}</b></p>}
        <div className="row">
          {!room.ranked && <Btn kind="main" onClick={() => net.send({ t: "rematch" })}>{t.again}</Btn>}
          {result && <Btn onClick={() => api<{ match: Record_ }>(`/api/matches/${result.matchId}`).then((r) => { net.send({ t: "leave" }); watch(r.match); }, () => oops("other"))}>{t.watch}</Btn>}
          <Btn onClick={leave}>{t.home}</Btn>
        </div></>} />);

  if (room) {
    const host = room.host === net.id, url = `${location.origin}/r/${room.code}`;
    return (
      <Shell title={t.room} onBack={leave}>
        <div className="ticket"><small>{t.roomCode}</small><output>{room.code}</output><p>{t.shareHint}</p>
          <Btn onClick={() => navigator.clipboard?.writeText(url).then(() => say(t.copied), () => say(url)) ?? say(url)}>{t.copyLink}</Btn></div>
        <ul className="seats">{Array.from({ length: 4 }, (_, i) => {
          const s = room.seats[i];
          return s ? <li key={s.id}><Cat p={i} /><span><b>{s.name}{s.id === net.id ? ` (${t.you})` : ""}</b><small>{s.id === room.host ? t.host : s.bot ? t.levels[s.bot] : s.online ? `${t.mmr} ${s.mmr}` : t.away}</small></span>
            {host && s.id !== net.id && <Btn kind="ghost" onClick={() => net.send({ t: "kick", id: s.id })}>{t.kick}</Btn>}</li>
            : <li key={i} className="empty"><span>{t.emptySeat}</span>{host && i === room.seats.length && (["easy", "medium", "hard"] as const).map((l) => <Btn key={l} aria-label={`${t.addBot}: ${t.levels[l]}`} icon="bot" onClick={() => net.send({ t: "addBot", level: l })}>{t.levels[l]}</Btn>)}</li>;
        })}</ul>
        {host ? <HostControls key={room.code} initial={room.rules} seats={room.seats.length} /> : <p className="wait">{t.waitingHost}</p>}
        <section className="lobby-chat"><h2>{t.chat}</h2><Chat /></section>
      </Shell>);
  }
  return (
    <Shell title={t.playFriends} onBack={onHome}>
      {link !== "on" && <p className="netbar" role="status">{link === "replaced" ? t.err.replaced : link === "lost" ? t.offline : t.connecting}</p>}
      {link === "replaced" && <Btn onClick={() => net.connect()}>{t.retry}</Btn>}
      <form className="name" onSubmit={(e) => { e.preventDefault(); net.send({ t: "join", code }); }}>
        <label htmlFor="code">{t.roomCode}</label>
        <input id="code" className="code" value={code} maxLength={6} placeholder={t.codePh} autoComplete="off" autoCapitalize="characters" spellCheck={false} onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ""))} />
        <Btn kind="main" type="submit" disabled={code.length !== 6 || link !== "on"}>{t.joinRoom}</Btn>
      </form>
      <section className="create"><RulesPicker online value={rules} onChange={setRules} />
        <Btn className="big" kind="main" disabled={link !== "on"} onClick={() => net.send({ t: "create", rules })}>{t.createRoom}</Btn></section>
    </Shell>);
}

function Ranked({ onHome, onBots }: { onHome: () => void; onBots: () => void }) {
  const { t } = usePrefs();
  const { link, queue } = useSyncExternalStore(net.subscribe, net.snapshot);
  const [mode, setMode] = useState<Mode>("quick");
  const [, tick] = useState(0);
  useEffect(() => { net.connect(); const h = setInterval(() => tick((x) => x + 1), 1000); return () => { clearInterval(h); if (net.state.queue) net.send({ t: "unqueue" }); }; }, []);
  const secs = queue ? Math.floor((Date.now() - queue.since) / 1000) : 0;
  return (
    <Shell title={t.ranked} onBack={onHome}>
      {link !== "on" && <p className="netbar" role="status">{link === "lost" ? t.offline : t.connecting}</p>}
      {queue ? <div className="finding" role="status"><div className="cats">{[0, 1, 2, 3].map((p) => <Cat key={p} p={p} />)}</div><h2>{t.finding}</h2><p aria-live="off">{t.findingSub(queue.size, secs)}</p>
        <p>{secs > 40 ? t.findingLong : t.findingTip}</p><div className="row"><Btn onClick={() => net.send({ t: "unqueue" })}>{t.cancel}</Btn>{secs > 40 && <Btn kind="main" onClick={onBots}>{t.playBot}</Btn>}</div></div>
        : <><Choice label={t.mode} value={mode} onChange={setMode} options={[{ v: "quick", label: t.quick, sub: t.quickSub }, { v: "classic", label: t.classic, sub: t.classicSub }]} />
          <Btn kind="main" className="big" disabled={link !== "on"} onClick={() => net.send({ t: "queue", mode })}>{t.start}</Btn></>}
    </Shell>);
}

function useFetch<T>(path: string | null) {
  const [data, setData] = useState<T | null>(null);
  const [failed, setFailed] = useState(false);
  const run = useCallback(() => { setFailed(false); if (path) api<T>(path).then(setData, () => setFailed(true)); }, [path]);
  useEffect(run, [run]);
  return { data, failed, run };
}
function Leaderboard({ me, onBack }: { me: string | undefined; onBack: () => void }) {
  const { t } = usePrefs();
  const { data, failed, run } = useFetch<{ top: User[] }>("/api/leaderboard");
  return (
    <Shell title={t.leaderboard} onBack={onBack}>
      {failed ? <div className="empty-note"><p>{t.failed}</p><Btn onClick={run}>{t.retry}</Btn></div> : !data ? <p>{t.loading}</p> : !data.top.length ? <p className="empty-note">{t.lbEmpty}</p>
        : <table className="lb"><thead><tr><th>#</th><th>{t.players}</th><th>{t.mmr}</th><th>{t.lbGames}</th><th>{t.lbWins}</th></tr></thead>
          <tbody>{data.top.map((u, i) => <tr key={u.id} className={u.id === me ? "me" : ""}><td>{i + 1}</td><td>{u.name}</td><td><b>{u.mmr}</b></td><td>{u.games}</td><td>{u.wins}</td></tr>)}</tbody></table>}
    </Shell>);
}
type Summary = { id: string; ranked: boolean; place: number; delta: number; players: string[]; finishedAt: string };
function History({ signedIn, onBack, watch, oops }: { signedIn: boolean; onBack: () => void; watch: (r: Record_) => void; oops: (c: string) => void }) {
  const { t, lang } = usePrefs();
  const { data } = useFetch<{ matches: Summary[] }>(signedIn ? "/api/matches" : null);
  const rows = [
    ...load<LocalMatch[]>("matches", []).map((x) => ({ id: x.id, at: x.at, tag: t.botTag, place: x.ranking!.indexOf(0) + 1, delta: 0, players: x.players.map((p) => p.name), open: () => watch(x) })),
    ...(data?.matches ?? []).map((x) => ({ id: x.id, at: x.finishedAt, tag: x.ranked ? t.rankedTag : t.onlineTag, place: x.place, delta: x.delta, players: x.players, open: () => { api<{ match: Record_ }>(`/api/matches/${x.id}`).then((r) => watch(r.match), () => oops("other")); } })),
  ].sort((a, b) => b.at.localeCompare(a.at));
  return (
    <Shell title={t.history} onBack={onBack}>
      {!rows.length && <p className="empty-note">{t.histEmpty}</p>}
      <ul className="hist">{rows.map((r) => <li key={r.id}><b className={r.place === 1 ? "first" : ""}>{t.place(r.place)}</b><span><b>{r.players.join(", ")}</b><small>{r.tag} · {new Date(r.at).toLocaleString(lang === "vi" ? "vi-VN" : "en-GB", { dateStyle: "medium", timeStyle: "short" })}{r.delta ? ` · ${r.delta > 0 ? "+" : "−"}${Math.abs(r.delta)}` : ""}</small></span><Btn icon="play" onClick={r.open}>{t.watch}</Btn></li>)}</ul>
    </Shell>);
}

function Replay({ rec, onBack, openSettings }: { rec: Record_; onBack: () => void; openSettings: () => void }) {
  const { t } = usePrefs();
  const [run, setRun] = useState(0);
  const s = useMemo(() => new ReplaySession(rec), [rec, run]);
  const [on, setOn] = useState(true);
  const [at, setAt] = useState(0);
  const auto = useRef(on);
  auto.current = on;
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const step = useCallback(() => { clearTimeout(timer.current); s.step(); setAt(s.at); }, [s]);
  // Game gọi idle() mỗi khi diễn xong một nước.
  const feed = useMemo(() => Object.assign(s, { idle: () => { clearTimeout(timer.current); if (auto.current && !s.done) timer.current = setTimeout(step, 350); } }), [s, step]);
  useEffect(() => { if (on) feed.idle(); else clearTimeout(timer.current); return () => clearTimeout(timer.current); }, [on, feed]);
  const seats = useMemo(() => rec.players.map((p) => ({ name: p.name, bot: p.bot, online: true, auto: false })), [rec]);
  return <Game key={run} session={feed} seats={seats} onQuit={onBack} onSettings={openSettings} footer={
    <div className="prompt"><progress max={rec.log.length} value={at} aria-label={t.replay} />
      <div className="row"><Btn kind="main" icon={on ? "pause" : "play"} onClick={() => setOn(!on)}>{on ? t.pause : t.play}</Btn><Btn icon="step" disabled={on || s.done} onClick={step}>{t.step}</Btn><Btn onClick={() => { setRun(run + 1); setAt(0); setOn(true); }}>{t.restart}</Btn></div></div>} />;
}

function Settings({ user, onUser, onClose, oops }: { user: User | null; onUser: (u: User) => void; onClose: () => void; oops: (c: string) => void }) {
  const { t, lang, sound, calm, fast, set } = usePrefs();
  return (
    <Sheet title={t.settings} onClose={onClose}>
      <Choice label={t.language} value={lang} onChange={(v) => set({ lang: v })} options={[{ v: "vi", label: "Tiếng Việt" }, { v: "en", label: "English" }]} />
      <Toggle label={t.sound} value={sound} onChange={(v) => set({ sound: v })} />
      <Toggle label={t.fast} value={fast} onChange={(v) => set({ fast: v })} />
      <Toggle label={t.motion} value={calm} onChange={(v) => set({ calm: v })} />
      {user && <NameForm key={user.id} initial={user.name} onDone={(u) => { onUser(u); onClose(); }} oops={oops} />}
    </Sheet>);
}
