// KingPlus Xtream Codes API Client (server-side)



export interface KingplusCategory {
  category_id: number;
  category_name: string;
  parent_id: number | null;
}

export interface KingplusVod {
  stream_id: number;
  name: string;
  stream_icon: string;
  stream_type: "vod";
  container_extension: string;
  category_id: number;
  added: string;
  rating: string;
  plot: string;
  genre: string;
  releasedate: string;
  custom_sid: string | null; // IMDB ID
  tmdb_id?: string | number | null;
}

export interface KingplusSeries {
  series_id: number;
  name: string;
  cover: string;
  category_id: number;
  added: string;
  rating: string;
  plot: string;
  genre: string;
  releaseDate: string;
  youtube_trailer: string | null;
  last_modified: string | null;
  backdrop_path?: string | string[] | null;
  cover_big?: string | null;
  tmdb_id?: string | number | null;
}

export interface KingplusLiveStream {
  stream_id: number;
  name: string;
  stream_icon: string;
  stream_type: "live";
  container_extension: string;
  category_id: number;
  added: string;
  epg_channel_id: string | null;
  custom_sid: string | null;
}

export interface KingplusEpisode {
  id: string;
  episode_num: string;
  title: string;
  season: string;
  container_extension: string;
  added: string;
  info: {
    plot?: string;
    duration?: string;
    movie_image?: string;
    rating?: string;
  };
}

export interface KingplusSeriesInfo {
  info: KingplusSeries & {
    backdrop_path?: string | string[] | null;
    backdrop_urls?: string[] | null;
    backdrop?: string | null;
    cover_big?: string | null;
    movie_image?: string | null;
  };
  episodes: Record<string, KingplusEpisode[]>;
}

export interface KingplusVodInfo {
  info: KingplusVod & {
    name: string;
    backdrop_path?: string | string[] | null;
    backdrop_urls?: string[] | null;
    backdrop?: string | null;
    cover_big?: string | null;
    movie_image?: string | null;
    images?: string[] | null;
  };
  movie_data?: {
    stream_icon?: string;
    backdrop_path?: string | string[] | null;
    cover_big?: string | null;
  };
}


export type MediaType = "movie" | "tv" | "live";

export interface TitleSummary {
  id: number;
  mediaType: MediaType;
  title: string;
  overview: string;
  posterPath: string | null;
  backdropPath: string | null;
  voteAverage: number;
  year: string | null;
  genre?: string;
  streamType?: "vod" | "series" | "live";
  tmdbId?: string | undefined;
}

export interface TitleDetail extends TitleSummary {
  tagline: string | null;
  genres: string[];
  runtime: number | null;
  seasons: { seasonNumber: number; name: string; episodeCount: number }[];
  cast: CastMember[];
  trailerKey: string | null;
  similar: TitleSummary[];
  streams?: { id: number; name: string }[];
  error?: string;
}

export interface CastMember {
  id: number;
  name: string;
  character: string;
  profilePath: string | null;
}

export interface Episode {
  id: number;
  episodeNumber: number;
  name: string;
  overview: string;
  stillPath: string | null;
  runtime: number | null;
}

export type Row = { title: string; items: TitleSummary[] };


export function getConfig() {
  const baseUrl = process.env["KINGPLUS_XTREAM_URL"] || "https://kingplustv.com/api/v1/iptv/xtream";
  const username = process.env["KINGPLUS_USERNAME"] || "";
  const password = process.env["KINGPLUS_PASSWORD"] || "";
  return { baseUrl, username, password };
}

function apiUrl(action?: string, extraParams?: Record<string, string | number>): string {
  const { baseUrl, username, password } = getConfig();
  const url = new URL(`${baseUrl}/player_api.php`);
  url.searchParams.set("username", username);
  url.searchParams.set("password", password);
  if (action) url.searchParams.set("action", action);
  if (extraParams) {
    for (const [key, value] of Object.entries(extraParams)) {
      url.searchParams.set(key, String(value));
    }
  }
  return url.toString();
}

import { getCache, setCache } from "./cache";
import { getDevelopmentData } from "./development-catalog";

