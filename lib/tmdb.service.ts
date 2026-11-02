
import { getOrFetchWithLock } from "./cache";

const TMDB_API_KEY = process.env["TMDB_API_KEY"] || "";
const TMDB_READ_TOKEN = process.env["TMDB_READ_TOKEN"] || "";
const TMDB_BASE_URL = "https://api.themoviedb.org/3";

export interface TmdbMediaResult {
  tmdbId: number | null;
  backdropPath: string | null;
  posterPath: string | null;
  overview?: string;
  voteAverage?: number;
  trailerKey?: string | null;
}

export function extractYoutubeKey(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const str = raw.trim();
  if (!str) return null;
  
  if (/^[a-zA-Z0-9_-]{11}$/.test(str)) {
    return str;
  }
  
  const match = str.match(/(?:youtu\.be\/|youtube\.com\/(?:embed\/|v\/|watch\?v=|watch\?.+&v=))([\w-]{11})/i);
  if (match && match[1]) {
    return match[1];
  }
  
  return null;
}

function cleanQueryTitle(rawTitle: string): string {
  if (!rawTitle) return "";
  return rawTitle
    .replace(/\s*\((DUB|DUBLADO|LEG|LEGENDADO|4K|FHD|HD|\d{4})\)/gi, "")
    .replace(/\s*\[(DUB|DUBLADO|LEG|LEGENDADO|4K|FHD|HD|\d{4})\]/gi, "")
    .replace(/\s*\[Nacional\]\s*/gi, "")
    .replace(/\s*\[Anime\]\s*/gi, "")
    .replace(/\s*T\d+\s*E\d+.*/gi, "")
    .replace(/\s*Temporada\s*\d+.*/gi, "")
    .trim();
}

const isCleanTrailer = (v: any) => {
  const name = (v?.name || "").toLowerCase();
  return (
    !name.includes("acessibilidade") &&
    !name.includes("audiodescrição") &&
    !name.includes("audio descrição") &&
    !name.includes("com libras")
  );
};

/**
 * Directly searches YouTube for the official Brazilian trailer (Dublado / Oficial Brasil).
 */
export async function searchYoutubeTrailerDirect(
  title: string,
  year?: string | null
): Promise<string | null> {
  const clean = cleanQueryTitle(title);
  if (!clean) return null;

  const cacheKey = `yt_direct_v2_${clean.toLowerCase()}_${year || ""}`;

  return getOrFetchWithLock(cacheKey, async () => {
    try {
      const queries = [
        `${clean} ${year || ""} trailer oficial dublado brasil`,
        `${clean} trailer oficial dublado`,
        `${clean} trailer oficial brasil`,
        `${clean} trailer oficial`,
      ];

      for (const q of queries) {
        const url = `https://www.youtube.com/results?search_query=${encodeURIComponent(q)}`;
        const res = await fetch(url, {
          headers: {
            "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36",
            "Accept-Language": "pt-BR,pt;q=0.9,en-US;q=0.8,en;q=0.7",
          },
          next: { revalidate: 86400 },
        });
        if (!res.ok) continue;

        const html = await res.text();
        const regex = /"videoId":"([a-zA-Z0-9_-]{11})"/g;
        let match;
        while ((match = regex.exec(html)) !== null) {
          const id = match[1];
          if (id) return id;
        }
      }
      return null;
    } catch (err) {
      console.warn("[YouTube Direct Search Error]", err);
      return null;
    }
  }, 24);
}

/**
 * Searches TMDB and YouTube for the official trailer of a movie or TV show, prioritizing Brazilian official trailers.
 */
