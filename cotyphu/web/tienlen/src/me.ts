import type { Profile } from "@ctp/protocol/tienlen";
import type { User } from "@ctp/protocol";
import { createContext, useContext } from "react";

export type Page = "play" | "shop" | "top" | "rules";
/** Người chơi hiện tại và những việc màn nào cũng có thể cần. */
export type Me = {
  user: User; profile: Profile;
  /** Gọi API hồ sơ (nhận quà, mua, trang bị); lỗi thì tự báo và trả về false. */
  update: (path: "gift" | "buy" | "wear", item?: string) => Promise<boolean>;
  say: (text: string) => void;
};
export const MeContext = createContext<Me>(null!);
export const useMe = (): Me => useContext(MeContext);
