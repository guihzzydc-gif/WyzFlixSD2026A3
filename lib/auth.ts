import { getDb } from "@/lib/db";
import { ObjectId } from "mongodb";
import { jwtVerify, SignJWT } from "jose";
import { cookies } from "@/server/middleware/request-context";
import { randomUUID } from "node:crypto";

import { jwtKey as key } from "@/lib/jwt-key";

export async function encrypt(payload: any) {
  const db = await getDb();
  const user = await db.collection("users").findOne({ _id: new ObjectId(payload.id) });
  if (!user || user["isSuspended"]) throw new Error("INVALID_USER");
  return await new SignJWT({ ...payload, typ: "session", sv: user["sessionVersion"] || 0 })
    .setProtectedHeader({ alg: "HS256" })
    .setJti(randomUUID())
    .setIssuedAt()
    .setExpirationTime("30d") // 30 days
    .sign(key);
}

export async function decrypt(input: string): Promise<any> {
  const { payload } = await jwtVerify(input, key, {
    algorithms: ["HS256"],
    requiredClaims: ["exp", "iat"],
  });
  if (payload["typ"] !== "session" || typeof payload["id"] !== "string" || !payload["id"] || !payload.exp) {
    throw new Error("INVALID_SESSION_TOKEN");
  }
  if (!ObjectId.isValid(payload["id"])) throw new Error("INVALID_USER");
  const db = await getDb();
  const user = await db.collection("users").findOne({ _id: new ObjectId(payload["id"]) });
  if (payload.jti && await db.collection<{ _id: string; expiresAt: Date }>("revoked_sessions").findOne({ _id: payload.jti })) {
    throw new Error("REVOKED_SESSION");
  }
  if (!user || user["isSuspended"] || Number(payload["sv"] || 0) !== Number(user["sessionVersion"] || 0) || (payload["sv"] === undefined && user["passwordChangedAt"] &&
      Number(payload.iat || 0) * 1000 <= new Date(user["passwordChangedAt"]).getTime())) {
    throw new Error("REVOKED_SESSION");
  }
  return payload;
}

export async function getSession() {
  const session = (await cookies()).get("wyz_session")?.value;
  if (!session) return null;
  try {
    return await decrypt(session);
  } catch (error) {
    return null;
  }
}

export async function generateSessionToken(userId: string, email: string, name: string) {
  const expires = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000); // 30 days
  return await encrypt({ id: userId, email, name, expires });
}

export async function createSession(userId: string, email: string, name: string, isIframe: boolean = false) {
  const expires = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000); // 30 days
  const session = await encrypt({ id: userId, email, name, expires });

  (await cookies()).set("wyz_session", session, {
    expires,
    httpOnly: true,
    secure: isIframe ? true : process.env["NODE_ENV"] === "production",
    sameSite: isIframe ? "none" : "lax",
    path: "/",
  });

  (await cookies()).delete("wyz_profile_id");
  (await cookies()).delete("wyz_profile_unlock");

  return session;
}

export async function deleteSession(bearerToken?: string) {
  const cookieStore = await cookies();
  const tokens = new Set([cookieStore.get("wyz_session")?.value, bearerToken].filter(Boolean));
  for (const token of tokens) {
    try {
      const { payload } = await jwtVerify(token!, key, { algorithms: ["HS256"], requiredClaims: ["exp", "iat"] });
      if (payload["typ"] === "session" && payload.jti && payload.exp) {
        const db = await getDb();
        const collection = db.collection<{ _id: string; expiresAt: Date }>("revoked_sessions");
        await collection.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 });
        await collection.updateOne({ _id: payload.jti }, { $set: { expiresAt: new Date(payload.exp * 1000) } }, { upsert: true });
      }
    } catch (error) {
      // Invalid/expired cookies need clearing; database failures must not pretend to revoke a valid session.
      if (!(error instanceof Error) || !["JWTExpired", "JWTInvalid", "JWSInvalid", "JWSSignatureVerificationFailed", "JWTClaimValidationFailed", "JOSENotSupported"].includes(error.name)) throw error;
    }
  }
  cookieStore.delete("wyz_session");
  cookieStore.delete("wyz_profile_id");
  cookieStore.delete("wyz_profile_unlock");
}
