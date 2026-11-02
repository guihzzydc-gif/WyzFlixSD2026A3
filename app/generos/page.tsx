"use client";

import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { Loader2, ArrowLeft, ArrowUpRight } from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { useAuth } from "@/hooks/use-auth";
import { SiteHeader } from "@/components/site-header";
import { CatalogGrid } from "@/components/catalog-grid";
import { getHighResBannerUrl } from "@/lib/image-utils";
import type { loadCatalog } from "@/lib/catalog";

const genres = [
  ["Ação", "acao|action"], ["Terror", "terror|horror"], ["Drama", "drama"],
  ["Comédia", "comedia|comedy"], ["Aventura", "aventura|adventure"],
  ["Suspense", "suspense|thriller"], ["Romance", "romance|romantic"],
  ["Ficção científica", "ficcao|sci-fi|science fiction"],
  ["Animação", "animacao|animation|infantil"], ["Fantasia", "fantasia|fantasy"],
  ["Documentário", "documentario|documentary"], ["Crime", "crime|policial"],
] as const;
const normalize = (value: string) => value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

function GenrePoster({ name, posters, index, onSelect }: { name: string; posters: string[]; index: number; onSelect: () => void }) {
  const reducedMotion = useReducedMotion();
  const [current, setCurrent] = useState(0);
  const [paused, setPaused] = useState(false);
  const [failed, setFailed] = useState<string[]>([]);
  const available = useMemo(() => posters.filter(url => !failed.includes(url)), [posters, failed]);
  const cover = available[current % available.length];

  useEffect(() => {
    if (reducedMotion || paused || available.length < 2) return;
    let pending: HTMLImageElement | null = null;
    const timer = window.setInterval(() => {
      if (document.hidden) return;
      const next = (current + 1) % available.length;
      pending = new Image();
      pending.onload = () => setCurrent(next);
      pending.onerror = () => setFailed(previous => [...previous, available[next]!]);
      pending.src = available[next]!;
    }, 5200 + index * 330);
    return () => {
      window.clearInterval(timer);
      if (pending) { pending.onload = null; pending.onerror = null; }
    };
  }, [available, current, index, paused, reducedMotion]);

  return (
    <motion.button type="button" onClick={onSelect} onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)} onFocus={() => setPaused(true)} onBlur={() => setPaused(false)}
      initial={reducedMotion ? false : { opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5, delay: reducedMotion ? 0 : index * 0.045 }}
      whileHover={reducedMotion ? undefined : { y: -6 }} whileTap={reducedMotion ? undefined : { scale: 0.97 }}
      className="group min-w-0 rounded-2xl text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-rose-400">
      <div className="relative aspect-[2/3] overflow-hidden rounded-xl bg-neutral-900 shadow-xl shadow-black/50 ring-1 ring-white/10 transition-shadow duration-500 group-hover:shadow-[0_12px_35px_-12px_color-mix(in_srgb,_var(--t-accent)_45%,_transparent)] group-hover:ring-rose-400/50">
        <AnimatePresence initial={false}>
          {cover && <motion.img key={cover} src={cover} alt="" loading="lazy" decoding="async" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: reducedMotion ? 0 : 1.2 }}
            onError={() => setFailed(previous => [...previous, cover])} className="absolute inset-0 h-full w-full object-contain" />}
        </AnimatePresence>
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 rounded-xl ring-1 ring-inset ring-white/10" />
        <span aria-hidden="true" className="absolute right-2 top-2 flex size-7 items-center justify-center rounded-full border border-white/20 bg-black/40 text-white/80 opacity-0 backdrop-blur-md transition-opacity duration-300 group-hover:opacity-100 group-focus-visible:opacity-100"><ArrowUpRight size={14} /></span>
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 -translate-x-full bg-gradient-to-r from-transparent via-white/10 to-transparent transition-transform duration-1000 motion-safe:group-hover:translate-x-full" />
      </div>
      <div className="flex items-center justify-between gap-2 px-0.5 pb-1 pt-3">
        <span className="text-[13px] font-semibold tracking-tight text-white/85 transition-colors group-hover:text-white sm:text-sm">{name}</span>
        <span aria-hidden="true" className="flex shrink-0 gap-1">{available.slice(0, 4).map((url, dot) => <span key={url} className={`h-1 rounded-full transition-all duration-700 ${dot === current % Math.min(available.length, 4) ? "w-3 bg-rose-400" : "w-1 bg-white/15"}`} />)}</span>
      </div>
    </motion.button>
  );
}

