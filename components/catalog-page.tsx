"use client";

import { useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { Loader2, Play, Search } from "lucide-react";
import Link from "next/link";
import { useAuth } from "@/hooks/use-auth";
import { SiteHeader } from "./site-header";
import { CatalogGrid } from "./catalog-grid";
import { CatalogFilter } from "./catalog-filter";
import { getHighResBannerUrl } from "@/lib/image-utils";
import type { CatalogType, loadCatalog } from "@/lib/catalog";
import { normalizeSearchText } from "@/lib/search-text";

export function CatalogPage({ type, title, description }: { type: CatalogType; title: string; description: string }) {
  const { user, loading } = useAuth();
  const router = useRouter();
  const resultsRef = useRef<HTMLDivElement>(null);
  const [search, setSearch] = useState("");
  const deferredSearch = useDeferredValue(search);
  const [category, setCategory] = useState("");
  const [media, setMedia] = useState("all");
  const { data, error, isLoading, isFetching, refetch } = useQuery({
    queryKey: ["completeCatalog", type, user?.id, user?.activeProfileId],
    queryFn: async () => {
      const response = await fetch(`/api/catalog?type=${type}`, { signal: AbortSignal.timeout(30000) });
      if (!response.ok) throw new Error("CATALOG_UNAVAILABLE");
      return response.json() as Promise<Awaited<ReturnType<typeof loadCatalog>>>;
    },
    enabled: Boolean(user?.activeProfileId) && !loading,
    staleTime: 5 * 60 * 1000,
    gcTime: 5 * 60 * 1000,
    retry: 1,
  });

  useEffect(() => {
    if (loading) return;
    if (!user) router.replace("/auth");
    else if (!user.activeProfileId) router.replace("/profiles");
  }, [loading, user, router]);

  const indexed = useMemo(() => data?.items.map(item => ({ item, title: normalizeSearchText(item.title) })) || [], [data]);
  const items = useMemo(() => {
    const term = normalizeSearchText(deferredSearch.trim());
    return indexed.filter(({ item, title }) => (!category || item.categoryKey === category) &&
      (media === "all" || item.mediaType === media) && (!term || title.includes(term))).map(entry => entry.item);
  }, [indexed, category, media, deferredSearch]);
  const categories = useMemo(() => data?.categories.filter(item => media === "all" || item.mediaType === media) || [], [data, media]);
  const hero = data?.items[0];
  const selectedCategory = categories.find(item => item.key === category);

  function chooseCategory(value: string) {
    setCategory(value);
    resultsRef.current?.scrollIntoView({ block: "start" });
  }

  if (loading || !user?.activeProfileId) return <div className="flex min-h-screen items-center justify-center bg-black"><Loader2 className="size-8 animate-spin text-rose-500" /></div>;

  return (
    <div className="wyz-page min-h-screen bg-black pb-28 text-white md:pl-[72px]">
      <SiteHeader />
      {hero && type !== "all" ? (
        <section className="relative flex min-h-[400px] items-end overflow-hidden pt-40 sm:min-h-[500px]">
          <img src={getHighResBannerUrl(hero.backdropPath || hero.posterPath) || undefined} alt="" decoding="async" fetchPriority="high" className="absolute inset-0 h-full w-full object-cover opacity-45" />
          <div className="absolute inset-0 bg-gradient-to-t from-black via-black/40 to-black/30" />
          <div className="relative mx-auto w-full max-w-7xl space-y-4 px-5 pb-10 sm:px-6">
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-rose-300">{title}</p>
            <h1 className="max-w-3xl text-3xl font-black sm:text-5xl">{hero.title}</h1>
            <p className="max-w-xl text-sm leading-6 text-white/65">{hero.overview || description}</p>
            <Link href={`/titulo/${hero.mediaType}/${hero.id}`} className="inline-flex items-center gap-2 rounded-full bg-white px-6 py-3 text-sm font-bold text-black"><Play size={17} fill="currentColor" /> {hero.mediaType === "tv" ? "Ver temporadas" : "Assistir"}</Link>
          </div>
        </section>
      ) : <div className="h-28" />}

      <main className="mx-auto max-w-7xl px-5 py-8 sm:px-6">
        <div className="wyz-section-heading mb-6 flex items-start justify-between gap-4">
          <div><p className="mb-2 text-[10px] font-semibold uppercase tracking-[0.28em] text-rose-400">Seu próximo play</p><h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">{title}</h1><p className="mt-2 max-w-xl text-sm text-neutral-400">{description}</p></div>
          {data && <span className="mt-1 shrink-0 rounded-full border border-rose-400/15 bg-rose-400/[0.06] px-3 py-1.5 text-xs text-rose-200/70">{data.total.toLocaleString("pt-BR")} títulos</span>}
        </div>

        {type === "all" && categories.length > 0 && (
          <div className="mb-8 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
            {categories.map(item => <button key={item.key} type="button" onClick={() => chooseCategory(item.key)} aria-pressed={category === item.key} className={`rounded-xl border p-4 text-left transition ${category === item.key ? "border-rose-500 bg-rose-500/10" : "border-white/10 bg-white/[0.03] hover:bg-white/[0.07]"}`}>
              <span className="block text-sm font-semibold">{item.name}</span>
              <span className="mt-2 block text-xs text-neutral-500">{item.count.toLocaleString("pt-BR")} {item.mediaType === "tv" ? "séries" : "filmes"}</span>
            </button>)}
          </div>
        )}

        <div ref={resultsRef} className="catalog-filters">
          <div className="catalog-title-search">
            <Search size={17} aria-hidden="true" />
            <input type="search" maxLength={120} value={search} onChange={event => setSearch(event.target.value)}
              aria-label="Buscar no catálogo completo" placeholder="Buscar título..." />
          </div>
          {type === "all" && <CatalogFilter label="Tipo de conteúdo" value={media}
            onChange={value => { setMedia(value); setCategory(""); }}
            options={[{ value: "all", label: "Filmes e séries" }, { value: "movie", label: "Filmes" }, { value: "tv", label: "Séries" }]} />}
          <CatalogFilter label="Categoria" value={category} onChange={chooseCategory} disabled={!data}
            options={[
              { value: "", label: "Todas as categorias", count: categories.reduce((total, item) => total + item.count, 0) },
              ...categories.map(item => ({ value: item.key, label: item.name, count: item.count,
                detail: type === "all" || type === "anime" ? (item.mediaType === "tv" ? "Séries" : "Filmes") : undefined })),
            ]} />
          {data && <div className="catalog-filter-summary">
            <p aria-live="polite">{items.length.toLocaleString("pt-BR")} títulos{selectedCategory ? ` em ${selectedCategory.name}` : " na lista"}</p>
            {(search || category || media !== "all") && <button type="button" className="catalog-filter-reset"
              onClick={() => { setSearch(""); setCategory(""); setMedia("all"); }}>Limpar filtros</button>}
          </div>}
        </div>

        {isLoading && <div role="status" className="flex justify-center gap-3 py-20 text-sm text-neutral-400"><Loader2 className="size-5 animate-spin" /> Carregando catálogo...</div>}
        {error && <div role="alert" className="py-16 text-center"><p className="text-sm text-neutral-400">Não foi possível carregar esta lista do provedor.</p><button type="button" disabled={isFetching} onClick={() => void refetch()} className="mt-4 rounded-xl border border-white/15 px-5 py-3 text-sm disabled:opacity-50">Tentar novamente</button></div>}
        {data && <CatalogGrid items={items} />}
        {data && !items.length && <p className="py-16 text-center text-sm text-neutral-500">Nenhum título encontrado para esse filtro.</p>}
      </main>
    </div>
  );
}
