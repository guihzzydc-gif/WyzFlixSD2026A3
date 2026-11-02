"use server";

import {
  getVodStreams,
  getSeriesList,
  getSeriesInfo,
  getVodInfo,
  normalizeVod,
  normalizeSeries,
  buildStreamUrl,
  getConfig,
  getHighResBannerUrl,
  extractBackdrop,
  cleanTitle,
  cleanPlot,
  sanitizeTmdbOrImdbId,
  type TitleSummary,
  type TitleDetail,
  type Episode,
  type Row,
  type KingplusSeries,
  type KingplusVod,
} from "./kingplus";
import { getCache, setCache, getOrFetchWithLock, clearCachePattern, clearAllCache } from "./cache";
import { getTmdbBackdrop, getTmdbDetailsById, getTmdbTrailer, extractYoutubeKey, searchYoutubeTrailerDirect } from "./tmdb.service";
import { getDb } from "./db";
import { requireProfileAccess } from "./api-auth";
import { paginateCatalog, parseCatalogQuery, filterCatalogByTitle } from "./catalog-pagination";
import { loadCatalog } from "./catalog";
import { ObjectId } from "mongodb";
import { isUserDev } from "./subscription";

// HOME ROWS

export async function getHomeRows(): Promise<{ heroes: TitleSummary[]; rows: Row[] }> {
  await requireProfileAccess();
  const cacheKey = "wyz_home_rows_v2";
  
  return getOrFetchWithLock(cacheKey, async () => {
    // Fetch all VODs and Series in parallel
    const [allVod, allSeries] = await Promise.all([
      getVodStreams(),
      getSeriesList().catch(() => []),
    ]);

    // Filter categories locally from allVod using category_id for ultra-fast response
    const acao = allVod.filter((v) => Number(v.category_id) === 1);
    const comedia = allVod.filter((v) => Number(v.category_id) === 5);
    const terror = allVod.filter((v) => Number(v.category_id) === 22);
    const drama = allVod.filter((v) => Number(v.category_id) === 8);
    const ficcao = allVod.filter((v) => Number(v.category_id) === 13);
    const animacao = allVod.filter((v) => Number(v.category_id) === 2);

    // Sort by 'added' (timestamp) descending to get newest first
    const recentVod = [...allVod]
      .sort((a, b) => Number(b.added) - Number(a.added))
      .slice(0, 30)
      .map(normalizeVod);

    const recentSeries = [...allSeries]
      .sort((a, b) => Number(b.added) - Number(a.added))
      .slice(0, 20)
      .map(normalizeSeries);

    // Pick top candidates to enrich with true TMDB horizontal backdrops
    const heroCandidates = [...recentVod, ...recentSeries].filter(item => item.posterPath || item.backdropPath).slice(0, 10);
    const enrichedHeroes: TitleSummary[] = [];

    const details = await Promise.allSettled(
      heroCandidates.slice(0, 8).map(async (candidate) => {
        // 1. Query TMDB directly with title and mediaType
        const tmdb = await getTmdbBackdrop(candidate.title, candidate.mediaType, candidate.year).catch(() => null);
        if (tmdb?.backdropPath) {
          return {
            ...candidate,
            backdropPath: tmdb.backdropPath,
            posterPath: tmdb.posterPath || getHighResBannerUrl(candidate.posterPath),
            overview: candidate.overview || tmdb.overview || "",
            voteAverage: candidate.voteAverage > 0 ? candidate.voteAverage : (tmdb.voteAverage || 0),
            tmdbId: tmdb.tmdbId ? String(tmdb.tmdbId) : candidate.tmdbId,
          };
        }

        // 2. Fallback to Xtream stream info
        if (candidate.mediaType === "movie") {
          const info = await getVodInfo(candidate.id).catch(() => null);
          const backdrop = info ? (extractBackdrop(info.info) || extractBackdrop(info.movie_data)) : null;
          return {
            ...candidate,
            backdropPath: backdrop || candidate.backdropPath,
            posterPath: getHighResBannerUrl(candidate.posterPath),
          };
        } else {
          const info = await getSeriesInfo(candidate.id).catch(() => null);
          const backdrop = info ? extractBackdrop(info.info) : null;
          return {
            ...candidate,
            backdropPath: backdrop || candidate.backdropPath,
            posterPath: getHighResBannerUrl(candidate.posterPath),
          };
        }
      })
    );

    for (const res of details) {
      if (res.status === "fulfilled" && res.value) {
        enrichedHeroes.push(res.value);
      }
    }

    const heroes = (enrichedHeroes.length > 0 ? enrichedHeroes : heroCandidates).slice(0, 5);

    const rows: Row[] = [
      { title: "Adicionados recentemente", items: recentVod },
      { title: "Séries populares", items: recentSeries },
      {
        title: "Ação",
        items: acao
          .sort((a, b) => Number(b.added) - Number(a.added))
          .slice(0, 20)
          .map(normalizeVod),
      },
      {
        title: "Comédia",
        items: comedia
          .sort((a, b) => Number(b.added) - Number(a.added))
          .slice(0, 20)
          .map(normalizeVod),
      },
      {
        title: "Terror",
        items: terror
          .sort((a, b) => Number(b.added) - Number(a.added))
          .slice(0, 20)
          .map(normalizeVod),
      },
      {
        title: "Drama",
        items: drama
          .sort((a, b) => Number(b.added) - Number(a.added))
          .slice(0, 20)
          .map(normalizeVod),
      },
      {
        title: "Ficção Científica",
        items: ficcao
          .sort((a, b) => Number(b.added) - Number(a.added))
          .slice(0, 20)
          .map(normalizeVod),
      },
      {
        title: "Animação",
        items: animacao
          .sort((a, b) => Number(b.added) - Number(a.added))
          .slice(0, 20)
          .map(normalizeVod),
      },
    ].filter(row => row.items.length > 0);

    return { heroes, rows };
  }, 5);
}