export default function Page() {
  const { user, loading } = useAuth();
  const router = useRouter();
  const reducedMotion = useReducedMotion();
  const [selected, setSelected] = useState<string | null>(null);
  const { data, error, isLoading, isFetching, refetch } = useQuery({
    queryKey: ["completeCatalog", "movies", user?.id, user?.activeProfileId],
    queryFn: async () => {
      const response = await fetch("/api/catalog?type=movies", { signal: AbortSignal.timeout(30000) });
      if (!response.ok) throw new Error("CATALOG_UNAVAILABLE");
      return response.json() as Promise<Awaited<ReturnType<typeof loadCatalog>>>;
    },
    enabled: Boolean(user?.activeProfileId) && !loading,
    staleTime: 5 * 60 * 1000,
    retry: 1,
  });
  useEffect(() => {
    if (loading) return;
    if (!user) router.replace("/auth");
    else if (!user.activeProfileId) router.replace("/profiles");
  }, [loading, user, router]);
  const groups = useMemo(() => genres.map(([name, pattern]) => {
    const match = new RegExp(`\\b(${pattern})\\b`);
    const items = (data?.items || []).filter(item => match.test(normalize(`${item.categoryName} ${item.genre || ""}`)));
    const posters = [...new Set(items.map(item => getHighResBannerUrl(item.posterPath)).filter((url): url is string => Boolean(url)))].slice(0, 4);
    return { name, items, posters };
  }).filter(group => group.items.length > 0), [data]);
  const active = groups.find(group => group.name === selected);
  if (loading || !user?.activeProfileId) return <div className="flex min-h-screen items-center justify-center bg-black"><Loader2 className="size-8 animate-spin text-rose-500" /></div>;
  return (
    <div className="wyz-page min-h-screen bg-black pb-28 text-white md:pl-[72px]">
      <SiteHeader />
      <main className="relative mx-auto max-w-6xl px-5 pb-12 pt-28 sm:px-8 sm:pt-32">
        {active && <button type="button" onClick={() => setSelected(null)} className="mb-6 flex items-center gap-2 text-sm text-neutral-400 hover:text-white"><ArrowLeft size={18} /> Voltar aos gêneros</button>}
        <div className="relative mb-7 overflow-hidden border-b border-white/[0.07] pb-6">
          <div aria-hidden="true" className="pointer-events-none absolute -left-8 -top-16 h-40 w-64 rounded-full bg-rose-600/10 blur-3xl" />
          <p className="relative mb-2 text-[10px] font-semibold uppercase tracking-[0.3em] text-rose-400">Explore o catálogo</p>
          <h1 className="relative text-2xl font-semibold tracking-tight sm:text-3xl">{active?.name || "Cada gênero, uma nova história."}</h1>
          <p className="relative mt-2 text-xs text-neutral-500 sm:text-sm">{active ? "Encontre seu próximo filme." : "Escolha o clima da sua próxima sessão."}</p>
        </div>
        {isLoading && <div role="status"><span className="sr-only">Carregando gêneros...</span><div aria-hidden="true" className="grid grid-cols-3 gap-3 min-[480px]:grid-cols-4 md:grid-cols-5 lg:grid-cols-6">{Array.from({ length: 8 }, (_, index) => <div key={index} className="aspect-[2/3] rounded-xl bg-white/[0.05] motion-safe:animate-pulse" />)}</div></div>}
        {error && <div role="alert" className="py-16 text-center"><p className="text-neutral-400">Não foi possível carregar os gêneros.</p><button type="button" disabled={isFetching} onClick={() => void refetch()} className="mt-4 rounded-xl border border-white/15 px-5 py-3 disabled:opacity-50">Tentar novamente</button></div>}
        {active ? <motion.div key={active.name} initial={reducedMotion ? false : { opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}><CatalogGrid items={active.items} /></motion.div> : <div className="grid grid-cols-3 gap-x-3 gap-y-6 min-[480px]:grid-cols-4 sm:gap-x-5 sm:gap-y-8 md:grid-cols-5 lg:grid-cols-6">
          {groups.map((group, index) => <GenrePoster key={group.name} name={group.name} posters={group.posters} index={index} onSelect={() => { setSelected(group.name); window.scrollTo({ top: 0, behavior: reducedMotion ? "instant" : "smooth" }); }} />)}
        </div>}
        {data && !groups.length && <p className="py-16 text-center text-neutral-400">Nenhum gênero disponível no momento.</p>}
      </main>
    </div>
  );
}
