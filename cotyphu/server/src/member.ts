import { createRemoteJWKSet, errors, jwtVerify } from "jose";
import { cleanName } from "./text.ts";

export type Member = { appId: string; name: string; avatar: string | null };
/** App được phép nhúng game và cho thành viên của nó vào thẳng bằng tài khoản sẵn có. */
export type HostApp = {
  origins: string[]; avatarOrigin: string;
  /** Trả về null khi token không hợp lệ; ném lỗi khi không hỏi được khóa của app. */
  verify(token: string): Promise<Member | null>;
};

/** Tài khoản do quản trị viên tạo có email dạng này. Người ngoài tự đăng ký thì không có được, vì phải xác nhận qua email. */
const MEMBER_EMAIL = "@daomeo.local";

/** `publicKey` là khóa anon, vốn đã công khai trong mã nguồn của app. */
export function daoMeo(supabaseUrl: string, publicKey: string, origins: string[]): HostApp {
  const url = supabaseUrl.replace(/\/+$/, ""), issuer = `${url}/auth/v1`;
  const keys = createRemoteJWKSet(new URL(`${issuer}/.well-known/jwks.json`));
  const avatars = `${url}/storage/v1/object/public/avatars/`;
  const list = async (rpc: string, token: string): Promise<Record<string, unknown>[]> => {
    try {
      const r = await fetch(`${url}/rest/v1/rpc/${rpc}`, {
        method: "POST", body: "{}", signal: AbortSignal.timeout(5000),
        headers: { apikey: publicKey, authorization: `Bearer ${token}`, "content-type": "application/json" },
      });
      const body = (await r.json()) as { data?: unknown };
      return Array.isArray(body.data) ? (body.data as Record<string, unknown>[]) : [];
    } catch { return []; } // thiếu tên hoặc ảnh thì vẫn cho vào chơi
  };
  return {
    origins, avatarOrigin: new URL(url).origin,
    async verify(token) {
      let claims;
      try {
        claims = (await jwtVerify(token, keys, { issuer, audience: "authenticated", algorithms: ["ES256", "RS256"], requiredClaims: ["sub", "exp"] })).payload;
      } catch (e) {
        if (e instanceof errors.JWKSTimeout || !(e instanceof errors.JOSEError) || e.code === "ERR_JOSE_GENERIC") throw e;
        return null;
      }
      const email = String(claims.email ?? "").toLowerCase(), login = email.split("@")[0]!;
      // user_metadata do chính người dùng sửa được, nên chỉ dùng để tra tên và ảnh, không dùng để nhận dạng tài khoản.
      const meta = claims.user_metadata as { display_name?: unknown } | undefined;
      const key = email.endsWith(MEMBER_EMAIL) ? String(meta?.display_name ?? "").trim() : "";
      const [profiles, pictures] = key ? await Promise.all([list("rpc_get_profiles", token), list("rpc_get_avatars", token)]) : [[], []];
      const mine = (x: Record<string, unknown>) => String(x.name ?? "").trim() === key;
      const picture = String(pictures.find(mine)?.url ?? "");
      return {
        appId: claims.sub!,
        name: cleanName(profiles.find(mine)?.displayName) || cleanName(key) || cleanName(login) || "Mèo",
        avatar: picture.startsWith(avatars) ? picture : null,
      };
    },
  };
}