// SEARCH

interface SearchParams {
  q?: string | undefined;
  type?: "all" | "movie" | "tv" | undefined;
  genre?: number | undefined;
  sortBy?: "relevance" | "rating" | "recent" | undefined;
  page?: number | undefined;
}

function normalizeSearchText(str: string): string {
  return (str || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[&]/g, " e ")
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export async function searchTitles({ data }: { data: SearchParams }): Promise<TitleSummary[]> {
  await requireProfileAccess();
  const rawQuery = (data.q || "").trim();
  const normalizedQuery = normalizeSearchText(rawQuery);
  const queryTokens = normalizedQuery.split(" ").filter(t => t.length > 0);
  const type = data.type || "all";
  const genreId = data.genre ? Number(data.genre) : undefined;
  const sortBy = data.sortBy || "relevance";

  const [allVod, allSeries] = await Promise.all([
    getVodStreams().catch(() => []),
    getSeriesList().catch(() => []),
  ]);

  interface ScoredTitle {
    item: TitleSummary;
    score: number;
    added: number;
    rating: number;
  }

  const scored: ScoredTitle[] = [];

  const checkMatches = (
    rawName: string,
    plot: string | undefined,
    genreStr: string | undefined,
    itemCategoryId: number,
    itemType: "movie" | "tv"
  ): number => {
    // Check type match
    if (type !== "all" && type !== itemType) return -1;

    // Check genre match
    if (genreId !== undefined) {
      if (genreId === 999) {
        // Anime
        const nameLower = rawName.toLowerCase();
        const isAnime = itemCategoryId === 2 || 
          nameLower.includes("anime") || 
          nameLower.includes("naruto") || 
          nameLower.includes("dragon") || 
          nameLower.includes("attack");
        if (!isAnime) return -1;
      } else if (itemCategoryId !== genreId) {
        // Also check if genre text contains genre name if category id didn't match directly
        const gLower = (genreStr || "").toLowerCase();
        const matchesCategory = itemCategoryId === genreId;
        if (!matchesCategory && !gLower.includes(String(genreId))) {
          return -1;
        }
      }
    }

    // If no text query, everything matches with base score
    if (!normalizedQuery) return 10;

    const normName = normalizeSearchText(rawName);
    const normPlot = normalizeSearchText(plot || "");

    // Exact name match
    if (normName === normalizedQuery) return 100;

    // Starts with query
    if (normName.startsWith(normalizedQuery)) return 80;

    // Name contains the full query phrase
    if (normName.includes(normalizedQuery)) return 60;

    // Check all tokens
    const allTokensInName = queryTokens.every(tok => normName.includes(tok));
    if (allTokensInName) return 50;

    // Partial tokens in name
    const tokensInNameCount = queryTokens.filter(tok => normName.includes(tok)).length;
    if (tokensInNameCount > 0) {
      return 20 + (tokensInNameCount / queryTokens.length) * 20;
    }

    // Plot contains full query
    if (normPlot.includes(normalizedQuery)) return 15;

    // Any token in plot
    const tokensInPlotCount = queryTokens.filter(tok => normPlot.includes(tok)).length;
    if (tokensInPlotCount > 0) {
      return 5 + (tokensInPlotCount / queryTokens.length) * 5;
    }

    return -1;
  };

  // Process Movies (VOD)
  if (type === "all" || type === "movie") {
    for (const v of allVod) {
      const score = checkMatches(v.name, v.plot, v.genre, Number(v.category_id), "movie");
      if (score > 0) {
        scored.push({
          item: normalizeVod(v),
          score,
          added: Number(v.added) || 0,
          rating: parseFloat(v.rating) || 0,
        });
      }
    }
  }

  // Process Series
  if (type === "all" || type === "tv") {
    for (const s of allSeries) {
      const score = checkMatches(s.name, s.plot, s.genre, Number(s.category_id), "tv");
      if (score > 0) {
        scored.push({
          item: normalizeSeries(s),
          score,
          added: Number(s.added) || 0,
          rating: parseFloat(s.rating) || 0,
        });
      }
    }
  }

  // Sort results
  if (sortBy === "rating") {
    scored.sort((a, b) => b.rating - a.rating || b.score - a.score);
  } else if (sortBy === "recent") {
    scored.sort((a, b) => b.added - a.added || b.score - a.score);
  } else {
    // Relevance
    scored.sort((a, b) => b.score - a.score || b.rating - a.rating || b.added - a.added);
  }

  return scored.slice(0, 80).map(s => s.item);
}

// CATALOG PAGES

export async function getMoviesPage(input: { page?: number; pageSize?: number; query?: string } = {}) {
  await requireProfileAccess();
  const { query, ...pagination } = parseCatalogQuery(input);
  const cacheKey = "wyz_movies_catalog_v2";

  const catalog = await getOrFetchWithLock(cacheKey, async () => {
    const vods = await getVodStreams();
    const normalized = [...vods]
      .sort((a, b) => Number(b.added) - Number(a.added))
      .map(normalizeVod);

    const hero = normalized[0];

    return {
      hero,
      items: normalized,
    };
  }, 0.25);
  const filtered = filterCatalogByTitle(catalog.items, query);
  return { ...paginateCatalog(filtered, pagination), catalogTotal: catalog.items.length, hero: catalog.hero };
}

export async function getSeriesPage(): Promise<{ hero: TitleSummary | undefined; items: TitleSummary[] }> {
  await requireProfileAccess();
  const { items } = await loadCatalog("series");
  return { hero: items[0], items };
}

export async function getAnimePage(): Promise<{ hero: TitleSummary | undefined; items: TitleSummary[] }> {
  await requireProfileAccess();
  const { items } = await loadCatalog("anime");
  return { hero: items[0], items };
}

// TITLE DETAIL & RESOLVERS

async function resolveVodId(
  id: number,
  allVods: KingplusVod[]
): Promise<{ vod: KingplusVod | null; vodId: number } | null> {
  // 1. Direct stream_id match
  const direct = allVods.find((v) => Number(v.stream_id) === Number(id));
  if (direct) return { vod: direct, vodId: Number(direct.stream_id) };

  // 2. TMDB or IMDB ID match
  const tmdbMatch = allVods.find(
    (v) => String(v.tmdb_id) === String(id) || String(v.custom_sid) === String(id)
  );
  if (tmdbMatch) return { vod: tmdbMatch, vodId: Number(tmdbMatch.stream_id) };

  // 3. TMDB Details lookup if id is a TMDB movie ID
  try {
    const tmdbMedia = await getTmdbDetailsById(id, "movie").catch(() => null);
    if (tmdbMedia && tmdbMedia.tmdbId) {
      const found = allVods.find(
        (v) => String(v.tmdb_id) === String(tmdbMedia.tmdbId)
      );
      if (found) return { vod: found, vodId: Number(found.stream_id) };
    }
  } catch {}

  return null;
}

async function resolveSeriesId(
  id: number,
  allSeries: KingplusSeries[]
): Promise<{ series: KingplusSeries | null; seriesId: number } | null> {
  // 1. Direct series_id match
  const direct = allSeries.find((s) => Number(s.series_id) === Number(id));
  if (direct) return { series: direct, seriesId: Number(direct.series_id) };

  // 2. TMDB ID match in series list
  const tmdbMatch = allSeries.find((s) => String(s.tmdb_id) === String(id));
  if (tmdbMatch) return { series: tmdbMatch, seriesId: Number(tmdbMatch.series_id) };

  // 3. Check MongoDB watch_progress collection if id is an episode streamId or old seriesId
  try {
    const db = await getDb();
    const wp: any = await db.collection("watch_progress").findOne({
      $or: [{ streamId: String(id) }, { seriesId: String(id) }],
    });
    if (wp) {
      const wpSeriesId = wp["seriesId"];
      const wpTitle = wp["title"];
      if (wpSeriesId && String(wpSeriesId) !== String(id)) {
        const found = allSeries.find(
          (s) => Number(s.series_id) === Number(wpSeriesId)
        );
        if (found) return { series: found, seriesId: Number(found.series_id) };
      }
      if (wpTitle && typeof wpTitle === "string") {
        const rawSeriesTitle = wpTitle.split(" - ")[0]?.trim().toLowerCase();
        if (rawSeriesTitle) {
          const found = allSeries.find(
            (s) =>
              (s.name || "").toLowerCase() === rawSeriesTitle ||
              cleanTitle(s.name).toLowerCase() === cleanTitle(rawSeriesTitle).toLowerCase()
          );
          if (found) return { series: found, seriesId: Number(found.series_id) };
        }
      }
    }
  } catch (err) {
    console.warn("[resolveSeriesId] DB lookup non-fatal error:", err);
  }

  // 4. TMDB Details lookup if id is a TMDB series ID
  try {
    const tmdbMedia = await getTmdbDetailsById(id, "tv").catch(() => null);
    if (tmdbMedia && tmdbMedia.tmdbId) {
      const found = allSeries.find(
        (s) => String(s.tmdb_id) === String(tmdbMedia.tmdbId)
      );
      if (found) return { series: found, seriesId: Number(found.series_id) };
    }
  } catch {}

  return null;
}

export async function getTitleDetail({
  data,
}: {
  data: { mediaType: "movie" | "tv"; id: number };
}): Promise<TitleDetail & { tmdbId?: string | undefined }> {
  await requireProfileAccess();
  const cacheKey = `wyz_title_${data.mediaType}_${data.id}`;

  return getOrFetchWithLock(cacheKey, async () => {
    try {
      if (data.mediaType === "movie") {
        let [info, allVods] = await Promise.all([
          getVodInfo(data.id),
          getVodStreams().catch(() => []),
        ]);
        let vod = info?.info || allVods.find((v) => Number(v.stream_id) === Number(data.id));

        if (!vod) {
          const resolved = await resolveVodId(data.id, allVods);
          if (resolved) {
            vod = resolved.vod || undefined;
            if (resolved.vodId !== data.id) {
              info = await getVodInfo(resolved.vodId);
              if (info?.info) vod = info.info;
            }
          }
        }

        if (!vod) {
          return {
            id: data.id,
            mediaType: "movie",
            title: "Título Indisponível",
            overview: "Este título não está disponível no catálogo no momento.",
            posterPath: null,
            backdropPath: null,
            voteAverage: 0,
            year: null,
            tagline: null,
            genres: [],
            runtime: null,
            seasons: [],
            cast: [],
            trailerKey: null,
            similar: [],
            streamType: "vod",
            streams: [],
          };
        }

        const genres = vod.genre ? vod.genre.split(",").map((g: string) => g.trim()) : [];
        const title = cleanTitle(vod.name);
        const year = vod.releasedate ? vod.releasedate.slice(0, 4) : null;
        
        // Match all versions of this movie from allVods (e.g. FHD, HD, 4K, Legendado, etc)
        const formatVodStreamName = (rawName: string): string => {
          const upper = rawName.toUpperCase();
          const isLeg = upper.includes("LEG") || upper.includes("LEGENDADO");
          const is4K = upper.includes("4K") || upper.includes("2160P") || upper.includes("UHD");
          const isFHD = upper.includes("FHD") || upper.includes("1080P");
          const isHD = upper.includes("HD") || upper.includes("720P");
          
          let quality = is4K ? "4K (UHD)" : isFHD ? "FHD" : isHD ? "HD" : "HD";
          let audio = isLeg ? "Legendado" : "Áudio Português";
          return `${quality} (${audio})`;
        };

        const validCustomSid = sanitizeTmdbOrImdbId(vod.custom_sid);
        const validTmdbId = sanitizeTmdbOrImdbId(vod.tmdb_id);
        const currentStreamId = Number(vod.stream_id);

        const matchingVods = allVods.filter(v => {
          const vStreamId = Number(v.stream_id);
          if (vStreamId === currentStreamId) return true;
          
          const vTmdbId = sanitizeTmdbOrImdbId(v.tmdb_id);
          if (validTmdbId && vTmdbId && validTmdbId === vTmdbId) return true;
          
          const vCustomSid = sanitizeTmdbOrImdbId(v.custom_sid);
          if (validCustomSid && vCustomSid && validCustomSid === vCustomSid) return true;
          
          const vClean = cleanTitle(v.name).toLowerCase();
          const targetClean = title.toLowerCase();
          return Boolean(vClean && targetClean && vClean === targetClean);
        });

        let streams: { id: number; name: string }[] = [];
        const seenIds = new Set<number>();

        // Always ensure the active current vod stream is FIRST
        streams.push({
          id: currentStreamId,
          name: formatVodStreamName(vod.name),
        });
        seenIds.add(currentStreamId);

        // Add any alternate versions found
        for (const v of matchingVods) {
          const sId = Number(v.stream_id);
          if (!seenIds.has(sId)) {
            seenIds.add(sId);
            streams.push({
              id: sId,
              name: formatVodStreamName(v.name),
            });
          }
        }

        // Deduplicate stream names if multiple have identical labels
        const seenNames = new Map<string, number>();
        streams = streams.map(s => {
          const count = (seenNames.get(s.name) || 0) + 1;
          seenNames.set(s.name, count);
          return {
            id: s.id,
            name: count > 1 ? `${s.name} #${count}` : s.name,
          };
        });

        // Find similar movies in the same category or genre
        const similar: TitleSummary[] = allVods
          .filter(v => Number(v.stream_id) !== Number(data.id) && (Number(v.category_id) === Number(vod.category_id) || (genres[0] && v.genre?.includes(genres[0]))))
          .slice(0, 14)
          .map(normalizeVod);

        // Fetch TMDB backdrop and poster
        const tmdb = await getTmdbBackdrop(title, "movie", year).catch(() => null);
        const poster = tmdb?.posterPath || getHighResBannerUrl(vod.stream_icon) || null;
        const backdrop = tmdb?.backdropPath || (info?.info ? extractBackdrop(info.info) : null) || (info?.movie_data ? extractBackdrop(info.movie_data) : null) || poster;

        return {
          id: vod.stream_id,
          mediaType: "movie",
          title,
          overview: tmdb?.overview || cleanPlot(vod.plot),
          posterPath: poster,
          backdropPath: backdrop,
          voteAverage: tmdb?.voteAverage || parseFloat(vod.rating) || 0,
          year,
          tagline: null,
          genres,
          runtime: null,
          seasons: [],
          cast: [],
          trailerKey: tmdb?.trailerKey || null,
          similar,
          streamType: "vod",
          streams,
          tmdbId: (tmdb?.tmdbId ? String(tmdb.tmdbId) : undefined) || validCustomSid || validTmdbId,
        };
      }

      // Series
      let [info, allSeries] = await Promise.all([
        getSeriesInfo(data.id),
        getSeriesList().catch(() => []),
      ]);
      let seriesFromList = allSeries.find(s => Number(s.series_id) === Number(data.id));
      let series = info?.info || seriesFromList;

      if (!series) {
        const resolved = await resolveSeriesId(data.id, allSeries);
        if (resolved) {
          series = resolved.series || undefined;
          if (resolved.seriesId !== data.id) {
            info = await getSeriesInfo(resolved.seriesId);
            if (info?.info) series = info.info;
          }
        }
      }

      if (!series) {
        return {
          id: data.id,
          mediaType: "tv",
          title: "Série Indisponível",
          overview: "Esta série não está disponível no catálogo no momento.",
          posterPath: null,
          backdropPath: null,
          voteAverage: 0,
          year: null,
          tagline: null,
          genres: [],
          runtime: null,
          seasons: [],
          cast: [],
          trailerKey: null,
          similar: [],
          streamType: "series",
          streams: [],
        };
      }

      const genres = series.genre ? series.genre.split(",").map((g: string) => g.trim()) : [];
      const title = cleanTitle(series.name);
      const year = series.releaseDate ? series.releaseDate.slice(0, 4) : null;

      const seasonEntries = Object.entries(info?.episodes || {});
      const seasons = seasonEntries.length > 0
        ? seasonEntries.map(([seasonNum, eps]) => ({
            seasonNumber: parseInt(seasonNum, 10),
            name: `Temporada ${seasonNum}`,
            episodeCount: eps.length,
          }))
        : [{ seasonNumber: 1, name: "Temporada 1", episodeCount: 1 }];

      // Find similar series
      const targetSeriesId = Number(series.series_id);
      const similar: TitleSummary[] = allSeries
        .filter(s => Number(s.series_id) !== targetSeriesId && (Number(s.category_id) === Number(series.category_id) || (genres[0] && s.genre?.includes(genres[0]))))
        .slice(0, 14)
        .map(normalizeSeries);

      // Fetch TMDB backdrop and poster for Series
      const tmdb = await getTmdbBackdrop(title, "tv", year).catch(() => null);
      const poster = tmdb?.posterPath || getHighResBannerUrl(series.cover) || null;
      const backdrop = tmdb?.backdropPath || (info?.info ? extractBackdrop(info.info) : null) || poster;
      const resolvedTrailer = tmdb?.trailerKey || extractYoutubeKey(series.youtube_trailer) || null;

      return {
        id: series.series_id,
        mediaType: "tv",
        title,
        overview: tmdb?.overview || cleanPlot(series.plot),
        posterPath: poster,
        backdropPath: backdrop,
        voteAverage: tmdb?.voteAverage || parseFloat(series.rating) || 0,
        year,
        tagline: null,
        genres,
        runtime: null,
        seasons,
        cast: [],
        trailerKey: resolvedTrailer,
        similar,
        streamType: "series",
        tmdbId: (tmdb?.tmdbId ? String(tmdb.tmdbId) : undefined) || sanitizeTmdbOrImdbId(series.tmdb_id),
      };
    } catch (error) {
      console.warn("[getTitleDetail] Fallback error:", error);
      return {
        id: data.id,
        mediaType: data.mediaType,
        title: "Serviço Indisponível",
        overview: "O provedor de transmissão está offline ou instável no momento. Por favor, tente novamente mais tarde.",
        posterPath: null,
        backdropPath: null,
        voteAverage: 0,
        year: null,
        tagline: "Instabilidade no Provedor",
        genres: [],
        runtime: null,
        seasons: [],
        cast: [],
        trailerKey: null,
        similar: [],
        streamType: data.mediaType === "movie" ? "vod" : "series",
        streams: [],
        error: "Provider Offline"
      };
    }
  }, 5);
}

// DEDICATED TRAILER RESOLVER (PORTUGUESE PREFERRED)

export async function getTrailerForTitle({
  data,
}: {
  data: {
    title: string;
    mediaType?: "movie" | "tv";
    year?: string | null;
    tmdbId?: string | number | null;
  };
}): Promise<string | null> {
  await requireProfileAccess();
  const mediaType = data.mediaType === "tv" ? "tv" : "movie";
  if (data.tmdbId) {
    const fromId = await getTmdbTrailer(data.tmdbId, mediaType, data.title, data.year).catch(() => null);
    if (fromId) return fromId;
  }
  const tmdb = await getTmdbBackdrop(data.title, mediaType, data.year).catch(() => null);
  if (tmdb?.trailerKey) return tmdb.trailerKey;
  return searchYoutubeTrailerDirect(data.title, data.year).catch(() => null);
}

// SEASON EPISODES

export async function getSeasonEpisodes({
  data,
}: {
  data: { id: number; seasonNumber: number };
}): Promise<Episode[]> {
  await requireProfileAccess();
  const cacheKey = `wyz_episodes_${data.id}_s${data.seasonNumber}`;

  return getOrFetchWithLock(cacheKey, async () => {
    let info = await getSeriesInfo(data.id);
    if (!info) {
      const allSeries = await getSeriesList().catch(() => []);
      const resolved = await resolveSeriesId(data.id, allSeries);
      if (resolved && resolved.seriesId !== data.id) {
        info = await getSeriesInfo(resolved.seriesId);
      }
    }
    if (!info) return [];
    const seasonKey = String(data.seasonNumber);
    const eps = info.episodes?.[seasonKey] ?? [];

    return eps.map(ep => ({
      id: parseInt(ep.id, 10),
      episodeNumber: parseInt(ep.episode_num, 10),
      name: cleanTitle(ep.title),
      overview: cleanPlot(ep.info?.plot),
      stillPath: ep.info?.movie_image || null,
      runtime: ep.info?.duration ? parseInt(ep.info.duration, 10) || null : null,
    }));
  }, 5);
}



// ALTERNATE STREAMS (M3U Parsing)

let m3uCache: string | null = null;
let m3uCacheTime = 0;

async function getCachedM3U(): Promise<string> {
  const now = Date.now();
  if (m3uCache && (now - m3uCacheTime < 60 * 60 * 1000)) {
    return m3uCache;
  }
  
  const { username, password, baseUrl } = getConfig();
  // Standard m3u URL pattern based on user's link
  const url = `${baseUrl}/get.php?username=${username}&password=${password}&type=m3u_plus&output=m3u8`;
  
  try {
    const res = await fetch(url, { cache: "no-store" });
    if (!res.ok) throw new Error("Failed to fetch M3U");
    m3uCache = await res.text();
    m3uCacheTime = now;
    return m3uCache;
  } catch (err) {
    console.error("M3U Fetch Error", err);
    return "";
  }
}

async function getAlternateStreams(title: string, year: string | null) {
  try {
    const m3u = await getCachedM3U();
    if (!m3u) return [];
    
    const lines = m3u.split('\n');
    const streams: { id: number; name: string }[] = [];
    
    const searchTarget = year ? `${title} (${year})` : title;
    
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      if (line && line.includes(searchTarget) && line.includes("#EXTINF")) {
        const extInf = line;
        const nextLine = lines[i+1] || "";
        
        if (nextLine.includes("id=")) {
           const idMatch = nextLine.match(/id=(\d+)/);
           if (idMatch && idMatch[1]) {
             const id = parseInt(idMatch[1], 10);
             let name = "HD (Áudio Português)";
             
             const nameMatch = extInf.match(/tvg-name="([^"]+)"/);
             if (nameMatch && nameMatch[1]) {
                let rawName = nameMatch[1];
                rawName = rawName.replace(searchTarget, "");
                rawName = rawName.replace(`${title}`, "");
                rawName = rawName.replace(/^[\s\|]+|[\s\|]+$/g, ""); 
                if (rawName.trim()) name = rawName.trim();
             }
             streams.push({ id, name });
           }
        }
      }
    }
    
    const unique = Array.from(new Map(streams.map(s => [s.id, s])).values());
    return unique;
  } catch (err) {
    console.error("Error getting alternate streams:", err);
    return [];
  }
}

