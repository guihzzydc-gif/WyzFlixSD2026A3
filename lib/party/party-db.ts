import crypto from "crypto";
import { getDb } from "@/lib/db";
import type {
  WatchPartyDocument,
  CreatePartyInput,
  PartyStatus,
  PlaybackState,
} from "./party-types";

export const HOST_GRACE_PERIOD_MS = 45_000; // 45s grace period for reconnection
export const MAX_ACTIVE_PARTIES_PER_PROFILE = 2;
export const PARTY_TTL_MS = 24 * 60 * 60_000; // 24 hours TTL for MongoDB auto-cleanup

let indexesCreated = false;

export async function ensurePartyIndexes() {
  if (indexesCreated) return;
  try {
    const db = await getDb();
    const collection = db.collection<WatchPartyDocument>("watch_parties");

    // 1. Unique index on partyId
    await collection.createIndex(
      { partyId: 1 },
      { unique: true, background: true }
    );
    await collection.createIndex({ hostProfileId: 1, activeSlot: 1 }, {
      unique: true, partialFilterExpression: { status: "active", activeSlot: { $type: "number" } },
    });

    // 2. Index for counting active parties per profile
    await collection.createIndex(
      { hostProfileId: 1, status: 1, lastHostHeartbeat: 1 },
      { background: true }
    );

    // 3. TTL index for auto-expiring old parties
    await collection.createIndex(
      { expiresAt: 1 },
      { expireAfterSeconds: 0, background: true }
    );

    indexesCreated = true;
  } catch (err) {
    console.warn("[PartyDB] Warning creating indexes:", err);
    throw err;
  }
}

/**
 * Generates a cryptographically secure, random, URL-friendly party ID.
 * Example: "n7KQ2xA91" (9-11 chars, alphanumeric, hard to predict).
 */
export function generatePartyId(): string {
  const chars = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const bytes = crypto.randomBytes(9);
  let result = "";
  for (let i = 0; i < 9; i++) {
    const byte = bytes[i];
    if (byte !== undefined) {
      result += chars[byte % chars.length];
    }
  }
  return result;
}

/**
 * Counts active parties currently hosted by a profile.
 * Only parties with status='active' and a heartbeat within the grace threshold are considered active.
 */
export async function countActivePartiesForProfile(
  profileId: string
): Promise<number> {
  await ensurePartyIndexes();
  const db = await getDb();
  const activeThreshold = new Date(Date.now() - HOST_GRACE_PERIOD_MS);

  // Auto-mark expired abandoned parties as closed
  await db.collection<WatchPartyDocument>("watch_parties").updateMany(
    {
      hostProfileId: profileId,
      status: "active",
      lastHostHeartbeat: { $lt: activeThreshold },
    },
    {
      $set: {
        status: "closed",
        closedReason: "Host abandonou a sessão",
        updatedAt: new Date(),
      },
    }
  );

  return db.collection<WatchPartyDocument>("watch_parties").countDocuments({
    hostProfileId: profileId,
    status: "active",
    lastHostHeartbeat: { $gte: activeThreshold },
  });
}

/**
 * Creates a new Watch Party in MongoDB.
 * Enforces the strict rule of max 2 active parties per profile.
 */
export async function createWatchParty(
  input: CreatePartyInput
): Promise<
  | { success: true; party: WatchPartyDocument }
  | { success: false; error: string; activeCount?: number }
> {
  await ensurePartyIndexes();
  const db = await getDb();

  // 1. Verify limit of 2 active Watch Parties per profile
  const activeCount = await countActivePartiesForProfile(input.profileId);
  if (activeCount >= MAX_ACTIVE_PARTIES_PER_PROFILE) {
    return {
      success: false,
      error: "Você atingiu o limite de 2 sessões de compartilhamento simultâneas.",
      activeCount,
    };
  }

  // 2. Generate unique party ID
  let partyId = generatePartyId();
  let attempts = 0;
  while (attempts < 5) {
    const existing = await db
      .collection<WatchPartyDocument>("watch_parties")
      .findOne({ partyId });
    if (!existing) break;
    partyId = generatePartyId();
    attempts++;
  }

  const now = new Date();
  const expiresAt = new Date(now.getTime() + PARTY_TTL_MS);

  const partyDoc: WatchPartyDocument = {
    partyId,
    hostUserId: input.userId,
    hostProfileId: input.profileId,
    hostProfileName: input.profileName,
    contentType: input.contentType,
    contentId: input.contentId,
    streamId: input.streamId,
    title: input.title,
    seriesTitle: input.seriesTitle || null,
    posterPath: input.posterPath || null,
    backdropPath: input.backdropPath || null,
    seasonNumber: input.seasonNumber ?? null,
    episodeNumber: input.episodeNumber ?? null,
    episodeName: input.episodeName ?? null,
    currentEpisodeId: input.currentEpisodeId ?? null,
    currentTime: Math.max(0, input.currentTime || 0),
    duration: Math.max(0, input.duration || 0),
    playbackState: input.playbackState || "playing",
    version: 1,
    createdAt: now,
    updatedAt: now,
    lastHostHeartbeat: now,
    status: "active",
    expiresAt,
  };

  // Unique slots enforce the quota across processes, including simultaneous requests.
  const legacyCount = await db.collection("watch_parties").countDocuments({
    hostProfileId: input.profileId, status: "active", activeSlot: { $exists: false },
  });
  let reserved = false;
  for (let slot = legacyCount; slot < MAX_ACTIVE_PARTIES_PER_PROFILE; slot++) {
    try {
      await db.collection("watch_parties").insertOne({ ...partyDoc, activeSlot: slot });
      reserved = true; break;
    } catch (error: any) {
      if (error?.code !== 11000) throw error;
    }
  }
  if (!reserved) return { success: false, error: "Limite de Watch Parties simultaneas atingido." };

  return { success: true, party: partyDoc };
}

