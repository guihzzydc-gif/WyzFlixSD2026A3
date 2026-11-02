import { getDb } from "@/lib/db";
import { getHighResBannerUrl } from "@/lib/image-utils";

export interface WatchProgressDocument {
  _id?: any;
  userId: string;
  profileId: string;
  streamId: string;
  mediaType: "movie" | "series";
  seriesId?: string | number | null | undefined;
  season?: number | null | undefined;
  episode?: number | null | undefined;
  title: string;
  posterPath?: string | null | undefined;
  backdropPath?: string | null | undefined;
  currentTime: number; // em segundos
  duration: number; // em segundos
  completed: boolean;
  deviceId?: string | null | undefined;
  deviceType?: string | null | undefined;
  createdAt: Date;
  updatedAt: Date;
}

export interface SaveProgressInput {
  userId: string;
  profileId: string;
  streamId: string | number;
  mediaType: "movie" | "series";
  title: string;
  posterPath?: string | null | undefined;
  backdropPath?: string | null | undefined;
  currentTime: number;
  duration?: number | undefined;
  seriesId?: string | number | null | undefined;
  season?: number | null | undefined;
  episode?: number | null | undefined;
  deviceId?: string | null | undefined;
  deviceType?: string | null | undefined;
}

let indexesCreated = false;

/**
 * Garante que os índices no MongoDB para watch_progress existam.
 * Índice único composto garante upsert atômico sem duplicações.
 */
export async function ensureWatchProgressIndexes() {
  if (indexesCreated) return;
  try {
    const db = await getDb();
    await db.collection("watch_progress").createIndex(
      { userId: 1, profileId: 1, streamId: 1 },
      { unique: true, background: true }
    );
    await db.collection("watch_progress").createIndex(
      { userId: 1, profileId: 1, completed: 1, updatedAt: -1 },
      { background: true }
    );
    indexesCreated = true;
  } catch (err) {
    console.warn("[WatchProgress] Erro ao criar índices (não crítico):", err);
  }
}

/**
 * Salva ou atualiza a minutagem de reprodução no MongoDB.
 */
export async function saveWatchProgressMongo(input: SaveProgressInput) {
  await ensureWatchProgressIndexes();
  const db = await getDb();

  const streamIdStr = String(input.streamId);
  const now = new Date();
  const dur = input.duration && input.duration > 0 ? input.duration : 0;
  const curTime = Math.max(0, input.currentTime);

  // Considerado completo se assistiu mais de 95% ou faltam menos de 60s
  const completed = dur > 0 ? curTime / dur >= 0.95 || dur - curTime <= 60 : false;

  await db.collection<WatchProgressDocument>("watch_progress").updateOne(
    {
      userId: input.userId,
      profileId: input.profileId,
      streamId: streamIdStr,
    },
    {
      $set: {
        mediaType: input.mediaType,
        title: input.title,
        posterPath: input.posterPath || null,
        backdropPath: input.backdropPath || null,
        currentTime: Math.floor(curTime),
        duration: Math.floor(dur),
        seriesId: input.seriesId ?? null,
        season: input.season ?? null,
        episode: input.episode ?? null,
        deviceId: input.deviceId || null,
        deviceType: input.deviceType || "web",
        completed,
        updatedAt: now,
      },
      $setOnInsert: {
        createdAt: now,
      },
    },
    { upsert: true }
  );

  return { success: true, completed, currentTime: Math.floor(curTime), streamId: streamIdStr };
}

/**
 * Busca o progresso específico de um streamId para o usuário e perfil.
 */
export async function getWatchProgressMongo(
  userId: string,
  profileId: string,
  streamId: string | number
): Promise<WatchProgressDocument | null> {
  await ensureWatchProgressIndexes();
  const db = await getDb();

  return db.collection<WatchProgressDocument>("watch_progress").findOne({
    userId,
    profileId,
    streamId: String(streamId),
  });
}

/**
 * Retorna os itens em andamento para a fileira "Continuar Assistindo".
 */
export async function listContinueWatchingMongo(
  userId: string,
  profileId: string,
  limit = 20
) {
  await ensureWatchProgressIndexes();
  const db = await getDb();

  const docs = await db
    .collection<WatchProgressDocument>("watch_progress")
    .find({
      userId,
      profileId,
      completed: false,
      currentTime: { $gt: 5 }, // Assistiu ao menos 5 segundos
    })
    .sort({ updatedAt: -1 })
    .limit(limit)
    .toArray();

  return docs.map((doc) => {
    const isSeries =
      doc.mediaType === "series" &&
      doc.episode != null &&
      doc.seriesId != null &&
      String(doc.seriesId) !== String(doc.streamId);

    const titleId = isSeries && doc.seriesId ? (Number(doc.seriesId) || doc.seriesId) : (Number(doc.streamId) || doc.streamId);

    let cleanTitle = doc.title || "Transmissão";
    if (cleanTitle.includes(" - ")) {
      const parts = cleanTitle.split(" - ").map((p) => p.trim());
      if (parts.length === 2 && parts[0] && parts[1] && parts[0].toLowerCase() === parts[1].toLowerCase()) {
        cleanTitle = parts[0];
      }
    }

    return {
      id: titleId,
      streamId: doc.streamId,
      mediaType: isSeries ? ("tv" as const) : ("movie" as const),
      title: cleanTitle,
      posterPath: getHighResBannerUrl(doc.posterPath || undefined),
      backdropPath: getHighResBannerUrl(doc.backdropPath || undefined),
      currentTime: doc.currentTime,
      duration: doc.duration,
      percentage: doc.duration > 0 ? Math.min(100, Math.round((doc.currentTime / doc.duration) * 100)) : 0,
      seriesId: isSeries ? doc.seriesId : undefined,
      season: isSeries ? doc.season : undefined,
      episode: isSeries ? doc.episode : undefined,
      updatedAt: doc.updatedAt,
    };
  });
}

/**
 * Remove um item do histórico de progresso.
 */
export async function removeWatchProgressMongo(
  userId: string,
  profileId: string,
  streamId: string | number
) {
  const db = await getDb();
  await db.collection("watch_progress").deleteOne({
    userId,
    profileId,
    streamId: String(streamId),
  });
  return { success: true };
}
