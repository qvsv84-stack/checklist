import { MODES, PRESETS, RULE_RANGES, type Mode, type Rules } from "@ctp/engine";
import { useState } from "react";
import type { Dict } from "./i18n.ts";
import { usePrefs } from "./prefs.ts";
import { Choice, Toggle } from "./ui.tsx";

const CUSTOM: Rules = { ...PRESETS.classic, maxRounds: 25, dealt: 2 };
export const modeOptions = (t: Dict): { v: Mode; label: string; sub: string }[] => [{ v: "quick", label: t.quick, sub: t.quickSub }, { v: "classic", label: t.classic, sub: t.classicSub }];
type Pick_ = Mode | "custom";

export function RulesPicker({ value, onChange, online }: { value: Rules; onChange: (r: Rules) => void; online?: boolean }) {
  const { t, m } = usePrefs();
  const same = (a: Rules) => (Object.keys(a) as (keyof Rules)[]).every((k) => a[k] === value[k]);
  const [mode, setMode] = useState<Pick_>(MODES.find((k) => same(PRESETS[k])) ?? "custom");
  const range = (k: keyof typeof RULE_RANGES, fmt: (n: number) => string = String) => (
    <label className="slider"><span>{t[k]} <b>{fmt(value[k])}</b></span><input type="range" {...RULE_RANGES[k]} value={value[k]} onChange={(e) => onChange({ ...value, [k]: Number(e.target.value) })} /></label>);
  return (<>
    <Choice label={t.mode} value={mode} onChange={(v) => { setMode(v); onChange({ ...(v === "custom" ? CUSTOM : PRESETS[v]) }); }}
      options={[...modeOptions(t), { v: "custom", label: t.custom }]} />
    {mode === "custom" && <div className="custom">
      {range("startCash", m)}{range("maxRounds")}{range("dealt")}
      {online && range("turnSeconds")}
      <Toggle label={t.auctionRule} value={value.auction} onChange={(v) => onChange({ ...value, auction: v })} />
      <Toggle label={t.potRule} value={value.festivalPot} onChange={(v) => onChange({ ...value, festivalPot: v })} />
    </div>}
  </>);
}
