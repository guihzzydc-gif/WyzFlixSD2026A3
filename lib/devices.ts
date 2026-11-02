import { getDb } from "@/lib/db";
import { ObjectId } from "mongodb";
import {
  sha256,
  generateOpaqueRefreshToken,
  createDeviceAccessToken,
} from "@/lib/device-tokens";

export interface DeviceDocument {
  _id?: any;
  userId: string;
  deviceId: string;
  name: string;
  platform: string;
  refreshTokenHash: string;
  refreshTokenExpiresAt: Date;
  createdAt: Date;
  lastSeenAt: Date;
  revokedAt?: Date | null | undefined;
}

let indexesCreated = false;

export async function ensureDevicesIndexes() {
  if (indexesCreated) return;
  try {
    const db = await getDb();
    const collection = db.collection<DeviceDocument>("devices");

    await collection.createIndex(
      { userId: 1, deviceId: 1 },
      { unique: true, background: true }
    );
    await collection.createIndex(
      { refreshTokenHash: 1 },
      { background: true }
    );

    indexesCreated = true;
  } catch (err) {
    console.warn("[Devices] Erro ao criar índices (não crítico):", err);
  }
}

export async function registerOrUpdateDevice(
  userId: string,
  deviceId: string,
  name: string,
  platform: string,
  refreshToken: string
) {
  await ensureDevicesIndexes();
  const db = await getDb();

  const now = new Date();
  const refreshTokenHash = sha256(refreshToken);
  const refreshTokenExpiresAt = new Date(now.getTime() + 60 * 24 * 60 * 60 * 1000); // 60 dias

  await db.collection<DeviceDocument>("devices").updateOne(
    { userId, deviceId },
    {
      $set: {
        name,
        platform,
        refreshTokenHash,
        refreshTokenExpiresAt,
        lastSeenAt: now,
        revokedAt: null, // Reativa caso estivesse revogado
      },
      $setOnInsert: {
        createdAt: now,
      },
    },
    { upsert: true }
  );

  return { success: true };
}

export interface RotateResult {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
  userId: string;
  deviceId: string;
}

/**
 * Rotação de Refresh Token: valida o hash do token antigo, invalida-o
 * e emite um novo par de tokens.
 */
export async function rotateRefreshToken(oldRefreshToken: string): Promise<RotateResult | null> {
  await ensureDevicesIndexes();
  const db = await getDb();

  const oldHash = sha256(oldRefreshToken);
  const now = new Date();

  const device = await db.collection<DeviceDocument>("devices").findOne({
    refreshTokenHash: oldHash,
  });

  if (!device) return null;
  if (device.revokedAt) return null;
  if (device.refreshTokenExpiresAt < now) return null;
  const user = ObjectId.isValid(device.userId)
    ? await db.collection("users").findOne({ _id: new ObjectId(device.userId) }) : null;
  if (!user || user["isSuspended"]) return null;

  // Gerar novo refresh token e novo access token
  const newRefreshToken = generateOpaqueRefreshToken();
  const newHash = sha256(newRefreshToken);
  const newExpiresAt = new Date(now.getTime() + 60 * 24 * 60 * 60 * 1000); // 60 dias

  const newAccessToken = await createDeviceAccessToken(device.userId, device.deviceId);

  const rotated = await db.collection<DeviceDocument>("devices").updateOne(
    { _id: device._id, refreshTokenHash: oldHash, revokedAt: null, refreshTokenExpiresAt: { $gt: now } },
    {
      $set: {
        refreshTokenHash: newHash,
        refreshTokenExpiresAt: newExpiresAt,
        lastSeenAt: now,
      },
    }
  );

  if (rotated.modifiedCount !== 1) return null;

  return {
    accessToken: newAccessToken,
    refreshToken: newRefreshToken,
    expiresIn: 3600,
    userId: device.userId,
    deviceId: device.deviceId,
  };
}

export async function isDeviceActive(userId: string, deviceId: string): Promise<boolean> {
  await ensureDevicesIndexes();
  const db = await getDb();

  const device = await db.collection<DeviceDocument>("devices").findOne({
    userId,
    deviceId,
  });

  if (!device) return false;
  return !device.revokedAt && device.refreshTokenExpiresAt > new Date();
}

export async function listUserDevices(userId: string) {
  await ensureDevicesIndexes();
  const db = await getDb();

  const list = await db
    .collection<DeviceDocument>("devices")
    .find({ userId })
    .sort({ lastSeenAt: -1 })
    .toArray();

  return list.map((d) => ({
    deviceId: d.deviceId,
    name: d.name,
    platform: d.platform,
    createdAt: d.createdAt,
    lastSeenAt: d.lastSeenAt,
    isRevoked: Boolean(d.revokedAt),
    revokedAt: d.revokedAt || null,
  }));
}

export async function revokeDevice(userId: string, deviceId: string) {
  await ensureDevicesIndexes();
  const db = await getDb();

  const now = new Date();
  await db.collection<DeviceDocument>("devices").updateOne(
    { userId, deviceId },
    {
      $set: {
        revokedAt: now,
        // Invalida o hash do refresh token
        refreshTokenHash: `revoked_${now.getTime()}`,
      },
    }
  );

  return { success: true };
}
