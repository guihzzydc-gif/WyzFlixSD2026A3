import crypto from "crypto";
import { jwtVerify, SignJWT } from "jose";

import { jwtKey as key } from "@/lib/jwt-key";

export interface DeviceTokenPayload {
  sub: string; // userId
  did: string; // deviceId
  typ: "access";
  [key: string]: any;
}

/**
 * Gera hash SHA-256 em formato hexadecimal.
 */
export function sha256(value: string): string {
  return crypto.createHash("sha256").update(value).digest("hex");
}

/**
 * Gera um Refresh Token opaco de alta entropia (48 bytes base64url).
 */
export function generateOpaqueRefreshToken(): string {
  return crypto.randomBytes(48).toString("base64url");
}

/**
 * Gera um Access Token JWT efêmero (1 hora) associado ao usuário e ao dispositivo.
 */
export async function createDeviceAccessToken(
  userId: string,
  deviceId: string
): Promise<string> {
  return await new SignJWT({
    sub: userId,
    did: deviceId,
    typ: "access",
  })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("1h")
    .sign(key);
}

/**
 * Valida o Access Token JWT do dispositivo.
 */
export async function verifyDeviceAccessToken(
  token: string
): Promise<DeviceTokenPayload | null> {
  try {
    const { payload } = await jwtVerify(token, key, {
      algorithms: ["HS256"],
      requiredClaims: ["exp", "iat", "sub"],
    });

    if (payload["typ"] === "access" && typeof payload.sub === "string" && /^[a-f0-9]{24}$/i.test(payload.sub) &&
        typeof payload["did"] === "string" && payload["did"].length > 0 && payload["did"].length <= 128) {
      return {
        sub: String(payload.sub),
        did: String(payload["did"]),
        typ: "access",
      };
    }
    return null;
  } catch {
    return null;
  }
}
