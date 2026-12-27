import { useEffect, useState } from "react";
import { usePrefs } from "../prefs.ts";
import { Btn, Cat } from "../ui.tsx";
import { LESSON, LESSON_STEPS as STEPS, type LessonStep } from "./lesson.ts";
import type { Stage } from "./stage.ts";

/** Bước nào có nút "Tiếp"; các bước còn lại chờ người chơi tự làm. */
const READ: ReadonlySet<LessonStep> = new Set(["intro", "rent", "double", "jail", "money", "trade"]);

export function Tutorial({ stage, mine, sheetOpen, onHome }: { stage: Stage; mine: boolean; sheetOpen: boolean; onHome: () => void }) {
  const { t } = usePrefs();
  const [i, setI] = useState(0);
  const step = STEPS[i], { state, busy } = stage;
  const paid = stage.log.some(({ e }) => e.t === "cash" && e.why === "rent" && e.to === 0);

  useEffect(() => {
    if (busy) return;
    const goTo = (x: LessonStep) => setI(STEPS.indexOf(x));
    const { target, owned } = LESSON;
    if (step === "roll" && state.phase === "buy" && mine) goTo("buy");
    if (step === "buy" && state.deeds[target]!.owner === 0) goTo("build");
    if (step === "build" && (state.deeds[target]!.level > 0 || state.deeds[owned]!.level > 0)) goTo("end");
    // Người học làm khác hướng dẫn thì đi tiếp, không bắt làm lại.
    if ((step === "buy" || step === "build") && state.turn !== 0) goTo("end");
    if (step === "end" && state.turn !== 0) goTo("rent");
  }, [step, state, busy, mine]);

  // Bước thu tiền thuê chỉ hiện sau khi đối thủ đã đi xong.
  const ready = step !== undefined && !busy && (step !== "rent" || state.turn === 0) && !(step === "rent" && !paid && state.round < 2);
  const target = !ready ? null : sheetOpen ? (step === "build" ? `build-${LESSON.target}` : null) : { roll: "roll", buy: "buy", build: "assets", end: "end" }[step as string] ?? null;
  useEffect(() => {
    const el = target && document.querySelector(`[data-tut="${target}"]`);
    if (!el) return;
    el.classList.add("glow");
    return () => el.classList.remove("glow");
  }, [target, state]);

  if (!ready || sheetOpen) return null;
  const [title, text] = t.tut[step];
  return (
    <aside className="coach" role="status">
      <Cat p={0} />
      <div><small>{t.step_(i + 1, STEPS.length)}</small><h3>{title}</h3><p>{text}</p>
        <div className="row">
          {READ.has(step) && <Btn kind="main" onClick={() => setI(i + 1)}>{t.next}</Btn>}
          {step === "done" && <><Btn kind="main" onClick={() => setI(STEPS.length)}>{t.keepPlaying}</Btn><Btn onClick={onHome}>{t.home}</Btn></>}
          {i < STEPS.length - 1 && <Btn kind="ghost" onClick={() => setI(STEPS.length)}>{t.skip}</Btn>}
        </div></div>
    </aside>);
}
