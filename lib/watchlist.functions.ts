"use server";

import { z } from "zod";
import { getDb } from "./db";
import { getSession } from "./auth";
import { getHighResBannerUrl } from "./image-utils";
import { getSelectedProfileId } from "@/lib/profile-security";


const itemSchema = z.object({
  tmdbId: z.number().int(),
  mediaType: z.enum(["movie", "tv"]),
  title: z.string().min(1),
  posterPath: z.string().nullable().optional(),
  backdropPath: z.string().nullable().optional(),
  voteAverage: z.number().nullable().optional(),
});

export const listWatchlist = async () => {
  const session = await getSession();
  if (!session) throw new Error("Unauthorized");

  const activeProfileId = await getSelectedProfileId(session.id);
  if (!activeProfileId) throw new Error("PROFILE_REQUIRED");

  const db = await getDb();
  const filter: any = { user_id: session.id };
  if (activeProfileId) {
    filter.profile_id = activeProfileId;
  }

  const data = await db
    .collection("watchlist")
    .find(filter)
    .sort({ created_at: -1 })
    .toArray();

  return data.map((row) => ({
    id: row["tmdb_id"],
    mediaType: (row["media_type"] === "tv" ? "tv" : "movie") as "movie" | "tv",
    title: row["title"],
    overview: "",
    posterPath: getHighResBannerUrl(row["poster_path"]),
    backdropPath: getHighResBannerUrl(row["backdrop_path"]),
    voteAverage: Number(row["vote_average"] ?? 0),
    year: null as string | null,
  }));
};

export const toggleWatchlist = async ({
  data,
}: {
  data: z.infer<typeof itemSchema>;
}) => {
  const session = await getSession();
  if (!session) throw new Error("Unauthorized");
  const userId = session.id;

  const activeProfileId = await getSelectedProfileId(session.id);
  if (!activeProfileId) throw new Error("PROFILE_REQUIRED");

  itemSchema.parse(data);

  const db = await getDb();
  const filter: any = {
    user_id: userId,
    tmdb_id: data.tmdbId,
    media_type: data.mediaType,
  };
  if (activeProfileId) {
    filter.profile_id = activeProfileId;
  }

  const existing = await db.collection("watchlist").findOne(filter);

  if (existing) {
    await db.collection("watchlist").deleteOne({ _id: existing._id });
    return { saved: false };
  }

  await db.collection("watchlist").insertOne({
    user_id: userId,
    profile_id: activeProfileId,
    tmdb_id: data.tmdbId,
    media_type: data.mediaType,
    title: data.title,
    poster_path: data.posterPath ?? null,
    backdrop_path: data.backdropPath ?? null,
    vote_average: data.voteAverage ?? null,
    created_at: new Date(),
  });

  return { saved: true };
};

