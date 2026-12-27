import { LIMITS } from "@ctp/protocol";
import { useState } from "react";
import { net, useNet } from "./net.ts";
import { QUICK } from "./text.ts";
import { Btn, Sheet } from "./ui.tsx";

export function ChatSheet({ onClose }: { onClose: () => void }) {
  const { room } = useNet();
  const [text, setText] = useState("");
  const say = (s: string) => { if (s.trim() && net.send({ t: "chat", text: s })) onClose(); };
  return (
    <Sheet title="Nhắn cả bàn" onClose={onClose}>
      <div className="quick">{QUICK.map((q) => <Btn key={q} onClick={() => say(q)}>{q}</Btn>)}</div>
      {!!room?.chat.length && <ol className="lines">{room.chat.slice(-6).map((c) => <li key={c.id}><b>{c.name}</b> {c.text}</li>)}</ol>}
      <form className="code" onSubmit={(e) => { e.preventDefault(); say(text); }}>
        <input value={text} maxLength={LIMITS.chat} aria-label="Tin nhắn" placeholder="Viết gì đó…" onChange={(e) => setText(e.target.value)} /><Btn kind="gold" type="submit" disabled={!text.trim()}>Gửi</Btn>
      </form>
    </Sheet>);
}
