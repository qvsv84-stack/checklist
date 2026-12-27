import { SignJWT, jwtVerify } from "jose";
import type { User } from "@ctp/protocol";
import type { Store } from "./store.ts";

const COOKIE = "ctp_session";
const DAYS = 90;

/** Phiên đăng nhập: JWT trong cookie HttpOnly. */
export function sessions(store: Store, secret: string, secure: boolean) {
  const key = new TextEncoder().encode(secret);
  const options = { path: "/", httpOnly: true, sameSite: "lax", secure, maxAge: DAYS * 86400 } as const;
  return {
    async userOf(cookies: Record<string, string | undefined>): Promise<User | null> {
      const token = cookies[COOKIE];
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
      const token = await new SignJWT({}).setProtectedHeader({ alg: "HS256" }).setSubject(id).setIssuer("cotyphu").setIssuedAt().setExpirationTime(`${DAYS}d`).sign(key);
      reply.setCookie(COOKIE, token, options);
    },
  };
}
