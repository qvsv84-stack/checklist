import type { BotLevel } from "@ctp/common";
import {
  MAX_PLAYERS, MIN_PLAYERS, STAKES, TURN_SECONDS, comboOf, isBomb, pointsOf, suggest, whyNot,
  type Card, type GameEvent, type View,
} from "@ctp/tienlen";
import { showMs, type Look, type Room, type Seat } from "@ctp/protocol/tienlen";
import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { inviteUrl } from "../../src/host.ts";
import { Burst } from "./Burst.tsx";
import { Back, Face } from "./Card.tsx";
import type { Mood } from "./Cat.tsx";
import { ChatSheet } from "./ChatSheet.tsx";
import { Hand } from "./Hand.tsx";
import { FELTS } from "./looks.tsx";
import { useMe } from "./me.ts";
import { net, useNet } from "./net.ts";
import { Result } from "./Result.tsx";
import { play } from "./sound.ts";
import { LEVELS, OUTS, comboName, errorText, placeName, xu } from "./text.ts";
import { Avatar, Btn, Chips, Coins } from "./ui.tsx";

type Spot = "me" | "right" | "top" | "left";
/** Lượt đi ngược chiều kim đồng hồ: người kế tiếp ngồi bên phải. */
const SPOTS: Record<number, Spot[]> = { 0: [], 1: ["top"], 2: ["right", "left"], 3: ["right", "top", "left"] };
type Pile = { key: number; from: Spot; cards: Card[] };
/** Những gì đang diễn trên bàn, ngoài trạng thái ván. */
type Stage = { piles: Pile[]; sweep: boolean; stamp: { key: number; points: number; by: number; hit: number } | null; burst: { key: number; kind: Look["win"] } | null; dealing: boolean; showResult: boolean };
const CLEAN: Stage = { piles: [], sweep: false, stamp: null, burst: null, dealing: false, showResult: false };
let serial = 0;

function useStage(spotOf: (p: number) => Spot, seatOf: (p: number) => Seat | undefined, me: number) {
  const [stage, setStage] = useState(CLEAN);
  const ctx = useRef({ spotOf, seatOf, me });
  ctx.current = { spotOf, seatOf, me };
  useEffect(() => {
    const timers = new Set<ReturnType<typeof setTimeout>>();
    const later = (ms: number, f: () => void) => { const t = setTimeout(() => { timers.delete(t); f(); }, ms); timers.add(t); };
    const patch = (p: Partial<Stage> | ((s: Stage) => Partial<Stage>)) => setStage((s) => ({ ...s, ...(typeof p === "function" ? p(s) : p) }));
    const show = (e: GameEvent, state: View) => {
      const { spotOf, seatOf, me } = ctx.current, cheer = (p: number) => ({ key: ++serial, kind: seatOf(p)?.look.win ?? "confetti" });
      switch (e.t) {
        case "deal": play("deal"); setStage({ ...CLEAN, dealing: true }); later(showMs(e), () => patch({ dealing: false, burst: state.instant && cheer(state.instant.p) })); break;
        case "play": {
          const key = ++serial;
          play(e.chop ? "chop" : "card");
          patch((s) => ({ piles: [...(s.sweep ? [] : s.piles), { key, from: spotOf(e.p), cards: e.cards }].slice(-3), sweep: false, stamp: e.chop ? { key, points: e.chop, by: e.p, hit: state.chop?.to ?? -1 } : s.stamp }));
          if (e.chop) later(showMs(e), () => patch((s) => (s.stamp?.key === key ? { stamp: null } : {})));
          break;
        }
        case "pass": play("pass"); break;
        case "clear": patch({ sweep: true }); later(showMs(e), () => patch((s) => (s.sweep ? { piles: [], sweep: false } : {}))); break;
        case "out": if (e.place === 1) { patch({ burst: cheer(e.p) }); if (e.p !== me) play("coins"); } break;
        case "over": {
          const place = me < 0 ? -1 : state.ranking!.indexOf(me);
          later(state.instant ? 3400 : 1300, () => { if (place >= 0) play(place === 0 ? "win" : "lose"); patch({ showResult: true }); });
        }
      }
    };
    /** Vừa vào hoặc vừa nối lại: dựng đúng bàn hiện tại, không diễn lại. */
    const sync = (state: View) => setStage({ ...CLEAN, piles: state.trick ? [{ key: ++serial, from: ctx.current.spotOf(state.trick.by), cards: state.trick.cards }] : [], showResult: state.phase === "over" });
    const already = net.current();
    if (already) sync(already);
    const stop = net.onUpdate(({ state, events }) => {
      if (!events.length) sync(state);
      for (const e of events) show(e, state);
    });
    return () => { stop(); for (const t of timers) clearTimeout(t); };
  }, []);
  return stage;
}

