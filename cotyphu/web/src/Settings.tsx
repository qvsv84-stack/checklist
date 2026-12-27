import { useApp } from "./app.ts";
import { embedded } from "./host.ts";
import { NameForm } from "./NameForm.tsx";
import { usePrefs } from "./prefs.ts";
import { Choice, Sheet, Toggle } from "./ui.tsx";

export function Settings({ onClose }: { onClose: () => void }) {
  const { t, lang, sound, calm, fast, set } = usePrefs(), { user, setUser } = useApp();
  return (
    <Sheet title={t.settings} onClose={onClose}>
      <Choice label={t.language} value={lang} onChange={(v) => set({ lang: v })} options={[{ v: "vi", label: "Tiếng Việt" }, { v: "en", label: "English" }]} />
      <Toggle label={t.sound} value={sound} onChange={(v) => set({ sound: v })} />
      <Toggle label={t.fast} value={fast} onChange={(v) => set({ fast: v })} />
      <Toggle label={t.motion} value={calm} onChange={(v) => set({ calm: v })} />
      {user && !embedded && <NameForm key={user.id} initial={user.name} onDone={(u) => { setUser(u); onClose(); }} />}
    </Sheet>);
}
