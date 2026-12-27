import type { Mode } from "@ctp/engine";
import { useEffect, useState } from "react";
import { useApp } from "../app.ts";
import { LinkBar } from "../LinkBar.tsx";
import { net, useNet } from "../net.ts";
import { usePrefs } from "../prefs.ts";
import { modeOptions } from "../RulesPicker.tsx";
import { Shell } from "../Shell.tsx";
import { Btn, Cat, Choice } from "../ui.tsx";

export function Ranked() {
  const { t } = usePrefs(), { go } = useApp();
  const { link, queue } = useNet();
  const [mode, setMode] = useState<Mode>("quick");
  const [, tick] = useState(0);
  useEffect(() => { net.connect(); const h = setInterval(() => tick((x) => x + 1), 1000); return () => { clearInterval(h); if (net.state.queue) net.send({ t: "unqueue" }); }; }, []);
  const secs = queue ? Math.floor((Date.now() - queue.since) / 1000) : 0;
  return (
    <Shell title={t.ranked}>
      <LinkBar />
      {queue ? <div className="finding" role="status"><div className="cats">{[0, 1, 2, 3].map((p) => <Cat key={p} p={p} />)}</div><h2>{t.finding}</h2><p aria-live="off">{t.findingSub(queue.size, secs)}</p>
        <p>{secs > 40 ? t.findingLong : t.findingTip}</p><div className="row"><Btn onClick={() => net.send({ t: "unqueue" })}>{t.cancel}</Btn>{secs > 40 && <Btn kind="main" onClick={() => go({ k: "bot" })}>{t.playBot}</Btn>}</div></div>
        : <><Choice label={t.mode} value={mode} onChange={setMode} options={modeOptions(t)} />
          <Btn kind="main" className="big" disabled={link !== "on"} onClick={() => net.send({ t: "queue", mode })}>{t.start}</Btn></>}
    </Shell>);
}
