import { BOT_LEVELS, MAX_PLAYERS, MIN_PLAYERS, PRESETS, type Rules } from "@ctp/engine";
import { LIMITS } from "@ctp/protocol";
import { useEffect, useMemo, useRef, useState } from "react";
import { useApp } from "../app.ts";
import { Chat } from "../Chat.tsx";
import { Game } from "../game/Game.tsx";
import { inviteUrl } from "../host.ts";
import { LinkBar } from "../LinkBar.tsx";
import { net, onlineSession, useNet } from "../net.ts";
import { usePrefs } from "../prefs.ts";
import { RulesPicker } from "../RulesPicker.tsx";
import { Shell } from "../Shell.tsx";
import { Btn, Face } from "../ui.tsx";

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
    {seats < MIN_PLAYERS && <p>{t.needTwo}</p>}
    <Btn kind="main" className="big" disabled={seats < MIN_PLAYERS} onClick={start}>{t.start}</Btn>
  </>);
}

export function Online({ invite, clearInvite }: { invite: string | null; clearInvite: () => void }) {
  const { t } = usePrefs(), { home, go, say, loadMatch } = useApp();
  const { link, id, room, started, result, pending, deadline } = useNet();
  const [code, setCode] = useState("");
  const [rules, setRules] = useState<Rules>({ ...PRESETS.quick });
  useEffect(() => { net.connect(); }, []);
  useEffect(() => { if (link === "on" && invite) { net.send({ t: "join", code: invite }); clearInvite(); } }, [link, invite, clearInvite]);
  const playing = started && !!room && room.status !== "waiting";
  // Phiên chỉ tạo lại khi sang ván khác, không tạo lại mỗi lần phòng cập nhật.
  const session = useMemo(() => (playing ? onlineSession() : null), [playing, room?.code]);
  const leave = () => { net.send({ t: "leave" }); home(); };

  if (session && room) return (
    <Game session={session} seats={room.seats} onQuit={leave}
      live={{ connected: link === "on", pending, deadline, comeBack: () => net.connectAgain(), chat: { count: room.chat.length, panel: <Chat /> } }}
      result={<>
        {result && Object.keys(result.deltas).length > 0 && <p className="delta">{t.mmr} <b>{(result.deltas[id] ?? 0) >= 0 ? "+" : "−"}{Math.abs(result.deltas[id] ?? 0)}</b></p>}
        <div className="row">
          {!room.ranked && <Btn kind="main" onClick={() => net.send({ t: "rematch" })}>{t.again}</Btn>}
          {result && <Btn onClick={() => loadMatch(result.matchId).then((record) => { if (record) { net.send({ t: "leave" }); go({ k: "replay", record }); } })}>{t.watch}</Btn>}
          <Btn onClick={leave}>{t.home}</Btn>
        </div></>} />);

  if (room) {
    const host = room.host === id, url = inviteUrl(room.code, "phong", "/r/");
    return (
      <Shell title={t.room} onBack={leave}>
        <div className="ticket"><small>{t.roomCode}</small><output>{room.code}</output><p>{t.shareHint}</p>
          <Btn onClick={() => navigator.clipboard?.writeText(url).then(() => say(t.copied), () => say(url)) ?? say(url)}>{t.copyLink}</Btn></div>
        <ul className="seats">{Array.from({ length: MAX_PLAYERS }, (_, i) => {
          const s = room.seats[i];
          return s ? <li key={s.id}><Face p={i} src={s.avatar} /><span><b>{s.name}{s.id === id ? ` (${t.you})` : ""}</b><small>{s.id === room.host ? t.host : s.bot ? t.levels[s.bot] : s.online ? `${t.mmr} ${s.mmr}` : t.away}</small></span>
            {host && s.id !== id && <Btn kind="ghost" onClick={() => net.send({ t: "kick", id: s.id })}>{t.kick}</Btn>}</li>
            : <li key={i} className="empty"><span>{t.emptySeat}</span>{host && i === room.seats.length && BOT_LEVELS.map((l) => <Btn key={l} aria-label={`${t.addBot}: ${t.levels[l]}`} icon="bot" onClick={() => net.send({ t: "addBot", level: l })}>{t.levels[l]}</Btn>)}</li>;
        })}</ul>
        {host ? <HostControls key={room.code} initial={room.rules} seats={room.seats.length} /> : <p className="wait">{t.waitingHost}</p>}
        <section className="lobby-chat"><h2>{t.chat}</h2><Chat /></section>
      </Shell>);
  }
  return (
    <Shell title={t.playFriends}>
      <LinkBar />
      {link === "replaced" && <Btn onClick={() => net.connect()}>{t.retry}</Btn>}
      <form className="name" onSubmit={(e) => { e.preventDefault(); net.send({ t: "join", code }); }}>
        <label htmlFor="code">{t.roomCode}</label>
        <input id="code" className="code" value={code} maxLength={LIMITS.roomCode} placeholder={t.codePh} autoComplete="off" autoCapitalize="characters" spellCheck={false} onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ""))} />
        <Btn kind="main" type="submit" disabled={code.length !== LIMITS.roomCode || link !== "on"}>{t.joinRoom}</Btn>
      </form>
      <section className="create"><RulesPicker online value={rules} onChange={setRules} />
        <Btn className="big" kind="main" disabled={link !== "on"} onClick={() => net.send({ t: "create", rules })}>{t.createRoom}</Btn></section>
    </Shell>);
}