async function fetchApi<T>(action?: string, params?: Record<string, string | number>): Promise<T> {
  const config = getConfig();
  if (!config.username || !config.password) throw new Error("CATALOG_NOT_CONFIGURED");
  if (action) {
    const local = await getDevelopmentData(action, params?.["category_id"]);
    if (local) return local as T;
  }
  const url = apiUrl(action, params);
  
  // Create a unique cache key based on action and params
  const cacheKey = action ? `${action}_${JSON.stringify(params || {})}` : null;
  
  if (cacheKey) {
    const cachedData = await getCache<T>(cacheKey, action === "get_vod_streams" ? 0.25 : 10);
    if (cachedData) {
      return cachedData;
    }
  }

  const res = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(15000) });
  if (!res.ok) {
    await res.body?.cancel();
    throw new Error(`CATALOG_HTTP_${res.status}`);
  }
  const data = (await res.json()) as T;
  
  if (cacheKey) {
    await setCache(cacheKey, data);
  }
  
  return data;
}


export async function getVodCategories(): Promise<KingplusCategory[]> {
  return fetchApi<KingplusCategory[]>("get_vod_categories");
}

export async function getSeriesCategories(): Promise<KingplusCategory[]> {
  return fetchApi<KingplusCategory[]>("get_series_categories");
}

export async function getLiveCategories(): Promise<KingplusCategory[]> {
  return fetchApi<KingplusCategory[]>("get_live_categories");
}


export async function getVodStreams(categoryId?: number): Promise<KingplusVod[]> {
  const params: Record<string, string | number> = {};
  if (categoryId !== undefined) params["category_id"] = categoryId;
  return fetchApi<KingplusVod[]>("get_vod_streams", params);
}

export async function getSeriesList(categoryId?: number): Promise<KingplusSeries[]> {
  const params: Record<string, string | number> = {};
  if (categoryId !== undefined) params["category_id"] = categoryId;
  return fetchApi<KingplusSeries[]>("get_series", params);
}

export async function getLiveStreams(categoryId?: number): Promise<KingplusLiveStream[]> {
  const params: Record<string, string | number> = {};
  if (categoryId !== undefined) params["category_id"] = categoryId;
  return fetchApi<KingplusLiveStream[]>("get_live_streams", params);
}


export async function getVodInfo(vodId: number): Promise<KingplusVodInfo | null> {
  try {
    return await fetchApi<KingplusVodInfo>("get_vod_info", { vod_id: vodId });
  } catch (err: any) {
    console.warn(`[Kingplus getVodInfo] Info not found for vod_id ${vodId}:`, err?.message || err);
    return null;
  }
}

export async function getSeriesInfo(seriesId: number): Promise<KingplusSeriesInfo | null> {
  try {
    return await fetchApi<KingplusSeriesInfo>("get_series_info", { series_id: seriesId });
  } catch (err: any) {
    console.warn(`[Kingplus getSeriesInfo] Info not found for series_id ${seriesId}:`, err?.message || err);
    return null;
  }
}

export const CUSTOM_STREAM_OVERRIDES: Record<string, string> = {
  // O Menino do Pijama Listrado (stream_id: 1320, TMDB: 10144, IMDB: tt0914798)
  "1320": "https://cdnst54.tokyvideo.com/videos/474/474921/mp4/8141375d869b5b959e2b12006b7f8defbe2ef543fafb0c394faa29c2b339ce77.mp4?secure=7v6rDpobO6ESTxfTMdCg3A%3D%3D%2C1787180387",
  "10144": "https://cdnst54.tokyvideo.com/videos/474/474921/mp4/8141375d869b5b959e2b12006b7f8defbe2ef543fafb0c394faa29c2b339ce77.mp4?secure=7v6rDpobO6ESTxfTMdCg3A%3D%3D%2C1787180387",
  "tt0914798": "https://cdnst54.tokyvideo.com/videos/474/474921/mp4/8141375d869b5b959e2b12006b7f8defbe2ef543fafb0c394faa29c2b339ce77.mp4?secure=7v6rDpobO6ESTxfTMdCg3A%3D%3D%2C1787180387",
};


