import crypto from "crypto";
import { getDb } from "@/lib/db";
import { sha256 } from "@/lib/device-tokens";

export interface TvDeviceCodeDocument {
  _id?: any;
  deviceCodeHash: string;
  userCodeHash: string;
  userCodeDisplay: string;
  deviceId: string;
  deviceName: string;
  platform: string;
  status: "pending" | "authorized" | "denied" | "consumed";
  userId?: string | null | undefined;
  createdAt: Date;
  expiresAt: Date;
  authorizedAt?: Date | null | undefined;
  consumedAt?: Date | null | undefined;
  lastPollAt?: Date | null | undefined;
  pollInterval: number;
}

const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

export function normalizeUserCode(code: string): string {
  return code.replace(/[^A-Za-z0-9]/g, "").toUpperCase();
}

export function formatUserCode(raw: string): string {
  const clean = normalizeUserCode(raw);
  if (clean.length === 8) {
    return `${clean.slice(0, 4)}-${clean.slice(4)}`;
  }
  return clean;
}

function generateUserCode(): string {
  let result = "";
  for (let i = 0; i < 8; i++) {
    const idx = crypto.randomInt(0, ALPHABET.length);
    result += ALPHABET[idx];
  }
  return `${result.slice(0, 4)}-${result.slice(4)}`;
}

let indexesCreated = false;

export async function ensureDeviceFlowIndexes() {
  if (indexesCreated) return;
  try {
    const db = await getDb();
    const collection = db.collection<TvDeviceCodeDocument>("tv_device_codes");

    // 1. Índice TTL de campo único (auto-remoção após expiresAt)
    await collection.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0, background: true });

    // 2. Índices únicos para busca rápida
    await collection.createIndex({ deviceCodeHash: 1 }, { unique: true, background: true });
    await collection.createIndex({ userCodeHash: 1 }, { unique: true, background: true });

    indexesCreated = true;
  } catch (err) {
    console.warn("[DeviceFlow] Erro ao criar índices (não crítico):", err);
  }
}

export interface CreateDeviceCodeInput {
  deviceId: string;
  deviceName: string;
  platform: string;
  baseUrl?: string | undefined;
}

export async function createDeviceCode(input: CreateDeviceCodeInput) {
  await ensureDeviceFlowIndexes();
  const db = await getDb();

  const deviceCode = crypto.randomBytes(32).toString("base64url");
  const userCodeDisplay = generateUserCode();
  const userCodeClean = normalizeUserCode(userCodeDisplay);

  const deviceCodeHash = sha256(deviceCode);
  const userCodeHash = sha256(userCodeClean);

  const now = new Date();
  const expiresIn = 600; // 10 minutos
  const expiresAt = new Date(now.getTime() + expiresIn * 1000);
  const interval = 5; // 5 segundos

  await db.collection<TvDeviceCodeDocument>("tv_device_codes").insertOne({
    deviceCodeHash,
    userCodeHash,
    userCodeDisplay,
    deviceId: input.deviceId,
    deviceName: input.deviceName,
    platform: input.platform,
    status: "pending",
    createdAt: now,
    expiresAt,
    pollInterval: interval,
  });

  const baseUrl = input.baseUrl || process.env["NEXT_PUBLIC_APP_URL"] || "https://wyzflix.lat";
  const cleanBase = baseUrl.replace(/\/$/, "");

  return {
    deviceCode,
    userCode: userCodeDisplay,
    verificationUri: `${cleanBase}/tv`,
    verificationUriComplete: `${cleanBase}/tv?code=${userCodeDisplay}`,
    expiresIn,
    interval,
  };
}

export async function getPendingDeviceCodeByUserCode(userCode: string) {
  await ensureDeviceFlowIndexes();
  const db = await getDb();

  const clean = normalizeUserCode(userCode);
  const hash = sha256(clean);

  return db.collection<TvDeviceCodeDocument>("tv_device_codes").findOne({
    userCodeHash: hash,
    status: "pending",
    expiresAt: { $gt: new Date() },
  });
}

export async function authorizeDeviceCode(userCode: string, userId: string) {
  await ensureDeviceFlowIndexes();
  const db = await getDb();

  const clean = normalizeUserCode(userCode);
  const hash = sha256(clean);

  const result = await db.collection<TvDeviceCodeDocument>("tv_device_codes").findOneAndUpdate(
    {
      userCodeHash: hash,
      status: "pending",
      expiresAt: { $gt: new Date() },
    },
    {
      $set: {
        status: "authorized",
        userId,
        authorizedAt: new Date(),
      },
    },
    { returnDocument: "after" }
  );

  return result;
}

export async function denyDeviceCode(userCode: string) {
  await ensureDeviceFlowIndexes();
  const db = await getDb();

  const clean = normalizeUserCode(userCode);
  const hash = sha256(clean);

  const result = await db.collection<TvDeviceCodeDocument>("tv_device_codes").findOneAndUpdate(
    {
      userCodeHash: hash,
      status: "pending",
      expiresAt: { $gt: new Date() },
    },
    {
      $set: {
        status: "denied",
      },
    },
    { returnDocument: "after" }
  );

  return result;
}

export type PollTokenResult =
  | { success: true; userId: string; deviceId: string; deviceName: string; platform: string }
  | { error: "authorization_pending" | "slow_down" | "access_denied" | "expired_token" | "invalid_grant"; interval?: number };

export async function pollDeviceToken(deviceCode: string): Promise<PollTokenResult> {
  await ensureDeviceFlowIndexes();
  const db = await getDb();

  const deviceCodeHash = sha256(deviceCode);
  const doc = await db.collection<TvDeviceCodeDocument>("tv_device_codes").findOne({
    deviceCodeHash,
  });

  if (!doc || doc.expiresAt < new Date()) {
    return { error: "expired_token" };
  }

  const now = new Date();

  if (doc.status === "denied") {
    return { error: "access_denied" };
  }

  if (doc.status === "consumed") {
    return { error: "invalid_grant" };
  }

  if (doc.status === "pending") {
    // Detecção de slow_down se polling for mais frequente que o intervalo acordado
    if (doc.lastPollAt) {
      const elapsedMs = now.getTime() - doc.lastPollAt.getTime();
      if (elapsedMs < (doc.pollInterval - 1) * 1000) {
        const newInterval = doc.pollInterval + 5;
        await db.collection("tv_device_codes").updateOne(
          { _id: doc._id },
          { $set: { lastPollAt: now, pollInterval: newInterval } }
        );
        return { error: "slow_down", interval: newInterval };
      }
    }

    await db.collection("tv_device_codes").updateOne(
      { _id: doc._id },
      { $set: { lastPollAt: now } }
    );
    return { error: "authorization_pending" };
  }

  if (doc.status === "authorized" && doc.userId) {
    // Transição atômica de "authorized" para "consumed" (Single-use do device code)
    const updated = await db.collection<TvDeviceCodeDocument>("tv_device_codes").findOneAndUpdate(
      {
        _id: doc._id,
        status: "authorized",
      },
      {
        $set: {
          status: "consumed",
          consumedAt: now,
          lastPollAt: now,
        },
      }
    );

    if (!updated || !doc.userId) {
      return { error: "invalid_grant" };
    }

    return {
      success: true,
      userId: doc.userId,
      deviceId: doc.deviceId,
      deviceName: doc.deviceName,
      platform: doc.platform,
    };
  }

  return { error: "invalid_grant" };
}