/**
 * Retrieves a Watch Party document by partyId.
 */
export async function getWatchParty(
  partyId: string
): Promise<WatchPartyDocument | null> {
  await ensurePartyIndexes();
  const db = await getDb();
  return db
    .collection<WatchPartyDocument>("watch_parties")
    .findOne({ partyId: String(partyId).trim() });
}

/**
 * Updates the playback state (play/pause/seek/time) of a Watch Party.
 */
export async function updatePartyPlaybackState(
  partyId: string,
  data: {
    currentTime: number;
    playbackState: PlaybackState;
    version: number;
    duration?: number;
  }
): Promise<boolean> {
  const db = await getDb();
  const now = new Date();

  const updateFields: any = {
    currentTime: Math.max(0, data.currentTime),
    playbackState: data.playbackState,
    version: data.version,
    updatedAt: now,
    lastHostHeartbeat: now,
  };

  if (data.duration && data.duration > 0) {
    updateFields.duration = data.duration;
  }

  const res = await db.collection<WatchPartyDocument>("watch_parties").updateOne(
    { partyId, status: "active" },
    { $set: updateFields }
  );

  return res.matchedCount > 0;
}

/**
 * Updates the active episode/season in a series Watch Party.
 */
export async function updatePartyEpisode(
  partyId: string,
  data: {
    seasonNumber: number;
    episodeNumber: number;
    episodeId: number;
    episodeName?: string | null | undefined;
    streamId: number | string;
    currentTime: number;
    version: number;
  }
): Promise<boolean> {
  const db = await getDb();
  const now = new Date();

  const res = await db.collection<WatchPartyDocument>("watch_parties").updateOne(
    { partyId, status: "active" },
    {
      $set: {
        seasonNumber: data.seasonNumber,
        episodeNumber: data.episodeNumber,
        currentEpisodeId: data.episodeId,
        episodeName: data.episodeName || null,
        streamId: data.streamId,
        currentTime: Math.max(0, data.currentTime),
        version: data.version,
        updatedAt: now,
        lastHostHeartbeat: now,
      },
    }
  );

  return res.matchedCount > 0;
}

/**
 * Updates the host heartbeat timestamp to keep the session alive.
 */
export async function touchPartyHeartbeat(partyId: string): Promise<boolean> {
  const db = await getDb();
  const now = new Date();
  const expiresAt = new Date(now.getTime() + PARTY_TTL_MS);

  const res = await db.collection<WatchPartyDocument>("watch_parties").updateOne(
    { partyId, status: "active" },
    {
      $set: {
        lastHostHeartbeat: now,
        updatedAt: now,
        expiresAt,
      },
    }
  );

  return res.matchedCount > 0;
}

/**
 * Closes a Watch Party.
 */
export async function closeWatchParty(
  partyId: string,
  reason = "Sessão encerrada"
): Promise<boolean> {
  const db = await getDb();
  const now = new Date();

  const res = await db.collection<WatchPartyDocument>("watch_parties").updateOne(
    { partyId },
    {
      $set: {
        status: "closed",
        closedReason: reason,
        updatedAt: now,
      },
    }
  );

  return res.matchedCount > 0;
}

/**
 * Lists active Watch Parties for a profile.
 */
export async function listActivePartiesForProfile(
  profileId: string
): Promise<WatchPartyDocument[]> {
  await ensurePartyIndexes();
  const db = await getDb();
  const activeThreshold = new Date(Date.now() - HOST_GRACE_PERIOD_MS);

  return db
    .collection<WatchPartyDocument>("watch_parties")
    .find({
      hostProfileId: profileId,
      status: "active",
      lastHostHeartbeat: { $gte: activeThreshold },
    })
    .sort({ createdAt: -1 })
    .toArray();
}