/** Đúng khi lượt này chỉ còn vài giây. */
const HURRY_MS = 5000;
function useHurry(deadline: number, running: boolean): boolean {
  const [late, setLate] = useState(0);
  useEffect(() => {
    if (!running) return;
    const h = setTimeout(() => setLate(deadline), Math.max(0, deadline - Date.now() - HURRY_MS));
    return () => clearTimeout(h);
  }, [deadline, running]);
  return running && late === deadline;
}
/** Vòng đếm giờ quanh ảnh của người đang đi. */
function Ring({ deadline, seconds }: { deadline: number; seconds: number }) {
  const left = Math.max(0, deadline - Date.now());
  return <span className="ring" key={deadline} style={{ animationDuration: `${left}ms`, "--from": Math.min(1, left / (seconds * 1000)) } as CSSProperties} />;
}
function useBubbles(room: Room) {
  const [shown, setShown] = useState<Record<string, { id: number; text: string }>>({});
  const seen = useRef(room.chat.at(-1)?.id ?? 0), last = room.chat.at(-1);
  useEffect(() => {
    if (!last || last.id <= seen.current) return;
    seen.current = last.id;
    setShown((s) => ({ ...s, [last.from]: last }));
    setTimeout(() => setShown((s) => { if (s[last.from]?.id !== last.id) return s; const { [last.from]: _, ...rest } = s; return rest; }), 3600);
  }, [last]);
  return shown;
}

