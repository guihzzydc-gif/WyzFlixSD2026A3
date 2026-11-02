import type { TitleSummary } from "./kingplus";
import { getOrFetchWithLock } from "./cache";
import { safeFetch, readLimitedBody } from "./safe-fetch";

function imageUrl(path: unknown, size: "w500" | "w1280"): string | null {
  return typeof path === "string" && /^\/[a-zA-Z0-9_-]+\.(jpg|png|webp)$/.test(path)
    ? `https://image.tmdb.org/t/p/${size}${path}`
    : null;
}

export async function getTitleArtwork(item: TitleSummary) {
  const apiKey = process.env["TMDB_API_KEY"];
  const token = process.env["TMDB_READ_TOKEN"];
  if ((!apiKey && !token) || item.mediaType === "live") return null;

  return getOrFetchWithLock(`title_artwork_${item.mediaType}_${item.id}`, async () => {
    async function request(path: string, params: Record<string, string> = {}) {
      const url = new URL(`https://api.themoviedb.org/3/${path}`);
      url.searchParams.set("language", "pt-BR");
      if (apiKey) url.searchParams.set("api_key", apiKey);
      for (const [key, value] of Object.entries(params)) url.searchParams.set(key, value);
      const response = await safeFetch(url.toString(), ["api.themoviedb.org"], {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        signal: AbortSignal.timeout(8000),
      });
      if (!response.ok) {
        await response.body?.cancel();
        throw new Error("ARTWORK_UNAVAILABLE");
      }
      return JSON.parse(new TextDecoder().decode(await readLimitedBody(response, 512 * 1024)));
    }

    const type = item.mediaType === "tv" ? "tv" : "movie";
    let result;
    if (item.tmdbId && /^\d{1,10}$/.test(item.tmdbId)) {
      result = await request(`${type}/${item.tmdbId}`).catch(() => null);
    }
    if (!result?.poster_path) {
      const params: Record<string, string> = { query: item.title.slice(0, 200), include_adult: "false" };
      if (item.year && /^\d{4}$/.test(item.year)) params[type === "movie" ? "year" : "first_air_date_year"] = item.year;
      const data = await request(`search/${type}`, params);
      const normalize = (value: string) => value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]/g, "");
      const title = normalize(item.title);
      const match = Array.isArray(data.results) ? data.results.find((candidate: any) =>
        [candidate.title, candidate.original_title, candidate.name, candidate.original_name]
          .some(value => typeof value === "string" && normalize(value) === title)) : null;
      result = match || result;
    }
    if (!result) return null;
    const posterPath = imageUrl(result.poster_path, "w500");
    const backdropPath = imageUrl(result.backdrop_path, "w1280");
    return posterPath || backdropPath ? { posterPath, backdropPath } : null;
  }, 24);
}
