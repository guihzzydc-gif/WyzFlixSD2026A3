
export function getHighResBannerUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  let clean = String(url).trim();
  if (!clean || clean === "null" || clean === "undefined") return null;

  // 1. Protocol relative URLs
  if (clean.startsWith("//")) {
    clean = `https:${clean}`;
  }

  // 2. Relative TMDB path (e.g. /hZkGoQYus5vegHoetDo8w49o934.jpg)
  if (clean.startsWith("/") && !clean.startsWith("/api/")) {
    return `https://image.tmdb.org/t/p/w1280${clean}`;
  }

  // 3. TMDB URLs with lower resolution widths (/w200/, /w300/, /w500/, /w780/, /original/)
  if (clean.includes("image.tmdb.org")) {
    const httpsTmdb = clean.replace(/^http:\/\//i, "https://");
    return httpsTmdb.replace(/\/t\/p\/(w[0-9]+(_and_h[0-9]+_bestv2)?|original)\//, "/t/p/w1280/");
  }

  // 4. Amazon / IMDb CDN images with thumbnail resize tags (e.g. ._V1_SX300.jpg, ._V1_UX500.jpg)
  if (clean.includes("media-amazon.com/images/") || clean.includes("ia.media-imdb.com/images/")) {
    const httpsAmazon = clean.replace(/^http:\/\//i, "https://");
    return httpsAmazon.replace(/\._V1_.*?\.(jpg|png|jpeg)/i, "._V1_FMjpg_UX1280_.$1");
  }

  // 5. Se for HTTP inseguro (IPTV / servidor externo), usar o proxy seguro para não ser bloqueado por Mixed Content no Discord
  if (clean.startsWith("http://")) {
    return `/api/image-proxy?url=${encodeURIComponent(clean)}`;
  }

  return clean;
}

export function extractBackdrop(infoObj: any): string | null {
  if (!infoObj) return null;

  // 1. Array of backdrops
  if (Array.isArray(infoObj.backdrop_path) && infoObj.backdrop_path.length > 0) {
    const first = infoObj.backdrop_path.find((b: any) => typeof b === "string" && b.trim().length > 3);
    if (first) return getHighResBannerUrl(first);
  }
  if (typeof infoObj.backdrop_path === "string" && infoObj.backdrop_path.trim().length > 3) {
    return getHighResBannerUrl(infoObj.backdrop_path);
  }

  // 2. backdrop_urls
  if (Array.isArray(infoObj.backdrop_urls) && infoObj.backdrop_urls.length > 0) {
    const first = infoObj.backdrop_urls.find((b: any) => typeof b === "string" && b.trim().length > 3);
    if (first) return getHighResBannerUrl(first);
  }

  // 3. backdrop
  if (typeof infoObj.backdrop === "string" && infoObj.backdrop.trim().length > 3) {
    return getHighResBannerUrl(infoObj.backdrop);
  }

  // 4. cover_big
  if (typeof infoObj.cover_big === "string" && infoObj.cover_big.trim().length > 3) {
    return getHighResBannerUrl(infoObj.cover_big);
  }

  // 5. movie_image
  if (typeof infoObj.movie_image === "string" && infoObj.movie_image.trim().length > 3) {
    return getHighResBannerUrl(infoObj.movie_image);
  }

  // 6. images array
  if (Array.isArray(infoObj.images) && infoObj.images.length > 0) {
    const first = infoObj.images.find((b: any) => typeof b === "string" && b.trim().length > 3);
    if (first) return getHighResBannerUrl(first);
  }

  // 7. Fallback to cover / stream_icon upscaled
  const fallback = infoObj.cover || infoObj.stream_icon || null;
  return getHighResBannerUrl(fallback);
}

export function posterUrl(path: string | null): string | null {
  if (!path) return null;
  const url = getHighResBannerUrl(path);
  if (url && url.includes("image.tmdb.org/t/p/")) {
    return url.replace(/\/t\/p\/[^\/]+\//, "/t/p/w500/");
  }
  return url;
}

export function backdropUrl(path: string | null): string | null {
  if (!path) return null;
  const url = getHighResBannerUrl(path);
  if (url && url.includes("image.tmdb.org/t/p/")) {
    return url.replace(/\/t\/p\/[^\/]+\//, "/t/p/w1280/");
  }
  return url;
}
