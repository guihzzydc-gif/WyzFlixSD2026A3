import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";
import { jwtKey } from "@/lib/jwt-key";

const key = createHash("sha256").update(jwtKey).update("wyzflix-segment-v1").digest();
export function sealSegmentUrl(url: string, sessionId: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  cipher.setAAD(Buffer.from(sessionId));
  const content = Buffer.from(JSON.stringify({ url, exp: Date.now() + 60 * 60 * 1000 }));
  const encrypted = Buffer.concat([cipher.update(content), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), encrypted]).toString("base64url");
}
export function openSegmentUrl(token: string, sessionId: string): string {
  if (token.length > 16384) throw new Error("Invalid segment");
  const bytes = Buffer.from(token, "base64url");
  const decipher = createDecipheriv("aes-256-gcm", key, bytes.subarray(0, 12));
  decipher.setAAD(Buffer.from(sessionId));
  decipher.setAuthTag(bytes.subarray(12, 28));
  const content = Buffer.concat([decipher.update(bytes.subarray(28)), decipher.final()]);
  const payload = JSON.parse(content.toString("utf8"));
  if (typeof payload.url !== "string" || !Number.isFinite(payload.exp) || payload.exp < Date.now()) throw new Error("Expired segment");
  return payload.url;
}
