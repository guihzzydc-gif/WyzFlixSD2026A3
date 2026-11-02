"use client";

import { useQuery, queryOptions } from "@tanstack/react-query";
import { useState, useEffect } from "react";
import { Play, Plus, Info, Loader2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { getHomeRows } from "@/lib/kingplus.functions";
import { listContinueWatching } from "@/lib/watchlist.functions";
import { SiteHeader } from "@/components/site-header";
import { TitleRow } from "@/components/title-row";
import { TrailerModal } from "@/components/trailer-modal";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/hooks/use-auth";
import { PlayerModal } from "@/components/player-modal";

import { HeroCarousel } from "@/components/hero-carousel";
import type { TitleSummary } from "@/lib/kingplus";

const homeQuery = queryOptions({
  queryKey: ["home"],
  queryFn: () => getHomeRows(),
  staleTime: 10 * 60 * 1000,
});

export default function Home() {
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();

  useEffect(() => {
    if (!authLoading) {
      if (!user) {
        router.push("/auth");
      } else if (!user.activeProfileId) {
        router.push("/profiles");
      }
    }
  }, [user, authLoading, router]);

  const { data, isLoading, error, refetch, isFetching } = useQuery({
    ...homeQuery,
    enabled: Boolean(user && user.activeProfileId),
    retry: 1,
  });

  const [trailerOpen, setTrailerOpen] = useState(false);
  const [trailerKey, setTrailerKey] = useState<string | null>(null);
  const [trailerLoading, setTrailerLoading] = useState(false);
  const [playerOpen, setPlayerOpen] = useState(false);
  const [playerLoading, setPlayerLoading] = useState(false);
  const [streamUrl, setStreamUrl] = useState<string | null>(null);
  const [activePlayTitle, setActivePlayTitle] = useState("");
  const [activeProgressKey, setActiveProgressKey] = useState<
    string | undefined
  >(undefined);
  const [activeItem, setActiveItem] = useState<TitleSummary | null>(null);

  const handleOpenTrailer = async (hero: TitleSummary) => {
    setActivePlayTitle(hero.title);
    setTrailerKey(null);
    setTrailerLoading(true);
    setTrailerOpen(true);
    try {
      const res = await fetch(
        `/api/trailer?title=${encodeURIComponent(hero.title)}&mediaType=${hero.mediaType}&year=${hero.year || ""}`
      );
      if (res.ok) {
        const json = await res.json();
        if (json.trailerKey) {
          setTrailerKey(json.trailerKey);
        }
      }
    } catch (err) {
      console.warn("Failed to fetch trailer:", err);
    } finally {
      setTrailerLoading(false);
    }
  };

  const continueQuery = useQuery({
    queryKey: ["continue-watching", user?.id, user?.activeProfileId],
    queryFn: () => listContinueWatching(),
    enabled: Boolean(user && user.activeProfileId),
  });

  const onWatch = async (targetHero: TitleSummary) => {
    if (!targetHero) return;
    if (!user?.hasActiveSubscription) {
      router.push("/planos");
      return;
    }
    setActiveItem(targetHero);
    setPlayerLoading(true);
    setPlayerOpen(true);

    let streamId = targetHero.id;
    let streamType =
      targetHero.mediaType === "movie" || targetHero.streamType === "vod"
        ? "vod"
        : "series";

    setStreamUrl(`/api/video/${streamId}?type=${streamType}`);
    setActivePlayTitle(targetHero.title);
    setActiveProgressKey(
      `wyz_progress_${user?.activeProfileId || "default"}_${targetHero.mediaType || "movie"}_${targetHero.id}`,
    );
    setPlayerLoading(false);
  };

  const handleTitleCardClick = (item: TitleSummary) => {
    setActiveItem(item);
    setPlayerLoading(true);
    setPlayerOpen(true);

    let streamId = item.id;
    let streamType =
      item.mediaType === "movie" || item.streamType === "vod"
        ? "vod"
        : "series";

    setStreamUrl(`/api/video/${streamId}?type=${streamType}`);
    setActivePlayTitle(item.title);
    setActiveProgressKey(
      `wyz_progress_${user?.activeProfileId || "default"}_${item.mediaType || "movie"}_${item.id}`,
    );
    setPlayerLoading(false);
  };


  const [takingLonger, setTakingLonger] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => {
      setTakingLonger(true);
    }, 5000);
    return () => clearTimeout(timer);
  }, []);

  if (authLoading || !user || !user.activeProfileId || isLoading) {
    return (
      <div
        className="wyz-page min-h-screen flex flex-col items-center justify-center gap-4 text-center p-6"
        style={{ backgroundColor: "var(--t-bg)" }}
      >
        <Loader2 className="animate-spin size-9 text-[var(--t-accent)]" />
        {takingLonger && (
          <p className="text-xs font-medium text-neutral-400 max-w-xs animate-pulse">
            Esta demorando mais que o esperado, aguarde...
          </p>
        )}
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="wyz-page min-h-screen bg-[var(--t-bg)] text-white md:pl-[72px]">
        <SiteHeader />
        <main className="flex min-h-screen flex-col items-center justify-center gap-5 px-6 text-center">
          <h1 className="text-2xl font-semibold">O catálogo está indisponível</h1>
          <p role="alert" className="max-w-md text-sm leading-6 text-neutral-400">Não foi possível obter os filmes do provedor. Sua sessão continua ativa.</p>
          <button type="button" disabled={isFetching} onClick={() => void refetch()} className="flex items-center gap-2 rounded-xl bg-[var(--t-accent)] px-6 py-3 text-sm font-semibold disabled:opacity-50">
            {isFetching && <Loader2 className="size-4 animate-spin" />}
            {isFetching ? "Conectando..." : "Tentar novamente"}
          </button>
          <Link href="/filmes" className="text-sm text-neutral-400 underline hover:text-white">Abrir a página de filmes</Link>
        </main>
      </div>
    );
  }

  return (
    <div className="wyz-page min-h-screen bg-black text-white font-sans selection:bg-white selection:text-black pb-28 md:pb-20 md:pl-[72px]">
      <SiteHeader />

      {data.heroes && data.heroes.length > 0 && (
        <HeroCarousel
          heroes={data.heroes}
          onWatch={onWatch}
          onTrailer={handleOpenTrailer}
          playerLoading={playerLoading}
        />
      )}

      <div className="relative z-10 -mt-10 sm:-mt-14 md:-mt-16 space-y-2">
        {continueQuery.data && continueQuery.data.length > 0 && (
          <TitleRow
            title="Continue de onde parou"
            items={continueQuery.data}
            index={1}
            subtitle="RETOMAR"
          />
        )}
        {data.rows.map((row, i) => (
          <TitleRow
            key={row.title}
            title={row.title}
            items={row.items}
            index={i + 2}
          />
        ))}
      </div>

      <TrailerModal
        open={trailerOpen}
        onOpenChange={setTrailerOpen}
        trailerKey={trailerKey}
        title={activePlayTitle}
        loading={trailerLoading}
      />
      <PlayerModal
        open={playerOpen}
        onOpenChange={setPlayerOpen}
        title={activePlayTitle}
        seriesTitle={activeItem?.mediaType === "tv" ? activeItem.title : undefined}
        seriesId={
          activeItem?.mediaType === "tv"
            ? ((activeItem as any).seriesId || activeItem.id)
            : undefined
        }
        streamUrl={streamUrl}
        loading={playerLoading}
        progressKey={activeProgressKey}
        mediaType={activeItem?.mediaType === "tv" ? "tv" : "movie"}
        posterPath={activeItem?.posterPath}
        backdropPath={activeItem?.backdropPath}
        mediaUrl={
          activeItem
            ? `/titulo/${activeItem.mediaType === "tv" ? "tv" : "movie"}/${(activeItem as any).seriesId || activeItem.id}`
            : undefined
        }
      />
    </div>
  );
}
