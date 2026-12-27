import { useApp } from "../app.ts";
import { lessonTaken, startLesson } from "../game/lesson.ts";
import { embedded, tellHost } from "../host.ts";
import { usePrefs } from "../prefs.ts";
import { useState } from "react";
import { LocalSession } from "../session.ts";
import { Btn, Cat, Face, Icon } from "../ui.tsx";

export function Home() {
  const { t, lang, set } = usePrefs(), { user, go, openSettings } = useApp();
  const [saved] = useState(() => LocalSession.hasSaved());
  const [fresh] = useState(() => !lessonTaken());
  const learn = () => go({ k: "lesson", s: startLesson(t.you) });
  const card = (icon: string, title: string, sub: string, on: () => void, cls = "") => (
    <button type="button" className={`card ${cls}`} onClick={on}><Icon n={icon} /><b>{title}</b><small>{sub}</small></button>);
  return (
    <div className="home">
      <header className="hero">
        <div className="top">{embedded && <Btn icon="back" className="to-app" onClick={() => tellHost("close")}>{t.toApp}</Btn>}<button type="button" className="lang" onClick={() => set({ lang: lang === "vi" ? "en" : "vi" })} lang={lang === "vi" ? "en" : "vi"}>{lang === "vi" ? "English" : "Tiếng Việt"}</button>
          <button type="button" className="x" aria-label={t.settings} onClick={openSettings}><Icon n="gear" /></button></div>
        <div className="cats" aria-hidden="true">{[3, 0, 1, 2].map((p) => <Cat key={p} p={p} />)}</div>
        <h1>{t.title}</h1><p>{t.tagline}</p>
        {user && <p className="hello">{user.avatar && <Face p={2} src={user.avatar} />}<b>{user.name}</b> · {t.mmr} {user.mmr}</p>}
      </header>
      <nav className="cards" aria-label={t.title}>
        {saved && card("play", t.resume, t.quitLocal, () => { const s = LocalSession.resume(); if (s) go({ k: "local", s }); }, "wide gold")}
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
