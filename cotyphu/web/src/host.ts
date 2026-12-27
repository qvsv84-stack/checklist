/** Cầu nối khi game chạy trong khung của app Đảo Mèo. App chỉ đưa phiên đăng nhập; server tự kiểm tra phiên đó. */
import type { FromHost, ToHost, User } from "@ctp/protocol";
import { api, setSession } from "./link.ts";

/** Server chỉ cho app Đảo Mèo nhúng trang này (frame-ancestors), nên trang cha luôn là app. */
export const embedded = window.parent !== window;
let hostOrigin = "";

export const tellHost = (ctp: ToHost["ctp"]): void => window.parent.postMessage({ ctp } satisfies ToHost, hostOrigin || "*");
/** Link mời: trong app thì mở app, app sẽ mở phòng. `param` là tên tham số khai báo cho game đó trong js/game-frame.js. */
export const inviteUrl = (code: string, param: string, path: string): string => (hostOrigin ? `${hostOrigin}/?${param}=${code}` : `${location.origin}${path}${code}`);

/** Nhờ app gửi phiên đăng nhập rồi đổi lấy tài khoản game. Trả về null khi người chơi chưa đăng nhập app. */
export async function enterFromHost(): Promise<User | null> {
  const token = await new Promise<string | null>((resolve) => {
    const hear = (e: MessageEvent<FromHost>) => {
      if (e.source !== window.parent || e.data?.ctp !== "auth") return;
      window.removeEventListener("message", hear);
      hostOrigin = e.origin;
      resolve(e.data.token);
    };
    window.addEventListener("message", hear);
    tellHost("ready");
  });
  if (!token) return null;
  const r = await api<{ user: User; token: string }>("/api/app-login", { token });
  setSession(r.token);
  return r.user;
}
