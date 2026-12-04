import { createHash, timingSafeEqual } from "node:crypto";
import bcrypt from "bcryptjs";
import { SignJWT, jwtVerify } from "jose";
import { cookies } from "@/server/middleware/request-context";
import { ObjectId } from "mongodb";
import { jwtKey } from "@/lib/jwt-key";
import { getDb } from "@/lib/db";

export function hasProfilePin(profile: any): boolean {
  return Boolean(profile?.pinHash || (typeof profile?.pin === "string" && /^\d{4}$/.test(profile.pin)));
}
export async function hashProfilePin(pin: string): Promise<string> {
  if (!/^\d{4}$/.test(pin)) throw new Error("INVALID_PIN");
  return bcrypt.hash(pin, 12);
}
export async function checkProfilePin(profile: any, pin: unknown): Promise<boolean> {
  if (!hasProfilePin(profile)) return true;
  if (typeof pin !== "string" || !/^\d{4}$/.test(pin)) return false;
  if (profile.pinHash) {
    return bcrypt.compare(pin, profile.pinHash);
  }
  return timingSafeEqual(Buffer.from(pin), Buffer.from(profile.pin));
}
export async function migrateProfilePin(userId: string, profile: any, pin: string) {
  if (!profile.pin || profile.pinHash) return;
  const pinHash = await hashProfilePin(pin);
  const db = await getDb();
  const result = await db.collection("users").updateOne(
    { _id: new ObjectId(userId), profiles: { $elemMatch: { id: profile.id, pin: profile.pin } } },
    { $set: { "profiles.$.pinHash": pinHash }, $unset: { "profiles.$.pin": "" } }
  );
  let currentHash = pinHash;
  if (result.modifiedCount !== 1) {
    const freshUser = await db.collection("users").findOne({ _id: new ObjectId(userId) });
    const freshProfile = freshUser?.["profiles"]?.find((p: any) => p.id === profile.id);
    if (!freshProfile?.pinHash || !await checkProfilePin(freshProfile, pin)) throw new Error("PROFILE_CHANGED_RETRY");
    currentHash = freshProfile.pinHash;
  }
  profile.pinHash = currentHash;
  delete profile.pin;
}
function fingerprint(profile: any) {
  return createHash("sha256").update(profile.pinHash || profile.pin || "").digest("hex");
}
export async function createProfileProof(userId: string, profile: any) {
  return new SignJWT({ typ: "profile", pid: profile.id, ph: fingerprint(profile) })
    .setProtectedHeader({ alg: "HS256" }).setSubject(userId).setAudience("wyzflix-profile")
    .setIssuedAt().setExpirationTime("12h").sign(jwtKey);
}
export async function verifyProfileProof(token: string | null | undefined, userId: string, profile: any) {
  if (!hasProfilePin(profile)) return true;
  if (!token) return false;
  try {
    const { payload } = await jwtVerify(token, jwtKey, { algorithms: ["HS256"], audience: "wyzflix-profile", requiredClaims: ["exp", "iat", "sub"] });
    return payload.typ === "profile" && payload.sub === userId && payload.pid === profile.id && payload.ph === fingerprint(profile);
  } catch { return false; }
}
export async function setProfileCookies(userId: string, profile: any) {
  const store = await cookies();
  const options = { httpOnly: true, secure: process.env["NODE_ENV"] === "production", sameSite: "lax" as const, path: "/", maxAge: 12 * 60 * 60 };
  store.set("wyz_profile_id", profile.id, options);
  store.set("wyz_profile_unlock", await createProfileProof(userId, profile), options);
}
export async function getSelectedProfileId(userId: string): Promise<string | null> {
  const store = await cookies();
  const id = store.get("wyz_profile_id")?.value;
  if (!id) return null;
  const db = await getDb();
  const user = await db.collection("users").findOne({ _id: new ObjectId(userId) });
  const profile = user?.["profiles"]?.find((p: any) => p.id === id);
  if (!profile || !await verifyProfileProof(store.get("wyz_profile_unlock")?.value, userId, profile)) throw new Error("PROFILE_LOCKED");
  return id;
}
