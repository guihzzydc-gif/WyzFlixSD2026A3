import crypto from "crypto";
import { getDb } from "@/lib/db";
import { getPlaybackEntitlement } from "@/lib/playback/entitlement";

export interface ActivePlaybackDocument {
  _id?: any;
  sessionId: string;
  userId: string;
  profileId: string;
  deviceId: string;
  streamId: string;
  mediaType: "movie" | "series" | "live";
  seriesId?: string | number | null | undefined;
  season?: number | null | undefined;
  episode?: number | null | undefined;
  status: "active" | "stopped";
  startedAt: Date;
  lastHeartbeatAt: Date;
  expiresAt: Date;
  stoppedAt?: Date | null | undefined;
  screenSlot?: number;
}

export const ACTIVE_THRESHOLD_MS = 90_000; // 90 segundos sem heartbeat = sessão inativa
export const HEARTBEAT_INTERVAL_SECONDS = 30; // Heartbeat a cada 30 segundos
export const SESSION_TTL_MS = 10 * 60_000; // 10 minutos para expiração TTL no banco

let indexesCreated = false;

export async function ensurePlaybackIndexes() {
  if (indexesCreated) return;
  try {
    const db = await getDb();
    const collection = db.collection<ActivePlaybackDocument>("active_playback");

    // 1. Índice único de sessão
    await collection.createIndex({ sessionId: 1 }, { unique: true, background: true });
    // Database-enforced slots prevent concurrent starts from exceeding the screen quota.
    await collection.createIndex({ userId: 1, screenSlot: 1 }, {
      unique: true, partialFilterExpression: { status: "active", screenSlot: { $type: "number" } },
    });

    // 2. Índice composto para contagem ultrarrápida de telas ativas
    await collection.createIndex(
      { userId: 1, status: 1, lastHeartbeatAt: 1 },
      { background: true }
    );

    // 3. Índice TTL para auto-limpeza de sessões mortas no MongoDB
    await collection.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0, background: true });

    indexesCreated = true;
  } catch (err) {
    console.warn("[PlaybackSessions] Falha ao criar indices de seguranca:", err);
    throw err;
  }
}

export interface StartPlaybackInput {
  userId: string;
  profileId: string;
  deviceId: string;
  streamId: string | number;
  mediaType: "movie" | "series" | "live";
  seriesId?: string | number | null | undefined;
  season?: number | null | undefined;
  episode?: number | null | undefined;
}

export type StartPlaybackResult =
  | {
      success: true;
      playbackSessionId: string;
      heartbeatInterval: number;
      expiresIn: number;
      maxScreens: number;
    }
  | {
      success: false;
      error: {
        code:
          | "USER_NOT_FOUND"
          | "SUBSCRIPTION_REQUIRED"
          | "SUBSCRIPTION_EXPIRED"
          | "SCREEN_LIMIT_REACHED"
          | "SERVER_ERROR";
        message: string;
        maxScreens?: number;
        activeCount?: number;
      };
    };

/**
 * Inicia uma nova sessão de reprodução garantindo:
 * 1. O mesmo dispositivo fecha sessões anteriores automaticamente.
 * 2. O limite de telas ativas da conta é respeitado.
 */
