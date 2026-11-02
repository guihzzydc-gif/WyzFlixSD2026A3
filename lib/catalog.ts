import { getVodStreams, getSeriesList, getVodCategories, getSeriesCategories, normalizeVod, normalizeSeries } from "./kingplus";
import type { TitleSummary, KingplusVod, KingplusSeries, KingplusCategory } from "./kingplus";
import { getOrFetchWithLock } from "./cache";
import { getCatalogRevision } from "./development-catalog";
import { isAnimeTitle } from "./anime-classification";

export type CatalogType = "movies" | "series" | "anime" | "all";
export type CatalogItem = TitleSummary & { categoryKey: string; categoryName: string; isAnime: boolean };
export type CatalogCategory = { key: string; name: string; count: number; mediaType: "movie" | "tv" };

export function buildCatalog(vod: KingplusVod[], series: KingplusSeries[], vodCategories: KingplusCategory[], seriesCategories: KingplusCategory[], type: CatalogType) {
  const movieNames = new Map(vodCategories.map(category => [String(category.category_id), category.category_name]));
  const seriesNames = new Map(seriesCategories.map(category => [String(category.category_id), category.category_name]));
  const items: CatalogItem[] = [];
  const seen = new Set<string>();
  const records = [
    ...(type !== "series" ? vod.map(record => ({ record, mediaType: "movie" as const })) : []),
    ...(type !== "movies" ? series.map(record => ({ record, mediaType: "tv" as const })) : []),
  ].sort((a, b) => Number((b.record as KingplusVod).added || (b.record as KingplusSeries).last_modified || 0) -
    Number((a.record as KingplusVod).added || (a.record as KingplusSeries).last_modified || 0));

  for (const { record, mediaType } of records) {
    const categoryId = String(record.category_id ?? "");
    const categoryName = (mediaType === "movie" ? movieNames : seriesNames).get(categoryId)?.trim().slice(0, 120) ||
      (categoryId ? `Categoria ${categoryId}` : "Sem categoria");
    const isAnime = isAnimeTitle(record, categoryName);
    if (type === "anime" && !isAnime) continue;
    const item = mediaType === "movie" ? normalizeVod(record as KingplusVod) : normalizeSeries(record as KingplusSeries);
    const id = `${mediaType}:${item.id}`;
    if (seen.has(id)) continue;
    seen.add(id);
    items.push({ ...item, overview: item.overview.slice(0, 280), categoryKey: `${mediaType}:${categoryId}`, categoryName, isAnime });
  }
  const counts = new Map<string, CatalogCategory>();
  for (const item of items) {
    const category = counts.get(item.categoryKey);
    if (category) category.count++;
    else counts.set(item.categoryKey, { key: item.categoryKey, name: item.categoryName, count: 1, mediaType: item.mediaType as "movie" | "tv" });
  }
  return { items, total: items.length, categories: [...counts.values()].sort((a, b) => a.name.localeCompare(b.name, "pt-BR")) };
}

export async function loadCatalog(type: CatalogType) {
  const revision = await getCatalogRevision();
  return getOrFetchWithLock(`catalog_list_v2_${type}_${revision}`, async () => {
    const [vod, series, vodCategories, seriesCategories] = await Promise.all([
      type === "series" ? Promise.resolve([]) : getVodStreams(),
      type === "movies" ? Promise.resolve([]) : getSeriesList(),
      type === "series" ? Promise.resolve([]) : getVodCategories().catch(() => []),
      type === "movies" ? Promise.resolve([]) : getSeriesCategories().catch(() => []),
    ]);
    return buildCatalog(vod, series, vodCategories, seriesCategories, type);
  }, 0.25);
}