export function buildStreamUrl(streamId: number | string, type: "vod" | "live" | "series"): string {
  const key = String(streamId).trim();
  if (Object.hasOwn(CUSTOM_STREAM_OVERRIDES, key)) {
    return CUSTOM_STREAM_OVERRIDES[key]!;
  }
  // IDs must remain one path segment, never URLs, traversal or query strings.
  if (!/^\d{1,20}$/.test(key) || !["vod", "live", "series"].includes(type)) throw new Error("INVALID_STREAM_ID");

  const { baseUrl, username, password } = getConfig();
  if (type === "live") {
    return `${baseUrl}/live/${encodeURIComponent(username)}/${encodeURIComponent(password)}/${key}.m3u8`;
  }
  if (type === "series") {
    return `${baseUrl}/series/${encodeURIComponent(username)}/${encodeURIComponent(password)}/${key}.mp4`;
  }
  return `${baseUrl}/vod/${encodeURIComponent(username)}/${encodeURIComponent(password)}/${key}.mp4`;
}


export { getHighResBannerUrl, extractBackdrop, posterUrl, backdropUrl } from "./image-utils";
import { getHighResBannerUrl, extractBackdrop } from "./image-utils";


export function sanitizeTmdbOrImdbId(id: unknown): string | undefined {
  if (!id) return undefined;
  const s = String(id).trim();
  const lower = s.toLowerCase();
  if (lower === "" || lower === "none" || lower === "null" || lower === "undefined" || lower === "0" || lower === "-1") {
    return undefined;
  }
  return s;
}

export function cleanTitle(name: string): string {
  if (!name) return "";
  return name
    .replace(/\s*[\(\[](DUB|DUBLADO|LEG|LEGENDADO|NACIONAL|4K|FHD|HD|UHD|720P|1080P|2160P|\d{4})[\)\]]/gi, "")
    .replace(/\s*\[Nacional\]\s*/gi, "")
    .replace(/\s*\[Anime\]\s*/gi, "")
    .replace(/\s*-\s*Temporada\s*\d+.*/gi, "")
    .replace(/\s*T\d+\s*E\d+.*/gi, "")
    .trim();
}

export function cleanPlot(plot: string | null | undefined): string {
  if (!plot) return "";
  return plot
    .replace(/^\[.*?\]\s*/s, "")
    .trim();
}


export function normalizeVod(vod: KingplusVod): TitleSummary {
  const poster = getHighResBannerUrl(vod.stream_icon) || null;
  const validTmdbId = sanitizeTmdbOrImdbId(vod.tmdb_id) || sanitizeTmdbOrImdbId(vod.custom_sid);
  return {
    id: vod.stream_id,
    mediaType: "movie",
    title: cleanTitle(vod.name),
    overview: cleanPlot(vod.plot),
    posterPath: poster,
    backdropPath: poster,
    voteAverage: parseFloat(vod.rating) || 0,
    year: vod.releasedate ? vod.releasedate.slice(0, 4) : null,
    genre: vod.genre,
    streamType: "vod",
    tmdbId: validTmdbId,
  };
}

export function normalizeSeries(series: KingplusSeries): TitleSummary {
  const poster = getHighResBannerUrl(series.cover) || null;
  const backdrop = extractBackdrop(series) || poster;
  const validTmdbId = sanitizeTmdbOrImdbId(series.tmdb_id);
  return {
    id: series.series_id,
    mediaType: "tv",
    title: cleanTitle(series.name),
    overview: cleanPlot(series.plot),
    posterPath: poster,
    backdropPath: backdrop,
    voteAverage: parseFloat(series.rating) || 0,
    year: series.releaseDate ? series.releaseDate.slice(0, 4) : null,
    genre: series.genre,
    streamType: "series",
    tmdbId: validTmdbId,
  };
}

export function normalizeLive(live: KingplusLiveStream): TitleSummary {
  const icon = getHighResBannerUrl(live.stream_icon) || null;
  return {
    id: live.stream_id,
    mediaType: "live",
    title: live.name,
    overview: "",
    posterPath: icon,
    backdropPath: icon,
    voteAverage: 0,
    year: null,
    streamType: "live",
  };
}


export const SERIES_CATEGORIES: { id: number; name: string }[] = [
  { id: 1, name: "Ação" },
  { id: 2, name: "Animação" },
  { id: 25, name: "Anime" },
  { id: 3, name: "Aventura" },
  { id: 5, name: "Comédia" },
  { id: 7, name: "Documentário" },
  { id: 8, name: "Drama" },
  { id: 11, name: "Fantasia" },
  { id: 13, name: "Ficção Científica" },
  { id: 17, name: "Mistério" },
  { id: 20, name: "Romance" },
  { id: 21, name: "Suspense" },
  { id: 22, name: "Terror" },
];