export async function startPlayback(input: StartPlaybackInput): Promise<StartPlaybackResult> {
  await ensurePlaybackIndexes();
  const db = await getDb();

  // 1. Validar direitos do usuário e limite de telas do plano
  let entitlement;
  try {
    entitlement = await getPlaybackEntitlement(input.userId);
  } catch (err: any) {
    return {
      success: false,
      error: {
        code: err.code || "SUBSCRIPTION_REQUIRED",
        message: err.message || "Assinatura necessária.",
      },
    };
  }

  const now = new Date();
  const streamIdStr = String(input.streamId);

  // 2. Fechar sessões anteriores do mesmo dispositivo para não consumir 2 telas
  await db.collection<ActivePlaybackDocument>("active_playback").updateMany(
    {
      userId: input.userId,
      deviceId: input.deviceId,
      status: "active",
    },
    {
      $set: {
        status: "stopped",
        stoppedAt: now,
        expiresAt: new Date(now.getTime() + 5 * 60_000),
      },
    }
  );

  // 3. Contar sessões ativas reais (status == active e lastHeartbeatAt >= agora - 90s)
  const activeAfter = new Date(now.getTime() - ACTIVE_THRESHOLD_MS);
  await db.collection<ActivePlaybackDocument>("active_playback").updateMany({
    userId: input.userId, status: "active", lastHeartbeatAt: { $lt: activeAfter },
  }, { $set: { status: "stopped", stoppedAt: now } });
  const activeCount = await db.collection<ActivePlaybackDocument>("active_playback").countDocuments({
    userId: input.userId,
    status: "active",
    lastHeartbeatAt: { $gte: activeAfter },
  });

  if (activeCount >= entitlement.maxScreens) {
    return {
      success: false,
      error: {
        code: "SCREEN_LIMIT_REACHED",
        message: `Limite de telas simultâneas atingido (${entitlement.maxScreens} ${entitlement.maxScreens === 1 ? "tela" : "telas"}). Para assistir neste dispositivo, encerre a reprodução em outro.`,
        maxScreens: entitlement.maxScreens,
        activeCount,
      },
    };
  }

  // 4. Criar sessão de reprodução
  const sessionId = `play_${crypto.randomBytes(16).toString("hex")}`;
  const expiresAt = new Date(now.getTime() + SESSION_TTL_MS);

  const document: ActivePlaybackDocument = {
    sessionId,
    userId: input.userId,
    profileId: input.profileId,
    deviceId: input.deviceId,
    streamId: streamIdStr,
    mediaType: input.mediaType,
    seriesId: input.seriesId ?? null,
    season: input.season ?? null,
    episode: input.episode ?? null,
    status: "active",
    startedAt: now,
    lastHeartbeatAt: now,
    expiresAt,
  };
  // Legacy sessions retain capacity until they stop or expire; no destructive migration is needed.
  const legacyCount = await db.collection<ActivePlaybackDocument>("active_playback").countDocuments({
    userId: input.userId, status: "active", screenSlot: { $exists: false },
  });
  let reserved = false;
  for (let slot = legacyCount; slot < entitlement.maxScreens; slot++) {
    try {
      await db.collection<ActivePlaybackDocument>("active_playback").insertOne({ ...document, screenSlot: slot });
      reserved = true; break;
    } catch (error: any) {
      if (error?.code !== 11000) throw error;
    }
  }
  if (!reserved) return { success: false, error: {
    code: "SCREEN_LIMIT_REACHED", message: "Limite de telas simultaneas atingido.", maxScreens: entitlement.maxScreens,
  } };

  return {
    success: true,
    playbackSessionId: sessionId,
    heartbeatInterval: HEARTBEAT_INTERVAL_SECONDS,
    expiresIn: Math.floor(ACTIVE_THRESHOLD_MS / 1000),
    maxScreens: entitlement.maxScreens,
  };
}

export interface HeartbeatInput {
  playbackSessionId: string;
  userId: string;
  deviceId: string;
}

/**
 * Atualiza o heartbeat da sessão ativa a cada 30 segundos.
 */
export async function heartbeatPlayback(input: HeartbeatInput) {
  await ensurePlaybackIndexes();
  const db = await getDb();

  const now = new Date();
  const expiresAt = new Date(now.getTime() + SESSION_TTL_MS);

  const result = await db.collection<ActivePlaybackDocument>("active_playback").findOneAndUpdate(
    {
      sessionId: input.playbackSessionId,
      userId: input.userId,
      deviceId: input.deviceId,
      status: "active",
    },
    {
      $set: {
        lastHeartbeatAt: now,
        expiresAt,
      },
    },
    { returnDocument: "after" }
  );

  if (!result) {
    return {
      success: false,
      error: {
        code: "PLAYBACK_SESSION_NOT_FOUND",
        message: "Sessão de reprodução não encontrada, expirada ou pertencente a outro dispositivo.",
      },
    };
  }

  return {
    success: true,
    lastHeartbeatAt: now,
  };
}

export interface StopPlaybackInput {
  playbackSessionId: string;
  userId: string;
  deviceId: string;
}

/**
 * Encerra uma sessão de reprodução, liberando imediatamente a tela para outros dispositivos.
 */
export async function stopPlayback(input: StopPlaybackInput) {
  await ensurePlaybackIndexes();
  const db = await getDb();

  const now = new Date();
  const cleanupDate = new Date(now.getTime() + 5 * 60_000);

  const result = await db.collection<ActivePlaybackDocument>("active_playback").findOneAndUpdate(
    {
      sessionId: input.playbackSessionId,
      userId: input.userId,
      deviceId: input.deviceId,
    },
    {
      $set: {
        status: "stopped",
        stoppedAt: now,
        expiresAt: cleanupDate,
      },
    }
  );

  return {
    success: Boolean(result),
  };
}

/**
 * Valida se uma sessão de reprodução está ativa e com heartbeat em dia.
 */
export async function assertPlaybackSession(
  sessionId: string,
  expectedStreamId?: string
): Promise<ActivePlaybackDocument | null> {
  await ensurePlaybackIndexes();
  const db = await getDb();

  const session = await db.collection<ActivePlaybackDocument>("active_playback").findOne({
    sessionId,
  });

  if (!session) return null;
  if (session.status !== "active") return null;

  // Valida que o heartbeat foi emitido nos últimos 90 segundos
  const now = Date.now();
  if (now - session.lastHeartbeatAt.getTime() > ACTIVE_THRESHOLD_MS) {
    return null; // Sessão considerada morta
  }

  if (expectedStreamId && String(session.streamId) !== String(expectedStreamId)) {
    return null; // Stream divergente
  }

  return session;
}
