import type { User } from "@ctp/protocol";
import { useApp } from "../app.ts";
import { useFetch } from "../link.ts";
import { usePrefs } from "../prefs.ts";
import { Shell } from "../Shell.tsx";
import { Btn, Face } from "../ui.tsx";

export function Leaderboard() {
  const { t } = usePrefs(), { user } = useApp();
  const { data, failed, run } = useFetch<{ top: User[] }>("/api/leaderboard");
  return (
    <Shell title={t.leaderboard}>
      {failed ? <div className="empty-note"><p>{t.failed}</p><Btn onClick={run}>{t.retry}</Btn></div> : !data ? <p>{t.loading}</p> : !data.top.length ? <p className="empty-note">{t.lbEmpty}</p>
        : <table className="lb"><thead><tr><th>#</th><th>{t.players}</th><th>{t.mmr}</th><th>{t.lbGames}</th><th>{t.lbWins}</th></tr></thead>
          <tbody>{data.top.map((u, i) => <tr key={u.id} className={u.id === user?.id ? "me" : ""}><td>{i + 1}</td><td>{u.avatar && <Face p={i} src={u.avatar} />}{u.name}</td><td><b>{u.mmr}</b></td><td>{u.games}</td><td>{u.wins}</td></tr>)}</tbody></table>}
    </Shell>);
}
