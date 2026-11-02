"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState, useCallback, useEffect } from "react";
import {
  Play,
  Plus,
  Check,
  Loader2,
  ArrowLeft,
  Radio,
  Film,
  Bookmark,
  MessageSquare,
  Lock,
} from "lucide-react";
import { toast } from "@/components/ui/sonner";
import { getSeasonEpisodes, getTitleDetail } from "@/lib/kingplus.functions";
import { getHighResBannerUrl } from "@/lib/image-utils";
import {
  listWatchlist,
  recordWatch,
  toggleWatchlist,
  listContinueWatching,
  removeFromWatchHistory,
} from "@/lib/watchlist.functions";
import { SiteHeader } from "@/components/site-header";
import { TitleRow } from "@/components/title-row";
import { TrailerModal } from "@/components/trailer-modal";
import { useAuth } from "@/hooks/use-auth";
import { cn } from "@/lib/utils";
import { PlayerModal } from "@/components/player-modal";
import { DiscordStreamModal } from "@/components/discord-stream-modal";
import { setDetailsPresence } from "@/lib/discord-rpc-client";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";

function formatDisplayTitle(rawTitle: string) {
  if (!rawTitle) return "";
  return rawTitle
    .replace(/\s*\((DUB|DUBLADO|LEG|LEGENDADO|4K|FHD|HD)\)/gi, "")
    .replace(/\s*\[(DUB|DUBLADO|LEG|LEGENDADO|4K|FHD|HD)\]/gi, "")
    .trim();
}

function DiscordIcon({ className }: { className?: string }) {
  return (
    <svg
      className={cn("size-4 shrink-0 fill-current", className)}
      viewBox="0 0 24 24"
    >
      <path d="M20.317 4.37a19.791 19.791 0 0 0-4.885-1.515.074.074 0 0 0-.079.037c-.21.375-.444.864-.608 1.25a18.27 18.27 0 0 0-5.487 0 12.64 12.64 0 0 0-.617-1.25.077.077 0 0 0-.079-.037A19.736 19.736 0 0 0 3.677 4.37a.07.07 0 0 0-.032.027C.533 9.046-.32 13.58.099 18.057a.082.082 0 0 0 .031.057 19.9 19.9 0 0 0 5.993 3.03.078.078 0 0 0 .084-.028c.462-.63.874-1.295 1.226-1.994.021-.041.001-.09-.041-.106a13.107 13.107 0 0 1-1.872-.892.077.077 0 0 1-.008-.128 10.2 10.2 0 0 0 .372-.292.074.074 0 0 1 .077-.01c3.929 1.793 8.18 1.793 12.061 0a.074.074 0 0 1 .078.01c.12.098.246.198.373.292a.077.077 0 0 1-.006.127 12.299 12.299 0 0 1-1.873.893.077.077 0 0 0-.041.107c.36.698.772 1.362 1.225 1.993a.076.076 0 0 0 .084.028 19.839 19.839 0 0 0 6.002-3.03.077.077 0 0 0 .032-.054c.5-5.177-.838-9.674-3.549-13.66a.061.061 0 0 0-.031-.028zM8.02 15.33c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.956-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.956 2.418-2.157 2.418zm7.975 0c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.955-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.946 2.418-2.157 2.418z" />
    </svg>
  );
}

