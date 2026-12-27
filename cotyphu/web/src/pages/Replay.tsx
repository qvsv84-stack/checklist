import type { GameRecord } from "@ctp/engine";
import { useEffect, useMemo, useReducer, useState } from "react";
import { useApp } from "../app.ts";
import { Game } from "../game/Game.tsx";
import { usePrefs } from "../prefs.ts";
import { ReplaySession } from "../session.ts";
import { Btn } from "../ui.tsx";

export function Replay({ record }: { record: GameRecord }) {
  const { t } = usePrefs(), { home } = useApp();
  const [run, setRun] = useState(0);
  const s = useMemo(() => new ReplaySession(record), [record, run]);
  const [, refresh] = useReducer((n: number) => n + 1, 0);
  useEffect(() => { const off = s.subscribe(refresh); return () => { off(); s.pause(); }; }, [s]);
  const seats = useMemo(() => record.players.map((p) => ({ name: p.name, avatar: null, bot: p.bot, online: true, auto: false })), [record]);
  const toggle = () => { if (s.playing) s.pause(); else s.play(); refresh(); };
  return <Game key={run} session={s} seats={seats} onQuit={home} footer={
    <div className="prompt"><progress max={record.log.length} value={s.at} aria-label={t.replay} />
      <div className="row"><Btn kind="main" icon={s.playing ? "pause" : "play"} onClick={toggle}>{s.playing ? t.pause : t.play}</Btn><Btn icon="step" disabled={s.playing || s.done} onClick={() => s.step()}>{t.step}</Btn><Btn onClick={() => setRun(run + 1)}>{t.restart}</Btn></div></div>} />;
}