export const listContinueWatching = async () => {
  const session = await getSession();
  if (!session) throw new Error("Unauthorized");

  const activeProfileId = await getSelectedProfileId(session.id);
  if (!activeProfileId) throw new Error("PROFILE_REQUIRED");

  const db = await getDb();

  // 1. Prioriza a nova collection centralizada watch_progress
  const progressItems = await db
    .collection("watch_progress")
    .find({
      userId: session.id,
      profileId: activeProfileId,
      completed: false,
      currentTime: { $gt: 5 },
    })
    .sort({ updatedAt: -1 })
    .limit(20)
    .toArray();

  if (progressItems.length > 0) {
    return progressItems.map((row: any) => {
      const isSeries =
        row["mediaType"] === "series" &&
        row["episode"] != null &&
        row["seriesId"] != null &&
        String(row["seriesId"]) !== String(row["streamId"]);

      const titleId = isSeries && row["seriesId"] ? (Number(row["seriesId"]) || row["seriesId"]) : (Number(row["streamId"]) || row["streamId"] || String(row["_id"]));

      let cleanTitle = row["title"] || "Transmissão";
      if (cleanTitle.includes(" - ")) {
        const parts = cleanTitle.split(" - ").map((p: string) => p.trim());
        if (parts.length === 2 && parts[0] && parts[1] && parts[0].toLowerCase() === parts[1].toLowerCase()) {
          cleanTitle = parts[0];
        }
      }

      return {
        id: titleId,
        streamId: row["streamId"] || String(row["_id"]),
        mediaType: (isSeries ? "tv" : "movie") as "movie" | "tv",
        title: cleanTitle,
        overview: "",
        posterPath: getHighResBannerUrl(row["posterPath"] || undefined),
        backdropPath: getHighResBannerUrl(row["backdropPath"] || undefined),
        currentTime: Number(row["currentTime"] || 0),
        duration: Number(row["duration"] || 0),
        percentage:
          row["duration"] && Number(row["duration"]) > 0
            ? Math.min(
                100,
                Math.round(
                  (Number(row["currentTime"] || 0) / Number(row["duration"])) * 100
                )
              )
            : 0,
        season: isSeries ? (row["season"] ?? undefined) : undefined,
        episode: isSeries ? (row["episode"] ?? undefined) : undefined,
        seriesId: isSeries ? (row["seriesId"] ?? undefined) : undefined,
        voteAverage: 0,
        year: null as string | null,
      };
    });
  }

  // 2. Fallback compatível para watch_history legado
  const filter: any = { user_id: session.id };
  if (activeProfileId) {
    filter.profile_id = activeProfileId;
  }

  const legacyData = await db
    .collection("watch_history")
    .find(filter)
    .sort({ watched_at: -1 })
    .limit(14)
    .toArray();

  return legacyData.map((row) => ({
    id: row["tmdb_id"],
    streamId: String(row["tmdb_id"]),
    mediaType: (row["media_type"] === "tv" ? "tv" : "movie") as "movie" | "tv",
    title: row["title"],
    overview: "",
    posterPath: getHighResBannerUrl(row["poster_path"]),
    backdropPath: getHighResBannerUrl(row["backdrop_path"]),
    currentTime: 0,
    duration: 0,
    percentage: 0,
    voteAverage: 0,
    year: null as string | null,
  }));
};

export const removeFromWatchHistory = async ({
  data,
}: {
  data: { tmdbId: number | string; mediaType?: "movie" | "tv" };
}) => {
  const session = await getSession();
  if (!session) throw new Error("Unauthorized");
  const userId = session.id;

  const activeProfileId = await getSelectedProfileId(session.id);
  if (!activeProfileId) throw new Error("PROFILE_REQUIRED");

  // Server Action arguments are untrusted JSON, regardless of their TypeScript annotation.
  const input = z.object({
    tmdbId: z.union([z.number().int().nonnegative(), z.string().regex(/^\d{1,20}$/)]),
    mediaType: z.enum(["movie", "tv"]).optional(),
  }).parse(data);

  const db = await getDb();

  // Remove de watch_progress
  await db.collection("watch_progress").deleteOne({
    userId,
    profileId: activeProfileId,
    streamId: String(input.tmdbId),
  });

  // Remove também de watch_history legado
  await db.collection("watch_history").deleteOne({
    user_id: userId,
    profile_id: activeProfileId,
    tmdb_id: Number(input.tmdbId),
  });

  return { ok: true };
};

export const recordWatch = async ({
  data,
}: {
  data: z.infer<typeof itemSchema>;
}) => {
  const session = await getSession();
  if (!session) throw new Error("Unauthorized");
  const userId = session.id;

  const activeProfileId = await getSelectedProfileId(session.id);
  if (!activeProfileId) throw new Error("PROFILE_REQUIRED");

  itemSchema.parse(data);

  const db = await getDb();
  const filter: any = {
    user_id: userId,
    tmdb_id: data.tmdbId,
    media_type: data.mediaType,
  };
  if (activeProfileId) {
    filter.profile_id = activeProfileId;
  }

  await db.collection("watch_history").updateOne(
    filter,
    {
      $set: {
        user_id: userId,
        profile_id: activeProfileId,
        tmdb_id: data.tmdbId,
        media_type: data.mediaType,
        title: data.title,
        poster_path: data.posterPath ?? null,
        backdrop_path: data.backdropPath ?? null,
        watched_at: new Date(),
      },
    },
    { upsert: true },
  );

  return { ok: true };
};

