import { LIMITS } from "@ctp/protocol";
import { useEffect, useRef, useState } from "react";
import { net, useNet } from "./net.ts";
import { usePrefs } from "./prefs.ts";
import { Btn } from "./ui.tsx";

export function Chat() {
  const { t } = usePrefs();
  const { room, id } = useNet();
  const [text, setText] = useState("");
  const [muted, setMuted] = useState(false);
  const end = useRef<HTMLLIElement>(null);
  const n = room?.chat.length ?? 0;
  useEffect(() => { end.current?.scrollIntoView({ block: "nearest" }); }, [n]);
  const say = (s: string) => { if (s.trim() && net.send({ t: "chat", text: s })) setText(""); };
  return (
    <div className="chat">
      {!muted && <ol aria-live="polite">{room?.chat.map((c) => <li key={c.id} className={c.from === id ? "me" : ""}><b>{c.name}</b> {c.text}</li>)}<li ref={end} /></ol>}
      <div className="row quick">{t.quickChat.map((q) => <button type="button" key={q} onClick={() => say(q)}>{q}</button>)}</div>
      <form onSubmit={(e) => { e.preventDefault(); say(text); }}><input value={text} maxLength={LIMITS.chat} placeholder={t.say} aria-label={t.say} onChange={(e) => setText(e.target.value)} /><Btn kind="main" type="submit">{t.send}</Btn></form>
      <label className="toggle"><span>{t.mute}</span><input type="checkbox" role="switch" checked={muted} onChange={(e) => setMuted(e.target.checked)} /></label>
    </div>);
}
