import { readFile, stat } from "node:fs/promises";
import { join } from "node:path";
import type { KingplusVod, KingplusSeries, KingplusCategory } from "./kingplus";

type Snapshot = { vod: KingplusVod[]; series?: KingplusSeries[]; vodCategories?: KingplusCategory[]; seriesCategories?: KingplusCategory[] };
let snapshot: { modified: number; data: Snapshot } | null = null;

export async function getDevelopmentData(action: string, categoryId?: string | number): Promise<unknown[] | null> {
  if (process.env["NODE_ENV"] !== "development" || process.env["WYZ_LOCAL_DEV"] !== "1") return null;
  if (!["get_vod_streams", "get_series", "get_vod_categories", "get_series_categories"].includes(action)) return null;
  try {
    const file = join(process.cwd(), ".data", "development", "catalog.json");
    const metadata = await stat(file);
    if (Date.now() - metadata.mtimeMs > 7 * 24 * 60 * 60 * 1000) return null;
    if (!snapshot || snapshot.modified !== metadata.mtimeMs) {
      const data = JSON.parse(await readFile(file, "utf8"));
      if (!Array.isArray(data.vod) || !data.vod.every((item: any) =>
        item && Number.isSafeInteger(Number(item.stream_id)) && Number(item.stream_id) > 0 && typeof item.name === "string")) return null;
      snapshot = { modified: metadata.mtimeMs, data };
    }
    const keys: Record<string, keyof Snapshot> = {
      get_vod_streams: "vod", get_series: "series", get_vod_categories: "vodCategories", get_series_categories: "seriesCategories",
    };
    const key = keys[action];
    const items = key ? snapshot.data[key] : null;
    if (!Array.isArray(items)) return null;
    return categoryId === undefined ? items : items.filter(item => Number(item.category_id) === Number(categoryId));
  } catch {
    return null;
  }
}

export async function getDevelopmentCatalog(categoryId?: string | number): Promise<KingplusVod[] | null> {
  return await getDevelopmentData("get_vod_streams", categoryId) as KingplusVod[] | null;
}

export async function getCatalogRevision(): Promise<string> {
  if (process.env["NODE_ENV"] !== "development" || process.env["WYZ_LOCAL_DEV"] !== "1") return "live";
  try {
    return String((await stat(join(process.cwd(), ".data", "development", "catalog.json"))).mtimeMs);
  } catch { return "live"; }
}
