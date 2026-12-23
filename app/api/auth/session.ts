import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { cookies } from "next/headers";

export const lifetime = 60 * 60 * 8;
export const sessionName = "campus_session";
export const key = Buffer.from(process.env.SESSION_SECRET ?? "", "hex");

export function seal(id: string) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const data = JSON.stringify({id, expires: Date.now() + lifetime * 1000});
  const encrypted = Buffer.concat([cipher.update(data), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), encrypted]).toString("base64url");
}

export async function currentUser(): Promise<string | null> {
  const value = (await cookies()).get(sessionName)?.value;
  if (!value) return null;
  try {
    const raw = Buffer.from(value, "base64url");
    const cipher = createDecipheriv("aes-256-gcm", key, raw.subarray(0, 12));
    cipher.setAuthTag(raw.subarray(12, 28));
    const data = JSON.parse(Buffer.concat([cipher.update(raw.subarray(28)), cipher.final()]).toString());
    return data.expires > Date.now() ? "카카오 회원" : null;
  } catch {
    return null;
  }
}
