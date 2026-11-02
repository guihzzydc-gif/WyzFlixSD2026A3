import { z } from "zod";
import { normalizeSearchText } from "./search-text";

const paginationSchema = z.object({
  page: z.number().int().min(1).max(1000000).default(1),
  pageSize: z.number().int().min(1).max(96).default(48),
}).strict();

export function parseCatalogQuery(input: unknown = {}) {
  return paginationSchema.extend({ query: z.string().trim().max(120).default("") }).parse(input);
}

export function filterCatalogByTitle<T extends { title: string }>(items: T[], query: string) {
  const term = normalizeSearchText(query.trim());
  return term ? items.filter(item => normalizeSearchText(item.title).includes(term)) : items;
}

export function paginateCatalog<T>(items: T[], input: { page?: number; pageSize?: number } = {}) {
  const { page, pageSize } = paginationSchema.parse(input);
  const offset = (page - 1) * pageSize;
  return {
    items: items.slice(offset, offset + pageSize),
    total: items.length,
    page,
    pageSize,
    nextPage: offset + pageSize < items.length ? page + 1 : null,
  };
}
