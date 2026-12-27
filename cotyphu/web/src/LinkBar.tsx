import { useNet } from "./net.ts";
import { usePrefs } from "./prefs.ts";

/** Dòng báo khi chưa có kết nối tới server. */
export function LinkBar() {
  const { t } = usePrefs(), { link } = useNet();
  if (link === "on") return null;
  return <p className="netbar" role="status">{link === "replaced" ? t.err.replaced : link === "lost" ? t.offline : t.connecting}</p>;
}
