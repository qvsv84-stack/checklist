import cookie from "@fastify/cookie";
import { SignJWT, jwtVerify } from "jose";
import { WS_PROTOCOL, type User } from "@ctp/protocol";
import type { Store } from "./store.ts";

const COOKIE = "ctp_session";
const DAYS = 90;
/** Phiên cấp cho game chạy trong app. Ngắn, vì app cấp lại mỗi lần mở game và có thể khóa tài khoản. */
const APP_SESSION = "1d";

type Headers = Record<string, string | string[] | undefined>;
/** Token gửi thẳng (HTTP hoặc WebSocket). Cần cho game chạy trong khung của app, nơi trình duyệt chặn cookie. */
function sentToken(h: Headers): string | undefined {
  const auth = String(h.authorization ?? "");
  if (auth.startsWith("Bearer ")) return auth.slice(7);
  const [name, token] = String(h["sec-websocket-protocol"] ?? "").split(",").map((s) => s.trim());
  return name === WS_PROTOCOL ? token : undefined;
}

/** Phiên đăng nhập: JWT trong cookie HttpOnly, hoặc gửi thẳng khi chạy trong app. */
export function sessions(store: Store, secret: string, secure: boolean) {
  const key = new TextEncoder().encode(secret);
  const options = { path: "/", httpOnly: true, sameSite: "lax", secure, maxAge: DAYS * 86400 } as const;
  const sign = (id: string, life: string) =>
    new SignJWT({}).setProtectedHeader({ alg: "HS256" }).setSubject(id).setIssuer("cotyphu").setIssuedAt().setExpirationTime(life).sign(key);
  return {
    async userOf(headers: Headers): Promise<User | null> {
      const token = sentToken(headers) ?? cookie.parse(String(headers.cookie ?? ""))[COOKIE];
      if (!token) return null;
      try {
        const { payload } = await jwtVerify(token, key, { algorithms: ["HS256"], issuer: "cotyphu" });
        return payload.sub ? await store.getUser(payload.sub) : null;
      } catch (e) {
        if (e instanceof Error && "code" in e && String(e.code).startsWith("ERR_J")) return null;
        throw e;
      }
    },
    async issue(reply: { setCookie(name: string, value: string, o: typeof options): unknown }, id: string): Promise<void> {
      reply.setCookie(COOKIE, await sign(id, `${DAYS}d`), options);
    },
    tokenFor: (id: string): Promise<string> => sign(id, APP_SESSION),
  };
}