export function Table({ room }: { room: Room }) {
  const { say, profile } = useMe(), { id, started, deadline, pending, link, result } = useNet();
  const [picked, setPicked] = useState<Card[]>([]);
  const [tip, setTip] = useState(0);
  const [chat, setChat] = useState(false);
  const bubbles = useBubbles(room);

  const view = started && room.status !== "waiting" ? net.current() : null;
  const me = view?.players.findIndex((p) => p.id === id) ?? -1, mine = view?.players[me];
  const ordered = room.seats.map((_, i) => room.seats[(room.seats.findIndex((s) => s.id === id) + i) % room.seats.length]!);
  const others = ordered.slice(1), spots = SPOTS[others.length]!;
  const spotOfId = (uid: string | undefined): Spot => spots[others.findIndex((s) => s.id === uid)] ?? "me";
  const stage = useStage((p) => spotOfId(net.current()?.players[p]?.id), (p) => room.seats.find((s) => s.id === net.current()?.players[p]?.id), me);

  const hand = mine?.hand ?? [], over = view?.phase === "over", myTurn = !!view && !over && view.turn === me;
  const chosen = picked.filter((c) => hand.includes(c));
  const tips = useMemo(() => (view && mine?.hand && !over && !mine.out ? suggest(view, me) : []), [view, me]);
  useEffect(() => { setTip(0); }, [view]);
  useEffect(() => { if (myTurn && !stage.dealing) { play("turn"); navigator.vibrate?.(30); } }, [myTurn, stage.dealing]);
  const combo = comboOf(chosen), no = view && mine && chosen.length ? whyNot(view, me, chosen) : null;
  const can = !!combo && !no && !!mine && !pending && link === "on";
  const chops = can && !!view?.trick && isBomb(combo);

  const host = room.host === id && room.status === "waiting", meSeat = ordered[0]!;
  const leave = () => { if (mine && !mine.out && !over && !confirm("Rời bàn lúc này là bỏ ván: bạn xếp cuối và trả thêm 2 lần cược. Vẫn rời?")) return; net.send({ t: "leave" }); };
  const hint = () => { const next = tips[tip % tips.length]; if (next) { setPicked(next); setTip(tip + 1); } };
  const share = () => {
    const url = inviteUrl(room.code, "tienlen", "/tienlen/r/");
    (navigator.clipboard?.writeText(url) ?? Promise.reject()).then(() => say("Đã chép link mời. Gửi cho bạn bè nhé."), () => say(url));
  };
  const setRules = (r: Partial<Room["rules"]>) => net.send({ t: "rules", rules: { ...room.rules, ...r } });

  const state = (s: Seat): { text: string; tone: string } | null => {
    const i = view?.players.findIndex((p) => p.id === s.id) ?? -1, p = view?.players[i];
    if (view && !p) return { text: "Chờ ván sau", tone: "" };
    if (!view || !p) return null;
    if (stage.dealing) return null;
    if (view.instant) return view.instant.p === i ? { text: "Tới trắng", tone: "good" } : null;
    const place = view.ranking?.indexOf(i) ?? view.finished.indexOf(i);
    if (p.out && p.out !== "done") return { text: OUTS[p.out], tone: "bad" };
    if (place >= 0) return { text: placeName(place, view.players.length), tone: place === 0 ? "good" : "" };
    return p.passed ? { text: "Bỏ lượt", tone: "" } : null;
  };
  const turnId = view && !over ? view.players[view.turn]!.id : null, hurry = useHurry(deadline, !!turnId && !stage.dealing);
  useEffect(() => { if (hurry && myTurn) play("hurry"); }, [hurry, myTurn]);
  const moodOf = (s: Seat): Mood => {
    const i = view?.players.findIndex((p) => p.id === s.id) ?? -1, p = view?.players[i];
    if (!s.online && !s.bot) return "sleep";
    if (!view || !p || stage.dealing) return "calm";
    if (stage.stamp?.by === i) return "smug";
    if (stage.stamp?.hit === i) return "angry";
    if (view.instant) return view.instant.p === i ? "love" : "scared";
    const place = view.ranking?.indexOf(i) ?? view.finished.indexOf(i);
    if (place === 0) return "love";
    if (p.out && p.out !== "done" || place === view.players.length - 1) return "cry";
    if (place > 0) return "happy";
    if (turnId === s.id && hurry && !s.bot) return "scared"; // giờ của máy vốn chỉ vài giây
    if (p.passed) return "sleep";
    return p.count <= 3 ? "smug" : turnId === s.id ? "happy" : "calm";
  };
  const pod = (s: Seat, spot: Spot) => {
    const p = view?.players.find((x) => x.id === s.id), st = state(s);
    return (
      <div key={s.id} className={`seat ${spot} ${turnId === s.id ? "turn" : ""} ${s.online ? "" : "away"}`}>
        <Avatar name={s.name} src={s.avatar} frame={s.look.frame} mood={moodOf(s)}>{turnId === s.id && !stage.dealing && <Ring deadline={deadline} seconds={room.rules.turnSeconds} />}</Avatar>
        <div className="plate"><b>{s.name}</b>{s.bot ? <small>Máy · {LEVELS[s.bot]}</small> : !s.online ? <small>Mất kết nối</small> : s.auto ? <small>Máy đánh thay</small> : <Coins n={s.coins} />}</div>
        {st && <span className={`state ${st.tone}`}>{st.text}</span>}
        {spot !== "me" && p && !over && !p.out && <span className={`count ${p.count <= 3 ? "few" : ""}`} aria-label={`còn ${p.count} lá`}><Back look={s.look.back} /><b>{p.count}</b></span>}
        {spot !== "me" && p && over && !stage.dealing && !!p.hand?.length && <span className="reveal">{p.hand.map((c) => <Face key={c} c={c} />)}</span>}
        {bubbles[s.id] && <span className="bubble" key={bubbles[s.id]!.id}>{bubbles[s.id]!.text}</span>}
        {host && spot !== "me" && <Btn kind="round" icon="close" className="kick" aria-label={`Mời ${s.name} ra`} onClick={() => net.send({ t: "kick", id: s.id })} />}
      </div>);
  };
  const top = stage.piles.at(-1), topName = top && comboOf(top.cards), turnName = view && !over ? view.players[view.turn]!.name : "";

  return (
    <main className={`table ${stage.stamp ? "shake" : ""}`} style={FELTS[profile.look.felt]}>
      <header className="bar">
        <Btn kind="round" icon="back" aria-label="Rời bàn" onClick={leave} />
        <p>{room.seats.some((s) => s.bot) ? <b>Bàn tập</b> : <><b>{xu(room.rules.stake)}</b> xu một cược</>}<small>Bàn {room.code}</small></p>
        <Btn kind="round" icon="link" aria-label="Chép link mời" onClick={share} />
        <Btn kind="round" icon="chat" aria-label="Nhắn cả bàn" onClick={() => setChat(true)} />
      </header>
      {link !== "on" && <p className="netbar" role="status">Mất kết nối. Đang nối lại…</p>}

      <div className="arena">
        {others.map((s, i) => pod(s, spots[i]!))}
        {view ? (
          <div className={`middle ${stage.sweep ? "sweep" : ""}`}>
            {stage.dealing ? <div className="deck" aria-hidden="true">{Array.from({ length: 12 }, (_, i) => <span key={i} className={`to-${["me", ...spots][i % (spots.length + 1)]}`} style={{ animationDelay: `${i * 95}ms` }}><Back look={meSeat.look.back} /></span>)}</div>
              : <>
                {stage.piles.map((p, i) => <div key={p.key} className={`pile from-${p.from}`} style={{ "--turn": `${((p.key * 37) % 13) - 6}deg`, "--age": stage.piles.length - 1 - i } as CSSProperties}>{p.cards.map((c) => <Face key={c} c={c} />)}</div>)}
                {topName && !stage.sweep && <p className="label">{comboName(topName)}</p>}
                {!stage.piles.length && !over && <p className="invite">{myTurn ? "Bạn đi đầu vòng này" : `${turnName} đi đầu vòng`}</p>}
              </>}
          </div>
        ) : (
          <div className="lobby">
            <p>Mã phòng</p><output>{room.code}</output>
            <Btn icon="link" onClick={share}>Chép link mời</Btn>
            {host ? <>
              <Chips label="Mức cược" value={room.rules.stake} options={STAKES.map((v) => ({ v, text: xu(v) }))} onChange={(stake) => setRules({ stake })} />
              <Chips label="Giây mỗi lượt" value={room.rules.turnSeconds} options={TURN_SECONDS.map((v) => ({ v, text: String(v) }))} onChange={(turnSeconds) => setRules({ turnSeconds })} />
              {room.seats.length < MAX_PLAYERS && <div className="duo levels"><span>Thêm máy:</span>{(Object.keys(LEVELS) as BotLevel[]).map((level) => <Btn key={level} aria-label={`Thêm máy: ${LEVELS[level]}`} onClick={() => net.send({ t: "addBot", level })}>{LEVELS[level]}</Btn>)}</div>}
              <Btn kind="gold" className="huge" disabled={room.seats.length < MIN_PLAYERS} onClick={() => net.send({ t: "start" })}>{room.seats.length < MIN_PLAYERS ? "Chờ thêm người" : "Chia bài"}</Btn>
            </> : <p className="wait" role="status">Chờ chủ phòng chia bài…</p>}
          </div>)}
      </div>

      <footer>
        {pod(meSeat, "me")}
        {meSeat.auto ? <div className="actions"><p>Máy đang đánh thay bạn.</p><Btn kind="gold" onClick={() => net.connectAgain()}>Tôi quay lại</Btn></div>
          : view && mine && !over && !mine.out && !stage.dealing && <>
            <p className="helper" role="status">{no && (myTurn || no === "not_a_combo") ? errorText(no) : myTurn && !tips.length ? "Không có bài chặn được" : myTurn ? "Đến lượt bạn" : `Đang chờ ${turnName}`}</p>
            <div className="actions">
              <Btn className={myTurn && !tips.length ? "pulse" : ""} disabled={!myTurn || !view.trick || pending} onClick={() => { setPicked([]); net.act({ t: "pass" }); }}>Bỏ lượt</Btn>
              <Btn icon="bulb" disabled={!tips.length} onClick={hint}>Gợi ý</Btn>
              <Btn kind={chops ? "red" : "gold"} className={chops ? "pulse go" : "go"} disabled={!can} onClick={() => { net.act({ t: "play", cards: chosen }); setPicked([]); }}>{chops ? "Chặt!" : can ? `Đánh ${comboName(combo)}` : "Đánh"}</Btn>
            </div></>}
        {hand.length > 0 && !stage.dealing && <Hand key={view!.players.map((p) => p.id).join() + room.status} cards={hand} picked={chosen} onPick={setPicked} dim={myTurn && !tips.length} />}
      </footer>

      {stage.stamp && <div className="stamp" key={stage.stamp.key} aria-live="assertive"><i /><svg className="claws" viewBox="0 0 100 100" aria-hidden="true"><path d="M30 4C20 34 18 66 26 96M52 0c-9 32-10 68-2 100M74 4c-8 30-8 62 0 92" pathLength="1" /></svg><b>Chặt!</b><span>{stage.stamp.points} cược</span></div>}
      {stage.burst && <Burst key={stage.burst.key} kind={stage.burst.kind} />}
      {view?.ranking && stage.showResult && <Result view={view} room={room} points={pointsOf(view)} result={result} onLeave={leave} />}
      {chat && <ChatSheet onClose={() => setChat(false)} />}
    </main>);
}