// GENRES OVERVIEW

export interface GenreOverview {
  id: string;
  name: string;
  badge: string;
  description: string;
  accent: string;
  itemCount: number;
  posters: string[];
}

export async function getGenresOverview(): Promise<GenreOverview[]> {
  await requireProfileAccess();
  const catalog = await loadCatalog("all");
  return catalog.categories.map(category => ({
    id: category.key,
    name: category.name,
    badge: category.mediaType === "tv" ? "SÉRIES" : "FILMES",
    description: category.name,
    accent: "#b41844",
    itemCount: category.count,
    posters: catalog.items.filter(item => item.categoryKey === category.key).map(item => item.posterPath).filter((path): path is string => Boolean(path)).slice(0, 3),
  }));
}


/**
 * Clears movie/series cache entries and forces a fresh reload
 */
export async function clearMoviesCache(): Promise<{ deletedCount: number }> {
  const auth = await requireProfileAccess();
  const user = await (await getDb()).collection("users").findOne({ _id: new ObjectId(auth.userId) });
  // Server Actions are callable independently of the admin HTTP route.
  if (!isUserDev(user)) throw new Error("FORBIDDEN");
  // Clear all page and detail caches
  const patterns = [
    /^wyz_home_rows(?:_v2)?$/,
    /^catalog_list_/,
    /^wyz_movies_page$/,
    /^wyz_movies_catalog_v2$/,
    /^wyz_series_page$/,
    /^wyz_animes_page$/,
    /^wyz_genres_overview$/,
    /^wyz_title_/,
    /^wyz_episodes_/,
    /^get_vod_/,
    /^get_series_/,
  ];

  let totalDeleted = 0;
  for (const pattern of patterns) {
    totalDeleted += await clearCachePattern(pattern);
  }

  return { deletedCount: totalDeleted };
}

/**
 * Clears the cache and immediately warms the primary movie catalogs
 */
export async function rebuildMoviesCache(): Promise<{
  success: boolean;
  deletedCount: number;
  homeRowsCount: number;
  moviesCount: number;
}> {
  await requireProfileAccess();
  const { deletedCount } = await clearMoviesCache();

  // Re-fetch and warm cache in parallel
  const [home, movies] = await Promise.all([
    getHomeRows().catch(() => ({ heroes: [], rows: [] })),
    getMoviesPage().catch(() => ({ hero: undefined, items: [] })),
  ]);

  return {
    success: true,
    deletedCount,
    homeRowsCount: home.rows.length,
    moviesCount: movies.items.length,
  };
}

