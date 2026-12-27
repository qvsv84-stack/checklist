import { LIMITS } from "@ctp/protocol";

/** Ký tự điều khiển và ký tự ẩn, có thể dùng để giả tên hoặc đảo chiều chữ. */
const HIDDEN = /[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/gu;
const text = (raw: unknown): string => (typeof raw === "string" ? raw : "");

export const cleanName = (raw: unknown): string =>
  [...text(raw).normalize("NFC").replace(HIDDEN, "").replace(/\s+/g, " ").trim()].slice(0, LIMITS.name).join("");
export const cleanChat = (raw: unknown): string => text(raw).replace(HIDDEN, " ").trim().slice(0, LIMITS.chat);