export default function TitlePage() {
  const params = useParams();
  const router = useRouter();
  const mediaType = params?.["mediaType"] as "movie" | "tv";
  const id = Number(params?.["id"]);

  const queryClient = useQueryClient();
  const { user } = useAuth();
  const [trailerOpen, setTrailerOpen] = useState(false);
  const [trailerKey, setTrailerKey] = useState<string | null>(null);
  const [trailerLoading, setTrailerLoading] = useState(false);
  const [discordStreamOpen, setDiscordStreamOpen] = useState(false);
  const [season, setSeason] = useState(1);

  const [playerOpen, setPlayerOpen] = useState(false);
  const [playerLoading, setPlayerLoading] = useState(false);
  const [currentEpisodeId, setCurrentEpisodeId] = useState<number | null>(null);
  const [streamUrl, setStreamUrl] = useState<string | null>(null);
  const [fromBeginning, setFromBeginning] = useState(false);

  const [commentText, setCommentText] = useState("");
  const [comments, setComments] = useState<
    Array<{ id: string; user: string; text: string; date: string }>
  >([]);

  const detailQuery = useQuery({
    queryKey: ["detail", mediaType, id],
    queryFn: () => getTitleDetail({ data: { mediaType, id } }),
    staleTime: 10 * 60 * 1000,
  });

  const watchlist = useQuery({
    queryKey: ["watchlist", user?.id, user?.activeProfileId],
    queryFn: () => listWatchlist(),
    enabled: Boolean(user),
  });

  const continueWatching = useQuery({
    queryKey: ["continue-watching", user?.id, user?.activeProfileId],
    queryFn: () => listContinueWatching(),
    enabled: Boolean(user),
  });

  const data = detailQuery.data;

  useEffect(() => {
    if (data?.trailerKey) {
      setTrailerKey(data.trailerKey);
    }
  }, [data?.trailerKey]);

  const episodes = useQuery({
    queryKey: ["season", id, season],
    queryFn: () =>
      getSeasonEpisodes({ data: { id: id, seasonNumber: season } }),
    enabled: mediaType === "tv" && !!data?.seasons?.length,
  });

  // Must be before early returns to satisfy Rules of Hooks
  const progressKey = `wyz_progress_${user?.activeProfileId || "default"}_${mediaType}_${id}`;


  const onResetWatch = useCallback(async () => {
    if (!user || !data) return;
    localStorage.removeItem(progressKey);
    await removeFromWatchHistory({
      data: { tmdbId: data.id, mediaType: data.mediaType as "movie" | "tv" },
    });
    queryClient.invalidateQueries({ queryKey: ["continue-watching"] });
    toast.success("Progresso resetado. Você irá assistir desde o início.");
  }, [user, data, queryClient, progressKey]);

  // Sincronizar status no Discord RPC
  useEffect(() => {
    if (data && !playerOpen && !trailerOpen) {
      setDetailsPresence(
        data.title,
        data.mediaType as any,
        data.posterPath || data.backdropPath,
        `/titulo/${mediaType}/${id}`,
      );
    }
  }, [data, playerOpen, trailerOpen, mediaType, id]);

  if (detailQuery.isLoading) {
    return (
      <div className="wyz-page min-h-screen bg-[var(--t-bg)] flex items-center justify-center text-white">
        <Loader2 className="animate-spin size-8 text-[var(--t-accent)]" />
      </div>
    );
  }

  const isUnavailable =
    detailQuery.isError ||
    !data ||
    data.title === "Série Indisponível" ||
    data.title === "Título Indisponível" ||
    data.title === "Serviço Indisponível" ||
    Boolean(data.error);

  if (isUnavailable) {
    return (
      <div className="wyz-page min-h-screen bg-[var(--t-bg)] text-white flex flex-col items-center justify-center p-6 md:pl-[72px]">
        <SiteHeader />
        <div className="max-w-md w-full p-8 rounded-3xl bg-neutral-950/80 border border-white/10 shadow-2xl backdrop-blur-md text-center">
          <div className="size-16 rounded-full bg-white/5 border border-white/10 flex items-center justify-center mx-auto mb-4 text-white/40">
            <Film className="size-8 text-neutral-400" />
          </div>
          <h2 className="text-2xl font-black mb-2 tracking-tight">Conteúdo Indisponível</h2>
          <p className="text-sm text-neutral-400 mb-6 leading-relaxed">
            {data?.overview || "Este título não está disponível no catálogo no momento."}
          </p>
          <div className="flex items-center justify-center gap-3">
            <button
              onClick={() => router.back()}
              className="px-6 py-2.5 rounded-full bg-white text-black font-extrabold text-xs uppercase tracking-wider hover:bg-neutral-200 transition-all cursor-pointer shadow-lg min-h-[40px]"
            >
              Voltar
            </button>
            <Link
              href="/"
              className="px-6 py-2.5 rounded-full bg-white/10 border border-white/15 text-white font-bold text-xs uppercase tracking-wider hover:bg-white/20 transition-all flex items-center min-h-[40px]"
            >
              Ir para o Início
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const saved =
    watchlist.data?.some(
      (item) => item.id === data.id && item.mediaType === data.mediaType,
    ) ?? false;

  const payload = {
    tmdbId: data.id,
    mediaType: data.mediaType as "movie" | "tv",
    title: data.title,
    posterPath: data.posterPath,
    backdropPath: data.backdropPath,
    voteAverage: data.voteAverage,
  };

  const onToggle = async () => {
    if (!user) {
      toast("Entre na sua conta para salvar na Minha Lista");
      return;
    }
    const result = await toggleWatchlist({ data: payload });
    await queryClient.invalidateQueries({ queryKey: ["watchlist"] });
    toast(result.saved ? "Salvo na Minha Lista" : "Removido da Minha Lista");
  };

  const onPlayTrailer = async () => {
    setTrailerOpen(true);
    if (user) {
      await recordWatch({ data: payload });
      queryClient.invalidateQueries({ queryKey: ["continue-watching"] });
    }
  };

  const onWatch = async (episodeId?: number) => {
    if (!user?.hasActiveSubscription) {
      toast.warning(
        "Você precisa de uma assinatura ativa para assistir a este conteúdo.",
      );
      router.push("/planos");
      return;
    }

    setPlayerLoading(true);
    setPlayerOpen(true);

    const isMovie = mediaType === "movie";
    let streamType: "vod" | "series" = isMovie ? "vod" : "series";
    let streamId: number | string = data.id;

    if (!isMovie) {
      const epList = episodes.data ?? [];
      const targetEpId = episodeId || currentEpisodeId || epList[0]?.id;
      if (targetEpId) {
        streamId = targetEpId;
        setCurrentEpisodeId(targetEpId);
      }
      streamType = "series";
    }

    setStreamUrl(`/api/video/${streamId}?type=${streamType}`);
    setPlayerLoading(false);

    if (user) {
      try {
        await recordWatch({ data: payload });
        queryClient.invalidateQueries({ queryKey: ["continue-watching"] });
      } catch (err) {
        console.error("Watch recording non-fatal error:", err);
      }
    }
  };

  const handlePlayTrailer = async () => {
    const currentKey = trailerKey || data?.trailerKey;
    if (currentKey) {
      setTrailerKey(currentKey);
      setTrailerOpen(true);
      return;
    }
    setTrailerLoading(true);
    setTrailerOpen(true);
    try {
      const res = await fetch(
        `/api/trailer?title=${encodeURIComponent(data?.title || "")}&mediaType=${mediaType}&year=${data?.year || ""}&tmdbId=${data?.tmdbId || ""}`
      );
      if (res.ok) {
        const json = await res.json();
        if (json.trailerKey) {
          setTrailerKey(json.trailerKey);
        }
      }
    } catch (err) {
      console.warn("Failed to fetch trailer dynamically:", err);
    } finally {
      setTrailerLoading(false);
    }
  };

  const handleAddComment = () => {
    if (!commentText.trim()) return;
    setComments([
      {
        id: Date.now().toString(),
        user: user?.name || "Visitante",
        text: commentText.trim(),
        date: "Agora mesmo",
      },
      ...comments,
    ]);
    setCommentText("");
    toast.success("Comentário publicado!");
  };

  const bannerBackdropUrl =
    getHighResBannerUrl(data?.backdropPath ?? data?.posterPath ?? "") ?? "";
  const posterImgUrl =
    getHighResBannerUrl(data?.posterPath ?? data?.backdropPath ?? "") ?? "";
  const displayTitle = formatDisplayTitle(data.title);
  const formattedGenres = data.genres
    .map((g) => g.charAt(0).toUpperCase() + g.slice(1))
    .join(" · ");

  return (
    <div className="wyz-page min-h-screen bg-[var(--t-bg)] text-white font-sans selection:bg-white selection:text-black pb-24 md:pl-[72px]">
      <SiteHeader />

      <section className="relative w-full min-h-[560px] sm:min-h-[640px] lg:min-h-[720px] pt-20 md:pt-32 pb-10 md:pb-14 px-4 sm:px-6 md:px-12 lg:px-20 max-w-[1750px] mx-auto flex flex-col justify-between">
        <div className="absolute right-0 top-0 w-full lg:w-[68%] h-[560px] sm:h-[680px] lg:h-[760px] pointer-events-none overflow-hidden z-0 select-none">
          {bannerBackdropUrl ? (
            <img
              src={bannerBackdropUrl}
              alt={data.title}
              className="w-full h-full object-cover object-[center_25%] opacity-80 filter contrast-[1.04]"
              onError={(e) => {
                const currentSrc = e.currentTarget.src;
                if (
                  !currentSrc.includes("/api/image-proxy") &&
                  (currentSrc.startsWith("http://") || currentSrc.startsWith("https://"))
                ) {
                  e.currentTarget.src = `/api/image-proxy?url=${encodeURIComponent(currentSrc)}`;
                } else {
                  e.currentTarget.style.display = "none";
                }
              }}
            />
          ) : null}
          <div className="absolute inset-0 bg-gradient-to-r from-[var(--t-bg)] via-[var(--t-bg)]/75 to-transparent w-full lg:w-[65%]" />
          <div className="absolute inset-0 bg-gradient-to-t from-[var(--t-bg)] via-[var(--t-bg)]/30 to-transparent" />
          <div className="absolute inset-0 bg-gradient-to-b from-[var(--t-bg)]/90 via-transparent to-[var(--t-bg)]" />
        </div>

        <div className="relative z-10 mb-6 sm:mb-8">
          <button
            onClick={() => router.back()}
            className="inline-flex items-center gap-2 text-[11px] uppercase font-black tracking-widest text-white/50 hover:text-white transition-colors group cursor-pointer min-h-[36px]"
          >
            <ArrowLeft
              size={14}
              className="group-hover:-translate-x-1 transition-transform"
            />
            VOLTAR
          </button>
        </div>

        <div className="relative z-10 flex flex-col sm:flex-row items-center sm:items-start md:items-center gap-6 sm:gap-8 md:gap-12 lg:gap-14">
          <div className="relative w-[150px] xs:w-[180px] sm:w-[220px] md:w-[260px] lg:w-[280px] aspect-[2/3] rounded-2xl overflow-hidden border border-white/15 shadow-[0_20px_60px_rgba(0,0,0,0.8)] shrink-0 bg-neutral-900 group flex items-center justify-center">
            {posterImgUrl ? (
              <img
                src={posterImgUrl}
                alt={data.title}
                className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                onError={(e) => {
                  const currentSrc = e.currentTarget.src;
                  if (
                    !currentSrc.includes("/api/image-proxy") &&
                    (currentSrc.startsWith("http://") || currentSrc.startsWith("https://"))
                  ) {
                    e.currentTarget.src = `/api/image-proxy?url=${encodeURIComponent(currentSrc)}`;
                  } else {
                    e.currentTarget.style.display = "none";
                  }
                }}
              />
            ) : (
              <div className="flex flex-col items-center justify-center p-4 text-center text-white/40 space-y-2">
                <Film className="size-10 text-white/20" />
                <span className="text-xs font-bold line-clamp-2">{displayTitle}</span>
              </div>
            )}

            {/* Quick Trailer Button Overlay on Poster Hover */}
            <button
              onClick={handlePlayTrailer}
              title="Assistir Trailer Oficial em Português"
              className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex flex-col items-center justify-center gap-2 text-white font-bold text-xs backdrop-blur-[2px] cursor-pointer"
            >
              <div className="size-12 rounded-full bg-white/20 hover:bg-[var(--t-accent)] border border-white/30 flex items-center justify-center transition-all scale-90 group-hover:scale-100 shadow-xl shadow-black/50">
                <Play className="size-5 fill-white ml-0.5" />
              </div>
              <span className="text-[11px] font-black uppercase tracking-wider text-white drop-shadow">
                Ver Trailer
              </span>
            </button>
          </div>

          <div className="flex-1 max-w-3xl space-y-3 sm:space-y-4 text-center sm:text-left">
            <span className="inline-block px-3.5 py-1 rounded-full bg-white/5 border border-white/15 backdrop-blur-md text-[10px] font-black uppercase tracking-[0.2em] text-white/90 shadow-sm">
              {data.mediaType === "tv" ? "SÉRIE" : "FILME"}
            </span>

            {/* Main Title */}
            <div>
              <h1 className="text-2xl sm:text-4xl md:text-5xl lg:text-6xl font-black text-white tracking-tight leading-[1.1] drop-shadow-md">
                {displayTitle}
              </h1>
              {data.tagline && (
                <p className="text-xs uppercase tracking-[0.25em] font-bold text-white/40 mt-1.5 sm:mt-2">
                  {data.tagline}
                </p>
              )}
            </div>

            {/* Meta Badges Row */}
            <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2 pt-0.5">
              {data.year && (
                <span className="px-3 py-1 rounded-full bg-white/10 border border-white/10 text-xs font-bold text-white backdrop-blur-sm">
                  {data.year}
                </span>
              )}
              <span className="px-3 py-1 rounded-full bg-white/10 border border-white/10 text-xs font-bold text-white lowercase backdrop-blur-sm">
                fhd
              </span>
            </div>

            {/* Overview / Description */}
            <p className="text-xs sm:text-sm md:text-base text-white/80 max-w-2xl leading-relaxed line-clamp-4 font-normal">
              {data.overview || "Sem descrição disponível."}
            </p>

            {/* Genres */}
            {formattedGenres && (
              <p className="text-xs font-medium text-white/50 tracking-wide">
                {formattedGenres}
              </p>
            )}

            {/* Action Buttons Row */}
            {(() => {
              const hasWatched =
                continueWatching.data?.some(
                  (item) =>
                    item.id === data.id && item.mediaType === data.mediaType,
                ) ?? false;

              return (
                <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2.5 pt-2">
                  {/* Primary Watch / Continue button OR Assinatura Necessária */}
                  {!user?.hasActiveSubscription ? (
                    <button
                      onClick={() => {
                        toast.info(
                          "Escolha um plano para assistir a este título!",
                        );
                        router.push("/planos");
                      }}
                      className="px-6 py-3 bg-gradient-to-r from-[var(--t-accent)] via-[var(--t-accent)] to-[var(--t-accent)] hover:from-[var(--t-accent)] hover:to-[var(--t-accent)] text-white font-extrabold rounded-full transition-all flex items-center gap-2.5 text-sm shadow-xl shadow-[var(--t-accent)]/30 cursor-pointer hover:scale-[1.02] active:scale-[0.98] min-h-[44px]"
                    >
                      <Lock className="size-4 text-white" />
                      Assinatura Necessária
                    </button>
                  ) : (
                    <button
                      onClick={() => onWatch()}
                      className="px-6 py-3 bg-white text-black font-extrabold rounded-full hover:bg-neutral-200 transition-all flex items-center gap-2.5 text-sm shadow-xl cursor-pointer hover:scale-[1.02] active:scale-[0.98] min-h-[44px]"
                    >
                      {playerLoading ? (
                        <Loader2 className="size-4 animate-spin" />
                      ) : (
                        <Play className="size-4 fill-black" />
                      )}
                      {hasWatched ? "Continuar assistindo" : "Assistir"}
                    </button>
                  )}

                  {/* Reset button — only shown if user has already watched this title */}
                  {hasWatched && (
                    <button
                      onClick={async () => {
                        await onResetWatch();
                        setFromBeginning(true);
                        onWatch();
                      }}
                      title="Assistir desde o início"
                      className="px-5 py-3 bg-white/10 hover:bg-white/20 border border-white/15 text-white font-bold rounded-full transition-all flex items-center gap-2 text-sm backdrop-blur-md cursor-pointer hover:scale-[1.02] active:scale-[0.98] min-h-[44px]"
                    >
                      <svg
                        xmlns="http://www.w3.org/2000/svg"
                        className="size-4"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2.5"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      >
                        <path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" />
                        <path d="M3 3v5h5" />
                      </svg>
                      Assistir desde o início
                    </button>
                  )}

                  {/* Discord Broadcast Button */}
                  <button
                    onClick={() => setDiscordStreamOpen(true)}
                    className="px-5 py-3 bg-[var(--t-accent)]/20 hover:bg-[var(--t-accent)]/30 border border-[var(--t-accent)]/40 text-white font-bold rounded-full transition-all flex items-center gap-2 text-sm backdrop-blur-md cursor-pointer hover:scale-[1.02] active:scale-[0.98] min-h-[44px] shadow-lg shadow-[var(--t-accent)]/10"
                    title="Transmitir no Discord"
                  >
                    <DiscordIcon className="size-4" />
                    <span>Transmitir</span>
                  </button>

                  {/* Trailer Button */}
                  <button
                    onClick={handlePlayTrailer}
                    title="Assistir Trailer"
                    className="px-5 py-3 bg-white/10 hover:bg-white/20 border border-white/15 text-white font-bold rounded-full transition-all flex items-center gap-2 text-sm backdrop-blur-md cursor-pointer hover:scale-[1.02] active:scale-[0.98] min-h-[44px] shadow-sm group"
                  >
                    <Film className="size-4 text-[var(--t-accent)] group-hover:scale-110 transition-transform" />
                    <span>Trailer</span>
                  </button>

                  {/* My List Button */}
                  <button
                    onClick={onToggle}
                    className="px-6 py-3 bg-white/10 hover:bg-white/20 border border-white/15 text-white font-bold rounded-full transition-all flex items-center gap-2 text-sm backdrop-blur-md cursor-pointer hover:scale-[1.02] active:scale-[0.98] min-h-[44px]"
                  >
                    {saved ? (
                      <Check className="size-4 text-emerald-400" />
                    ) : (
                      <Bookmark className="size-4" />
                    )}
                    {saved ? "Na Minha Lista" : "Minha lista"}
                  </button>
                </div>
              );
            })()}
          </div>
        </div>
      </section>

      {data.similar.length > 0 && (
        <section className="w-full max-w-[1750px] mx-auto px-6 md:px-12 lg:px-20 py-8">
          <TitleRow
            title="Títulos semelhantes"
            items={data.similar}
            index="02"
            subtitle="VOCÊ TAMBÉM PODE GOSTAR"
          />
        </section>
      )}

      {data.mediaType === "tv" && data.seasons.length > 0 && (
        <section className="w-full max-w-[1750px] mx-auto px-6 md:px-12 lg:px-20 py-10">
          <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4 mb-6">
            <h2 className="text-2xl md:text-3xl font-black text-white tracking-tight">
              Episódios & Temporadas
            </h2>
            <div className="flex flex-wrap gap-2">
              {data.seasons.map((s) => (
                <button
                  key={s.seasonNumber}
                  onClick={() => setSeason(s.seasonNumber)}
                  className={cn(
                    "px-4 py-1.5 rounded-full text-xs font-bold transition-all border cursor-pointer",
                    season === s.seasonNumber
                      ? "bg-white text-black border-white"
                      : "bg-white/5 text-white/70 border-white/10 hover:border-white/30",
                  )}
                >
                  {s.name}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {(episodes.data ?? []).map((ep) => (
              <div
                key={ep.id}
                onClick={() => onWatch(ep.id)}
                className="flex items-center gap-4 bg-neutral-950/80 border border-white/10 hover:border-white/30 rounded-2xl p-3 cursor-pointer group transition-all"
              >
                <div className="w-28 aspect-video rounded-xl overflow-hidden bg-neutral-900 shrink-0 relative">
                  {ep.stillPath ? (
                    <img
                      src={ep.stillPath}
                      alt={ep.name}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-xs font-bold text-white/30">
                      EP {ep.episodeNumber}
                    </div>
                  )}
                  <div className="absolute inset-0 bg-black/40 group-hover:bg-black/20 flex items-center justify-center transition-colors">
                    <Play className="size-6 text-white fill-white transform group-hover:scale-110 transition-transform" />
                  </div>
                </div>

                <div className="flex-1 min-w-0">
                  <h4 className="font-bold text-sm text-white truncate group-hover:text-white transition-colors">
                    {ep.episodeNumber}. {ep.name}
                  </h4>
                  <p className="text-xs text-white/40 line-clamp-2 mt-1">
                    {ep.overview || "Sem descrição disponível."}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      <section className="w-full max-w-[1750px] mx-auto px-6 md:px-12 lg:px-20 py-10">
        <div className="flex items-center justify-between mb-6">
          <h2 className="text-2xl md:text-3xl font-black text-white tracking-tight">
            Comentários
          </h2>
          <div className="flex items-center gap-2">
            <span className="text-[10px] font-bold uppercase tracking-widest px-3 py-1 rounded-full bg-white/10 text-white">
              RECENTE
            </span>
            <span className="text-[10px] font-bold uppercase tracking-widest px-3 py-1 rounded-full bg-white/5 text-white/40">
              TOP
            </span>
          </div>
        </div>

        <div className="bg-neutral-950/80 border border-white/10 rounded-2xl p-4 md:p-6 mb-8 shadow-xl">
          <textarea
            value={commentText}
            onChange={(e) => setCommentText(e.target.value)}
            placeholder="Escreva um comentário..."
            rows={3}
            maxLength={1000}
            className="w-full bg-transparent text-white placeholder:text-white/30 text-sm focus:outline-none resize-none font-medium"
          />

          <div className="flex items-center justify-between pt-4 border-t border-white/10 mt-2">
            <span className="text-xs font-semibold text-white/30">
              {commentText.length}/1000
            </span>
            <button
              onClick={handleAddComment}
              disabled={!commentText.trim()}
              className="px-6 py-2 rounded-full bg-white text-black font-bold text-xs uppercase tracking-widest hover:bg-neutral-200 disabled:opacity-40 transition-all shadow-md cursor-pointer"
            >
              Comentar
            </button>
          </div>
        </div>

        {/* Comments List */}
        {comments.length > 0 && (
          <div className="space-y-4">
            {comments.map((comment) => (
              <div
                key={comment.id}
                className="bg-neutral-950/60 border border-white/10 rounded-xl p-4 flex gap-4"
              >
                <div className="w-9 h-9 rounded-full bg-white/10 flex items-center justify-center font-bold text-sm text-white shrink-0">
                  {comment.user[0]}
                </div>
                <div>
                  <div className="flex items-center gap-2 mb-1">
                    <span className="font-bold text-xs text-white">
                      {comment.user}
                    </span>
                    <span className="text-[10px] text-white/30">
                      {comment.date}
                    </span>
                  </div>
                  <p className="text-sm text-white/80">{comment.text}</p>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      <TrailerModal
        open={trailerOpen}
        onOpenChange={setTrailerOpen}
        trailerKey={trailerKey || data.trailerKey}
        title={data.title}
        loading={trailerLoading}
      />
      {(() => {
        const epList = episodes.data ?? [];
        const currentEpIndex = currentEpisodeId
          ? epList.findIndex((e) => e.id === currentEpisodeId)
          : 0;

        const nextEpisodeInSeason =
          mediaType === "tv" &&
          epList.length > 0 &&
          currentEpIndex >= 0 &&
          currentEpIndex < epList.length - 1
            ? epList[currentEpIndex + 1]
            : null;

        const currentSeasonIndex = data.seasons?.findIndex((s) => s.seasonNumber === season) ?? -1;
        const hasNextSeason = currentSeasonIndex !== -1 && currentSeasonIndex + 1 < (data.seasons?.length || 0);
        const nextSeasonObj = hasNextSeason ? data.seasons?.[currentSeasonIndex + 1] : null;

        const hasNext = Boolean(nextEpisodeInSeason || hasNextSeason);

        const nextEpisodeLabel = nextEpisodeInSeason
          ? `E${String(nextEpisodeInSeason.episodeNumber).padStart(2, "0")}`
          : nextSeasonObj
            ? `T${String(nextSeasonObj.seasonNumber).padStart(2, "0")}E01`
            : undefined;

        const onNextEpisode = nextEpisodeInSeason
          ? () => {
              onWatch(nextEpisodeInSeason.id);
              toast.success(
                `Iniciando Episódio ${nextEpisodeInSeason.episodeNumber}: ${nextEpisodeInSeason.name}`,
              );
            }
          : nextSeasonObj
            ? () => {
                setSeason(nextSeasonObj.seasonNumber);
                toast.success(`Iniciando Temporada ${nextSeasonObj.seasonNumber}...`);
              }
            : undefined;

        const currentEpObj =
          epList.find((e) => e.id === currentEpisodeId) || epList[0];
        const playerTitle =
          mediaType === "tv" && currentEpObj
            ? `${data.title} - T${season} E${String(currentEpObj.episodeNumber).padStart(2, "0")}: ${currentEpObj.name}`
            : data.title;

        return (
          <PlayerModal
            open={playerOpen}
            onOpenChange={(v) => {
              setPlayerOpen(v);
              if (!v) setFromBeginning(false);
            }}
            title={playerTitle}
            seriesTitle={mediaType === "tv" ? data.title : undefined}
            seriesId={mediaType === "tv" ? id : undefined}
            streamUrl={streamUrl}
            loading={playerLoading}
            streams={data.streams || []}
            streamType={mediaType === "movie" ? "vod" : "series"}
            mediaType={mediaType}
            posterPath={data.posterPath}
            backdropPath={data.backdropPath}
            seasonNumber={mediaType === "tv" ? season : undefined}
            episodeNumber={
              mediaType === "tv" ? currentEpObj?.episodeNumber : undefined
            }
            episodeName={mediaType === "tv" ? currentEpObj?.name : undefined}
            mediaUrl={`/titulo/${mediaType}/${id}`}
            progressKey={progressKey}
            fromBeginning={fromBeginning}
            hasNextEpisode={mediaType === "tv" ? hasNext : false}
            nextEpisodeLabel={mediaType === "tv" ? nextEpisodeLabel : undefined}
            onNextEpisode={mediaType === "tv" ? onNextEpisode : undefined}
            seasons={mediaType === "tv" ? data.seasons : undefined}
            currentSeason={mediaType === "tv" ? season : undefined}
            onSelectSeason={mediaType === "tv" ? ((s) => setSeason(s)) : undefined}
            episodes={mediaType === "tv" ? episodes.data : undefined}
            currentEpisodeId={mediaType === "tv" ? (currentEpisodeId || (epList[0]?.id ?? null)) : null}
            onSelectEpisode={mediaType === "tv" ? ((epId) => onWatch(epId)) : undefined}
            onDiscordStream={() => setDiscordStreamOpen(true)}
          />
        );
      })()}

      {(() => {
        const epList = episodes.data ?? [];
        const currentEpObj =
          epList.find((e) => e.id === currentEpisodeId) || epList[0];
        const streamModalTitle =
          mediaType === "tv" && currentEpObj
            ? `${data.title} - T${season} E${String(currentEpObj.episodeNumber).padStart(2, "0")}: ${currentEpObj.name}`
            : data.title;
        const targetStreamId =
          mediaType === "tv"
            ? (currentEpisodeId || epList[0]?.id || data.id)
            : (data.streams?.[0]?.id || data.id);

        return (
          <DiscordStreamModal
            open={discordStreamOpen}
            onOpenChange={setDiscordStreamOpen}
            mediaTitle={streamModalTitle}
            posterUrl={posterImgUrl}
            streamId={targetStreamId}
            streamType={mediaType === "movie" ? "vod" : "series"}
          />
        );
      })()}
    </div>
  );
}