export async function getTmdbTrailer(
  tmdbId: number | string,
  mediaType: "movie" | "tv" = "movie",
  title?: string,
  year?: string | null
): Promise<string | null> {
  if (!tmdbId && !title) return null;
  const cacheKey = `tmdb_trailer_hybrid_${mediaType}_${tmdbId || title}_${year || ""}`;

  return getOrFetchWithLock(cacheKey, async () => {
    try {
      const type = mediaType === "tv" ? "tv" : "movie";
      const headers: Record<string, string> = {};
      if (TMDB_READ_TOKEN) {
        headers["Authorization"] = `Bearer ${TMDB_READ_TOKEN}`;
      }

      // 1. Prioritize pt-BR videos from TMDB
      if (tmdbId) {
        const urlPt = `${TMDB_BASE_URL}/${type}/${tmdbId}/videos?api_key=${TMDB_API_KEY}&language=pt-BR`;
        const resPt = await fetch(urlPt, { headers, next: { revalidate: 86400 } });
        let videos: any[] = [];
        if (resPt.ok) {
          const dataPt = await resPt.json();
          videos = (dataPt.results || []).filter((v: any) => v.site === "YouTube" && v.key);
        }

        if (videos.length > 0) {
          // Priority 1: Official Trailer Dublado / Oficial in Portuguese (excluding accessibility audio-descriptions)
          const dublado = videos.find(
            (v: any) =>
              v.type === "Trailer" &&
              isCleanTrailer(v) &&
              (v.name.toLowerCase().includes("dublado") || v.name.toLowerCase().includes("oficial"))
          );
          if (dublado?.key) return extractYoutubeKey(dublado.key);

          // Priority 2: Any standard Trailer in Portuguese
          const trailer = videos.find((v: any) => v.type === "Trailer" && isCleanTrailer(v));
          if (trailer?.key) return extractYoutubeKey(trailer.key);

          // Priority 3: Teaser in Portuguese
          const teaser = videos.find((v: any) => v.type === "Teaser" && isCleanTrailer(v));
          if (teaser?.key) return extractYoutubeKey(teaser.key);
        }
      }

      // 2. Direct YouTube search for Brazilian official trailer
      if (title) {
        const directYt = await searchYoutubeTrailerDirect(title, year);
        if (directYt) return directYt;
      }

      // 3. Fallback: Query all languages from TMDB
      if (tmdbId) {
        const urlAll = `${TMDB_BASE_URL}/${type}/${tmdbId}/videos?api_key=${TMDB_API_KEY}&include_video_language=pt,pt-BR,en,null`;
        const resAll = await fetch(urlAll, { headers, next: { revalidate: 86400 } });
        if (resAll.ok) {
          const dataAll = await resAll.json();
          const allVids = (dataAll.results || []).filter((v: any) => v.site === "YouTube" && v.key);

          if (allVids.length > 0) {
            const ptVid = allVids.find(
              (v: any) =>
                isCleanTrailer(v) &&
                (v.iso_639_1 === "pt" ||
                  v.name.toLowerCase().includes("dublado") ||
                  v.name.toLowerCase().includes("legendado") ||
                  v.name.toLowerCase().includes("oficial"))
            );
            if (ptVid?.key) return extractYoutubeKey(ptVid.key);

            const official = allVids.find((v: any) => v.type === "Trailer" && v.official && isCleanTrailer(v));
            if (official?.key) return extractYoutubeKey(official.key);

            const anyTrailer = allVids.find((v: any) => v.type === "Trailer" && isCleanTrailer(v));
            if (anyTrailer?.key) return extractYoutubeKey(anyTrailer.key);
          }
        }
      }

      return null;
    } catch (err) {
      console.warn("[getTmdbTrailer Error]", err);
      return null;
    }
  }, 24);
}

/**
 * Searches TMDB for a movie or TV show by title and returns backdrop, poster and preferred Portuguese trailer.
 */
