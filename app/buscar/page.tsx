"use client";

import { useQuery } from "@tanstack/react-query";
import { searchTitles } from "@/lib/kingplus.functions";
import { VOD_CATEGORIES } from "@/lib/constants";
import { SiteHeader } from "@/components/site-header";
import { TitleCard } from "@/components/title-card";
import { cn } from "@/lib/utils";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useCallback, useState, useEffect } from "react";
import { Search, X, Sparkles, Film, Tv, Layers, ArrowUpDown, Filter, SlidersHorizontal } from "lucide-react";

const TRENDING_SEARCHES = [
  "Vingadores",
  "Homem-Aranha",
  "Avatar",
  "Harry Potter",
  "Batman",
  "Stranger Things",
  "Attack on Titan",
  "Terror",
];

function SearchContent() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const search = {
    q: searchParams.get("q") || "",
    type: (searchParams.get("type") as "all" | "movie" | "tv") || "all",
    genre: searchParams.get("genre") ? Number(searchParams.get("genre")) : undefined,
    sortBy: (searchParams.get("sortBy") as "relevance" | "recent" | "rating") || "relevance",
  };

  const [localQuery, setLocalQuery] = useState(search.q);

  const update = useCallback(
    (patch: Partial<typeof search>) => {
      const params = new URLSearchParams(searchParams.toString());
      Object.entries(patch).forEach(([key, value]) => {
        if (value === undefined || value === "") {
          params.delete(key);
        } else {
          params.set(key, String(value));
        }
      });
      router.push(`/buscar?${params.toString()}`);
    },
    [searchParams, router]
  );

  useEffect(() => {
    setLocalQuery(search.q);
  }, [search.q]);

  useEffect(() => {
    const timer = setTimeout(() => {
      if (localQuery !== search.q) {
        update({ q: localQuery });
      }
    }, 300);
    return () => clearTimeout(timer);
  }, [localQuery, search.q, update]);

  const results = useQuery({
    queryKey: ["search", search],
    queryFn: () =>
      searchTitles({
        data: {
          q: search.q || undefined,
          type: search.type,
          genre: search.genre,
          sortBy: search.sortBy,
          page: 1,
        },
      }),
    staleTime: 5 * 60 * 1000,
  });

  const clearAllFilters = () => {
    setLocalQuery("");
    router.push("/buscar");
  };

  const hasActiveFilters = search.q || search.type !== "all" || search.genre !== undefined || search.sortBy !== "relevance";

  return (
    <div className="wyz-page min-h-screen bg-[var(--t-bg)] text-white pb-28 font-sans selection:bg-white selection:text-black md:pl-[72px]">
      <SiteHeader />

      <section className="pt-20 md:pt-32 pb-6 px-4 sm:px-6 md:px-12 lg:px-20 max-w-[1750px] mx-auto">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 sm:gap-6 pb-6 border-b border-white/10">
          <div>
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/5 border border-white/10 text-[10px] font-extrabold uppercase tracking-[0.2em] text-white/60 mb-3">
              <Sparkles size={12} className="text-[var(--t-accent)]" />
              CATÁLOGO COMPLETO
            </div>
            <h1 className="text-3xl sm:text-4xl md:text-5xl lg:text-6xl font-black text-white tracking-tight leading-none">
              Explorar Catálogo
            </h1>
            <p className="text-xs sm:text-sm md:text-base text-white/50 mt-2 max-w-xl">
              Pesquise por títulos, gêneros, franquias ou descubra novas produções.
            </p>
          </div>

          {hasActiveFilters && (
            <button
              onClick={clearAllFilters}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-bold text-white/70 hover:text-white transition-all cursor-pointer self-start md:self-auto min-h-[40px]"
            >
              <X size={14} />
              Limpar Filtros
            </button>
          )}
        </div>

        <div className="mt-6 sm:mt-8 space-y-5 sm:space-y-6">
          {/* Main Search Input */}
          <div className="relative max-w-4xl">
            <Search className="absolute left-4 sm:left-5 top-1/2 -translate-y-1/2 text-white/40 size-5 pointer-events-none" />
            <input
              value={localQuery}
              onChange={(event) => setLocalQuery(event.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  update({ q: localQuery });
                }
              }}
              placeholder="Buscar filmes, séries, atores ou animes..."
              className="w-full h-14 sm:h-16 pl-12 sm:pl-14 pr-12 bg-white/5 hover:bg-white/[0.08] focus:bg-white/10 border border-white/15 focus:border-white/40 focus:ring-1 focus:ring-white/20 rounded-2xl text-sm sm:text-base md:text-lg text-white placeholder-white/30 focus:outline-none transition-all shadow-xl"
            />
            {localQuery && (
              <button
                onClick={() => {
                  setLocalQuery("");
                  update({ q: "" });
                }}
                className="absolute right-3.5 top-1/2 -translate-y-1/2 p-2 text-white/40 hover:text-white hover:bg-white/10 rounded-full transition-colors cursor-pointer min-w-[36px] min-h-[36px] flex items-center justify-center"
                title="Limpar busca"
              >
                <X size={18} />
              </button>
            )}
          </div>

          {/* Quick Trending Tags */}
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <span className="text-[10px] font-extrabold uppercase tracking-widest text-white/40 mr-1">
              Sugestões:
            </span>
            {TRENDING_SEARCHES.map((tag) => (
              <button
                key={tag}
                onClick={() => update({ q: tag })}
                className={cn(
                  "px-3 py-1.5 rounded-full text-xs font-semibold transition-all border cursor-pointer min-h-[36px] flex items-center",
                  search.q.toLowerCase() === tag.toLowerCase()
                    ? "bg-white text-black border-white font-bold shadow-md"
                    : "bg-white/5 text-white/60 border-white/10 hover:border-white/20 hover:text-white hover:bg-white/10"
                )}
              >
                {tag}
              </button>
            ))}
          </div>

          {/* Filters Deck */}
          <div className="bg-neutral-950/80 border border-white/10 rounded-2xl sm:rounded-3xl p-4 sm:p-6 space-y-4 sm:space-y-5 shadow-2xl backdrop-blur-md">
            {/* Row 1: Tipo & Ordenação */}
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-white/10">
              {/* Type Filter */}
              <div className="flex flex-wrap items-center gap-3">
                <span className="text-[10px] font-extrabold uppercase tracking-widest text-white/40 w-14 sm:w-16 shrink-0">
                  Tipo
                </span>
                <div className="flex flex-wrap items-center gap-1.5 p-1 bg-white/5 border border-white/10 rounded-2xl sm:rounded-full">
                  <button
                    onClick={() => update({ type: "all" })}
                    className={cn(
                      "px-3.5 sm:px-4 py-1.5 rounded-xl sm:rounded-full text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer min-h-[36px]",
                      search.type === "all" ? "bg-white text-black shadow-md" : "text-white/60 hover:text-white"
                    )}
                  >
                    <Layers size={13} />
                    Tudo
                  </button>
                  <button
                    onClick={() => update({ type: "movie" })}
                    className={cn(
                      "px-3.5 sm:px-4 py-1.5 rounded-xl sm:rounded-full text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer min-h-[36px]",
                      search.type === "movie" ? "bg-white text-black shadow-md" : "text-white/60 hover:text-white"
                    )}
                  >
                    <Film size={13} />
                    Filmes
                  </button>
                  <button
                    onClick={() => update({ type: "tv" })}
                    className={cn(
                      "px-3.5 sm:px-4 py-1.5 rounded-xl sm:rounded-full text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer min-h-[36px]",
                      search.type === "tv" ? "bg-white text-black shadow-md" : "text-white/60 hover:text-white"
                    )}
                  >
                    <Tv size={13} />
                    Séries
                  </button>
                </div>
              </div>

              {/* Sort By Filter */}
              <div className="flex flex-wrap items-center gap-3">
                <span className="text-[10px] font-extrabold uppercase tracking-widest text-white/40 w-14 sm:w-16 lg:w-auto shrink-0">
                  Ordenar
                </span>
                <div className="flex flex-wrap items-center gap-1.5 p-1 bg-white/5 border border-white/10 rounded-2xl sm:rounded-full">
                  <button
                    onClick={() => update({ sortBy: "relevance" })}
                    className={cn(
                      "px-3.5 py-1.5 rounded-xl sm:rounded-full text-xs font-bold transition-all cursor-pointer min-h-[36px] flex items-center",
                      search.sortBy === "relevance" ? "bg-white text-black shadow-md" : "text-white/60 hover:text-white"
                    )}
                  >
                    Relevância
                  </button>
                  <button
                    onClick={() => update({ sortBy: "recent" })}
                    className={cn(
                      "px-3.5 py-1.5 rounded-xl sm:rounded-full text-xs font-bold transition-all cursor-pointer min-h-[36px] flex items-center",
                      search.sortBy === "recent" ? "bg-white text-black shadow-md" : "text-white/60 hover:text-white"
                    )}
                  >
                    Recentes
                  </button>
                  <button
                    onClick={() => update({ sortBy: "rating" })}
                    className={cn(
                      "px-3.5 py-1.5 rounded-xl sm:rounded-full text-xs font-bold transition-all cursor-pointer min-h-[36px] flex items-center",
                      search.sortBy === "rating" ? "bg-white text-black shadow-md" : "text-white/60 hover:text-white"
                    )}
                  >
                    Mais Votados
                  </button>
                </div>
              </div>
            </div>

            {/* Row 2: Gêneros */}
            <div className="flex items-start gap-3">
              <span className="text-[10px] font-extrabold uppercase tracking-widest text-white/40 w-14 sm:w-16 pt-2 shrink-0">
                Gênero
              </span>
              <div className="flex flex-wrap gap-1.5 sm:gap-2 flex-1">
                <button
                  onClick={() => update({ genre: undefined })}
                  className={cn(
                    "px-3.5 py-1.5 rounded-full text-xs font-bold transition-all border cursor-pointer min-h-[36px] flex items-center",
                    !search.genre
                      ? "bg-white text-black border-white shadow-md font-black"
                      : "bg-white/5 text-white/60 border-white/10 hover:border-white/25 hover:text-white hover:bg-white/10"
                  )}
                >
                  Todos
                </button>
                {VOD_CATEGORIES.map((cat) => (
                  <button
                    key={cat.id}
                    onClick={() => update({ genre: cat.id })}
                    className={cn(
                      "px-3.5 py-1.5 rounded-full text-xs font-bold transition-all border cursor-pointer min-h-[36px] flex items-center",
                      search.genre === cat.id
                        ? "bg-white text-black border-white shadow-md font-black"
                        : "bg-white/5 text-white/60 border-white/10 hover:border-white/25 hover:text-white hover:bg-white/10"
                    )}
                  >
                    {cat.name}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      <main className="px-4 sm:px-6 md:px-12 lg:px-20 max-w-[1750px] mx-auto pt-6">
        {/* Results Header Counter */}
        <div className="flex items-center justify-between mb-6">
          <div>
            <h2 className="text-lg sm:text-xl md:text-2xl font-black text-white tracking-tight">
              {search.q ? (
                <>Resultados para <span className="text-[var(--t-accent)]">&ldquo;{search.q}&rdquo;</span></>
              ) : (
                "Catálogo em Destaque"
              )}
            </h2>
            {results.data && (
              <p className="text-xs text-white/40 mt-0.5 font-medium">
                {results.data.length} {results.data.length === 1 ? "título encontrado" : "títulos encontrados"}
              </p>
            )}
          </div>
        </div>

        {results.isLoading ? (
          <div className="grid grid-cols-2 xs:grid-cols-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 xl:grid-cols-7 gap-3 sm:gap-4 md:gap-6">
            {Array.from({ length: 14 }).map((_, index) => (
              <div
                key={index}
                className="aspect-[2/3] rounded-2xl bg-white/5 border border-white/10 animate-pulse"
              />
            ))}
          </div>
        ) : results.data && results.data.length > 0 ? (
          <div className="grid grid-cols-2 xs:grid-cols-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 xl:grid-cols-7 gap-3 sm:gap-4 md:gap-6">
            {results.data.map((item) => (
              <TitleCard key={`${item.mediaType}-${item.id}`} item={item} />
            ))}
          </div>
        ) : (
          <div className="flex flex-col items-center justify-center py-20 sm:py-28 text-center bg-neutral-950/40 border border-white/10 rounded-2xl sm:rounded-3xl p-6 sm:p-8">
            <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-full bg-white/5 border border-white/10 flex items-center justify-center mb-4 text-white/30">
              <Search size={26} />
            </div>
            <h3 className="text-lg sm:text-xl font-bold text-white mb-2">Nenhum título encontrado</h3>
            <p className="text-xs text-white/40 max-w-sm mb-6 leading-relaxed">
              Não encontramos resultados correspondentes aos seus filtros. Tente termos diferentes ou limpe os filtros.
            </p>
            <button
              onClick={clearAllFilters}
              className="px-6 py-2.5 rounded-full bg-white text-black font-bold text-xs uppercase tracking-wider hover:bg-neutral-200 transition-colors cursor-pointer shadow-lg min-h-[44px]"
            >
              Limpar todos os filtros
            </button>
          </div>
        )}
      </main>
    </div>
  );
}

export default function SearchPage() {
  return (
    <Suspense
      fallback={
        <div className="wyz-page min-h-screen bg-[var(--t-bg)] flex items-center justify-center text-white">
          <div className="w-8 h-8 rounded-full border-2 border-white/20 border-t-[var(--t-accent)] animate-spin" />
        </div>
      }
    >
      <SearchContent />
    </Suspense>
  );
}

