import type { GameRecord } from "@ctp/engine";
import type { MatchRecord, User } from "@ctp/protocol";
import { createContext, useContext } from "react";
import type { LocalSession } from "./session.ts";

export type Page =
  | { k: "home" | "bot" | "online" | "ranked" | "board" | "history" | "rules" }
  | { k: "local" | "lesson"; s: LocalSession }
  | { k: "replay"; record: GameRecord };
/** Những việc trang nào cũng có thể cần. */
export type AppActions = {
  user: User | null; setUser: (u: User) => void;
  go: (p: Page) => void; home: () => void; openSettings: () => void;
  /** Hiện một câu báo ngắn; `oops` nhận mã lỗi. */
  say: (text: string) => void; oops: (code: string) => void;
  /** Tải ván online đã lưu để xem lại; lỗi thì đã báo và trả về null. */
  loadMatch: (id: string) => Promise<MatchRecord | null>;
};
export const AppContext = createContext<AppActions>(null!);
export const useApp = (): AppActions => useContext(AppContext);