export async function getTmdbBackdrop(
  title: string,
  mediaType: "movie" | "tv" | "live" = "movie",
  year?: string | null
): Promise<TmdbMediaResult | null> {
  if (!title || mediaType === "live" || (!TMDB_API_KEY && !TMDB_READ_TOKEN)) return null;

  const cleanTitle = cleanQueryTitle(title);
  if (!cleanTitle) return null;

  const cacheKey = `tmdb_backdrop_${mediaType}_${cleanTitle.toLowerCase()}_${year || ""}`;

  return getOrFetchWithLock(cacheKey, async () => {
    try {
      const type = mediaType === "tv" ? "tv" : "movie";
      const params = new URLSearchParams({
        api_key: TMDB_API_KEY,
        query: cleanTitle,
        language: "pt-BR",
        include_adult: "false",
      });

      if (year && year.length === 4) {
        if (type === "movie") {
          params.set("year", year);
        } else {
          params.set("first_air_date_year", year);
        }
      }

      const url = `${TMDB_BASE_URL}/search/${type}?${params.toString()}`;
      const headers: Record<string, string> = {};
      if (TMDB_READ_TOKEN) {
        headers["Authorization"] = `Bearer ${TMDB_READ_TOKEN}`;
      }

      const res = await fetch(url, { headers, next: { revalidate: 86400 } });
      if (!res.ok) return null;

      const data = await res.json();
      const results = data.results || [];
      if (results.length === 0) {
        const urlFallback = `${TMDB_BASE_URL}/search/${type}?api_key=${TMDB_API_KEY}&query=${encodeURIComponent(cleanTitle)}&include_adult=false`;
        const resFallback = await fetch(urlFallback, { headers });
        if (resFallback.ok) {
          const dataFallback = await resFallback.json();
          if (dataFallback.results && dataFallback.results.length > 0) {
            results.push(...dataFallback.results);
          }
        }
      }

      if (results.length === 0) {
        const directYt = await searchYoutubeTrailerDirect(cleanTitle, year);
        return {
          tmdbId: null,
          backdropPath: null,
          posterPath: null,
          trailerKey: directYt || null,
        };
      }

      const best = results.find((item: any) => item.backdrop_path) || results[0];
      if (!best) return null;

      let trailerKey: string | null = null;
      if (best.id) {
        trailerKey = await getTmdbTrailer(best.id, type, cleanTitle, year).catch(() => null);
      } else {
        trailerKey = await searchYoutubeTrailerDirect(cleanTitle, year).catch(() => null);
      }

      return {
        tmdbId: best.id || null,
        backdropPath: best.backdrop_path ? `https://image.tmdb.org/t/p/w1280${best.backdrop_path}` : null,
        posterPath: best.poster_path ? `https://image.tmdb.org/t/p/w780${best.poster_path}` : null,
        overview: best.overview || undefined,
        voteAverage: best.vote_average || undefined,
        trailerKey: trailerKey || null,
      };
    } catch (err) {
      console.warn("[TMDB Service Error]", err);
      return null;
    }
  }, 24);
}

/**
 * Directly fetches TMDB details and preferred Portuguese trailer using TMDB ID
 */
export async function getTmdbDetailsById(
  tmdbId: number | string,
  mediaType: "movie" | "tv",
  title?: string,
  year?: string | null
): Promise<TmdbMediaResult | null> {
  if (!tmdbId) return null;
  const cacheKey = `tmdb_details_${mediaType}_${tmdbId}`;

  return getOrFetchWithLock(cacheKey, async () => {
    try {
      const type = mediaType === "tv" ? "tv" : "movie";
      const url = `${TMDB_BASE_URL}/${type}/${tmdbId}?api_key=${TMDB_API_KEY}&language=pt-BR`;
      const headers: Record<string, string> = {};
      if (TMDB_READ_TOKEN) {
        headers["Authorization"] = `Bearer ${TMDB_READ_TOKEN}`;
      }

      const res = await fetch(url, { headers, next: { revalidate: 86400 } });
      if (!res.ok) return null;

      const data = await res.json();
      const trailerKey = await getTmdbTrailer(tmdbId, type, title || data.title || data.name, year).catch(() => null);

      return {
        tmdbId: data.id || null,
        backdropPath: data.backdrop_path ? `https://image.tmdb.org/t/p/w1280${data.backdrop_path}` : null,
        posterPath: data.poster_path ? `https://image.tmdb.org/t/p/w780${data.poster_path}` : null,
        overview: data.overview || undefined,
        voteAverage: data.vote_average || undefined,
        trailerKey: trailerKey || null,
      };
    } catch (err) {
      console.warn("[TMDB Details Error]", err);
      return null;
    }
  }, 24);
}
