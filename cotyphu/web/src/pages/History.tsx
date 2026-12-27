import type { MatchSummary } from "@ctp/protocol";
import { useApp } from "../app.ts";
import { useFetch } from "../link.ts";
import { usePrefs } from "../prefs.ts";
import { LocalSession } from "../session.ts";
import { Shell } from "../Shell.tsx";
import { Btn } from "../ui.tsx";

export function History() {
  const { t, lang } = usePrefs(), { user, go, loadMatch } = useApp();
  const { data } = useFetch<{ matches: MatchSummary[] }>(user ? "/api/matches" : null);
  const rows = [
    ...LocalSession.finished().map((x) => ({ id: x.id, at: x.at, tag: t.botTag, place: x.ranking.indexOf(0) + 1, delta: 0, players: x.players.map((p) => p.name), open: () => go({ k: "replay", record: x }) })),
    ...(data?.matches ?? []).map((x) => ({ id: x.id, at: x.finishedAt, tag: x.ranked ? t.rankedTag : t.onlineTag, place: x.place, delta: x.delta, players: x.players, open: () => { void loadMatch(x.id).then((record) => { if (record) go({ k: "replay", record }); }); } })),
  ].sort((a, b) => b.at.localeCompare(a.at));
  return (
    <Shell title={t.history}>
      {!rows.length && <p className="empty-note">{t.histEmpty}</p>}
      <ul className="hist">{rows.map((r) => <li key={r.id}><b className={r.place === 1 ? "first" : ""}>{t.place(r.place)}</b><span><b>{r.players.join(", ")}</b><small>{r.tag} · {new Date(r.at).toLocaleString(lang === "vi" ? "vi-VN" : "en-GB", { dateStyle: "medium", timeStyle: "short" })}{r.delta ? ` · ${r.delta > 0 ? "+" : "−"}${Math.abs(r.delta)}` : ""}</small></span><Btn icon="play" onClick={r.open}>{t.watch}</Btn></li>)}</ul>
    </Shell>);
}
