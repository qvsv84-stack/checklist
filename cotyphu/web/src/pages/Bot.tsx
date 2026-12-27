import { BOT_LEVELS, BOT_NAMES, MAX_PLAYERS, PRESETS, type BotLevel, type Rules } from "@ctp/engine";
import { useEffect, useMemo, useState } from "react";
import { useApp } from "../app.ts";
import { Game } from "../game/Game.tsx";
import { Tutorial } from "../game/Tutorial.tsx";
import { usePrefs } from "../prefs.ts";
import { RulesPicker } from "../RulesPicker.tsx";
import { LocalSession } from "../session.ts";
import { Shell } from "../Shell.tsx";
import { load, store } from "../storage.ts";
import { Btn, Choice } from "../ui.tsx";

export function BotSetup() {
  const { t } = usePrefs(), { user, go } = useApp();
  const [n, setN] = useState(() => load("bot.n", 2));
  const [level, setLevel] = useState<BotLevel>(() => load("bot.level", "easy"));
  const [rules, setRules] = useState<Rules>(() => load("bot.rules", { ...PRESETS.quick }));
  const begin = () => {
    store("bot.n", n); store("bot.level", level); store("bot.rules", rules);
    go({ k: "local", s: LocalSession.create(user?.name ?? t.you, BOT_NAMES.slice(0, n).map((name) => ({ name, level })), rules) });
  };
  return (
    <Shell title={t.playBot}>
      <Choice label={t.opponents} value={n} onChange={setN} options={Array.from({ length: MAX_PLAYERS - 1 }, (_, i) => ({ v: i + 1, label: String(i + 1) }))} />
      <Choice label={t.level} value={level} onChange={setLevel} options={BOT_LEVELS.map((v) => ({ v, label: t.levels[v] }))} />
      <RulesPicker value={rules} onChange={setRules} />
      <Btn kind="main" className="big" onClick={begin}>{t.start}</Btn>
    </Shell>);
}

/** `lesson`: ván học chơi, có lời hướng dẫn và không xem lại được. */
export function LocalGame({ s, lesson = false }: { s: LocalSession; lesson?: boolean }) {
  const { t } = usePrefs(), { user, home, go, oops } = useApp();
  const seats = useMemo(() => s.record.players.map((p, i) => ({ name: i === s.me ? t.you : p.name, avatar: i === s.me ? user?.avatar ?? null : null, bot: p.bot, online: true, auto: false })), [s, t, user]);
  useEffect(() => { s.onError = oops; }, [s, oops]);
  useEffect(() => () => s.stop(), [s]);
  return <Game session={s} seats={seats} onQuit={home} coach={lesson ? (c) => <Tutorial {...c} onHome={home} /> : undefined}
    result={<div className="row"><Btn kind="main" onClick={() => go({ k: "bot" })}>{t.again}</Btn>{!lesson && <Btn onClick={() => go({ k: "replay", record: s.record })}>{t.watch}</Btn>}<Btn onClick={home}>{t.home}</Btn></div>} />;
}
