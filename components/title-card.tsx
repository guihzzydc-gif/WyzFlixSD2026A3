"use client";

import { memo, useState, useEffect, useRef, useCallback } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import { Play, Plus, Check, ChevronDown, Volume2, VolumeX } from "lucide-react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/hooks/use-auth";
import type { TitleSummary } from "@/lib/kingplus";
import { getHighResBannerUrl, posterUrl } from "@/lib/image-utils";
import { listWatchlist, toggleWatchlist } from "@/lib/watchlist.functions";
import { toast } from "@/components/ui/sonner";

interface TitleCardProps {
  item: TitleSummary;
  fluid?: boolean;
  onCardClick?: ((item: TitleSummary) => void) | undefined;
}

function formatDisplayTitle(rawTitle: string) {
  if (!rawTitle) return "";
  let clean = rawTitle
    .replace(/\s*[\(\[](DUB|DUBLADO|LEG|LEGENDADO|4K|FHD|HD|UHD|720P|1080P)[\)\]]/gi, "")
    .trim();

  // Deduplica títulos repetidos como "Nome - Nome"
  if (clean.includes(" - ")) {
    const parts = clean.split(" - ").map((p) => p.trim());
    if (parts.length === 2 && parts[0] && parts[1] && parts[0].toLowerCase() === parts[1].toLowerCase()) {
      clean = parts[0];
    }
  }
  return clean;
}

function getAudioBadge(title: string) {
  if (!title) return "DUB • LEG";
  const upper = title.toUpperCase();
  const hasDub = upper.includes("DUB") || upper.includes("DUBLADO");
  const hasLeg = upper.includes("LEG") || upper.includes("LEGENDADO");
  if (hasDub && hasLeg) return "DUB • LEG";
  if (hasDub) return "DUB";
  if (hasLeg) return "LEG";
  return "DUB • LEG";
}

function getQualityBadge(title: string) {
  if (!title) return "FHD";
  const upper = title.toUpperCase();
  if (upper.includes("4K") || upper.includes("UHD")) return "4K";
  if (upper.includes("720P") || upper.includes("HD")) return "HD";
  return "FHD";
}

function getFormattedGenres(item: TitleSummary) {
  if (item.genre) {
    const split = item.genre
      .split(/[,/•|]/)
      .map((g) => g.trim())
      .filter(Boolean);
    if (split.length > 0) {
      return split.slice(0, 2).join(" • ");
    }
  }
  const isMovie = item.mediaType === "movie" || item.streamType === "vod";
  return isMovie ? "Filme • Cinema" : "Série • Temporadas";
}

export const TitleCard = memo(function TitleCard({ item, onCardClick, fluid = false }: TitleCardProps) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { user } = useAuth();

  const cardRef = useRef<HTMLDivElement>(null);
  const expandTimerRef = useRef<NodeJS.Timeout | null>(null);
  const teaserTimerRef = useRef<NodeJS.Timeout | null>(null);
  const closeTimerRef = useRef<NodeJS.Timeout | null>(null);

  const [mounted, setMounted] = useState(false);
  const [isExpanded, setIsExpanded] = useState(false);
  const [showTeaser, setShowTeaser] = useState(false);
  const [teaserLoaded, setTeaserLoaded] = useState(false);
  const [isMuted, setIsMuted] = useState(true);
  const [trailerKey, setTrailerKey] = useState<string | null>(null);
  const [floatingPos, setFloatingPos] = useState<{
    top: number;
    left: number;
    width: number;
  }>({ top: 0, left: 0, width: 320 });

  const [progressPercent, setProgressPercent] = useState<number | null>(null);

  const [failedPosters, setFailedPosters] = useState<string[]>([]);
  const [canLoadArtwork, setCanLoadArtwork] = useState(false);
  const providerPoster = posterUrl(item.posterPath);
  const needsArtwork = !providerPoster || failedPosters.length > 0;

  useEffect(() => {
    const card = cardRef.current;
    if (!card || !needsArtwork || canLoadArtwork) return;
    const observer = new IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting)) {
        setCanLoadArtwork(true);
        observer.disconnect();
      }
    }, { rootMargin: "200px" });
    observer.observe(card);
    return () => observer.disconnect();
  }, [needsArtwork, canLoadArtwork]);

  const { data: artwork } = useQuery<{ posterPath: string | null; backdropPath: string | null } | null>({
    queryKey: ["artwork", item.mediaType, item.id],
    queryFn: async () => {
      const response = await fetch(`/api/artwork/${item.mediaType}/${item.id}`);
      if (!response.ok) throw new Error("ARTWORK_UNAVAILABLE");
      return response.json();
    },
    enabled: Boolean(user?.activeProfileId) && item.mediaType !== "live" && canLoadArtwork && needsArtwork,
    staleTime: 24 * 60 * 60 * 1000,
    retry: false,
  });
  const poster = [artwork?.posterPath, providerPoster].find(url => url && !failedPosters.includes(url)) || null;
  const backdrop = artwork?.backdropPath || getHighResBannerUrl(item.backdropPath || item.posterPath);
  const isMovie = item.mediaType === "movie" || item.streamType === "vod";
  const displayTitle = formatDisplayTitle(item.title);
  const audioBadge = getAudioBadge(item.title);
  const qualityBadge = getQualityBadge(item.title);
  const genresBadge = getFormattedGenres(item);

  useEffect(() => {
    if (isExpanded) setMounted(true);
  }, [isExpanded]);

  // Progress Bar calculation
  useEffect(() => {
    const serverPercent = (item as any).percentage;
    if (typeof serverPercent === "number" && serverPercent > 0) {
      setProgressPercent(Math.min(95, Math.max(5, serverPercent)));
      return;
    }

    if (typeof window !== "undefined") {
      const profileKey = `wyz_progress_${user?.activeProfileId || "default"}_${item.mediaType || "movie"}_${item.id}`;
      const saved = localStorage.getItem(profileKey);
      if (saved) {
        const sec = parseFloat(saved);
        if (sec > 5) {
          const percent = Math.min(95, Math.max(8, Math.round((sec / 5400) * 100)));
          setProgressPercent(percent);
        }
      } else {
        setProgressPercent(null);
      }
    }
  }, [item, (item as any).percentage, item.id, item.mediaType, user?.activeProfileId]);

  // Watchlist query
  const watchlistQuery = useQuery({
    queryKey: ["watchlist", user?.id, user?.activeProfileId],
    queryFn: () => listWatchlist(),
    enabled: Boolean(user?.activeProfileId) && isExpanded,
    staleTime: 60 * 1000,
  });

  const isSavedInWatchlist =
    watchlistQuery.data?.some(
      (w) => w.id === item.id && (w.mediaType === item.mediaType || (!item.mediaType && w.mediaType === "movie"))
    ) ?? false;

  // Prefetch trailer com título limpo
  const fetchTrailer = useCallback(async () => {
    if (trailerKey) return;
    try {
      const clean = formatDisplayTitle(item.title);
      const tmdbQuery = item.tmdbId ? `&tmdbId=${encodeURIComponent(item.tmdbId)}` : "";
      const res = await fetch(
        `/api/trailer?title=${encodeURIComponent(clean)}&mediaType=${item.mediaType || "movie"}&year=${item.year || ""}${tmdbQuery}`
      );
      if (res.ok) {
        const json = await res.json();
        if (json.trailerKey) {
          setTrailerKey(json.trailerKey);
        }
      }
    } catch {
      // Gracefully ignore trailer fetch errors
    }
  }, [item.title, item.mediaType, item.year, item.tmdbId, trailerKey]);

  // Calculate coordinates for portal
  const calculatePosition = useCallback(() => {
    if (!cardRef.current) return;
    const rect = cardRef.current.getBoundingClientRect();
    const desiredWidth = Math.max(rect.width * 1.5, 310);
    const clampedWidth = Math.min(desiredWidth, 340);

    // Center horizontally over original card
    let left = rect.left + rect.width / 2 - clampedWidth / 2;
    // Keep within viewport horizontally
    left = Math.max(12, Math.min(left, window.innerWidth - clampedWidth - 12));

    // Align slightly higher than original card
    let top = rect.top - 18;
    // Keep within viewport vertically
    top = Math.max(12, Math.min(top, window.innerHeight - 380));

    setFloatingPos({ top, left, width: clampedWidth });
  }, []);

  // Mouse Enter handler (1s para abrir o card)
  const handleMouseEnter = () => {
    if (closeTimerRef.current) {
      clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }

    // 1s Timer: Expand Card
    expandTimerRef.current = setTimeout(() => {
      calculatePosition();
      setIsExpanded(true);
    }, 1000);
  };

  // Mouse Leave handler with small grace period
  const handleMouseLeave = () => {
    if (expandTimerRef.current) {
      clearTimeout(expandTimerRef.current);
      expandTimerRef.current = null;
    }

    closeTimerRef.current = setTimeout(() => {
      setIsExpanded(false);
    }, 150);
  };

  // Keep expanded when hovering the floating card itself
  const handleFloatingMouseEnter = () => {
    if (closeTimerRef.current) {
      clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  };

  const handleFloatingMouseLeave = () => {
    setIsExpanded(false);
    if (expandTimerRef.current) clearTimeout(expandTimerRef.current);
  };

  // Sincroniza abertura do Teaser: exatamente +1 segundo após o card abrir
  useEffect(() => {
    if (!isExpanded) {
      setShowTeaser(false);
      setTeaserLoaded(false);
      return;
    }

    fetchTrailer();

    const timer = setTimeout(() => {
      setShowTeaser(true);
    }, 1000);

    return () => clearTimeout(timer);
  }, [isExpanded, fetchTrailer]);

  // Transição suave para o vídeo quando o teaser for ativado
  useEffect(() => {
    if (showTeaser && trailerKey) {
      const timer = setTimeout(() => {
        setTeaserLoaded(true);
      }, 500);
      return () => clearTimeout(timer);
    }
    return undefined;
  }, [showTeaser, trailerKey]);

  // Close when window scrolls or resizes
  useEffect(() => {
    if (!isExpanded) return;
    const handleDismiss = () => {
      setIsExpanded(false);
    };
    window.addEventListener("scroll", handleDismiss, { passive: true });
    window.addEventListener("resize", handleDismiss, { passive: true });
    return () => {
      window.removeEventListener("scroll", handleDismiss);
      window.removeEventListener("resize", handleDismiss);
    };
  }, [isExpanded]);

  // Clean up timers on unmount
  useEffect(() => {
    return () => {
      if (expandTimerRef.current) clearTimeout(expandTimerRef.current);
      if (teaserTimerRef.current) clearTimeout(teaserTimerRef.current);
      if (closeTimerRef.current) clearTimeout(closeTimerRef.current);
    };
  }, []);

  // Action: Play
  const handlePlay = (e: React.MouseEvent) => {
    e.stopPropagation();
    setIsExpanded(false);
    setShowTeaser(false);
    if (onCardClick) {
      onCardClick(item);
    } else {
      router.push(`/titulo/${item.mediaType || "movie"}/${item.id}?play=1`);
    }
  };

  // Action: Toggle Watchlist
  const handleToggleWatchlist = async (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!user) {
      toast("Entre na sua conta para salvar na Minha Lista");
      return;
    }

    try {
      const res = await toggleWatchlist({
        data: {
          tmdbId: item.id,
          mediaType: (item.mediaType === "tv" ? "tv" : "movie") as "movie" | "tv",
          title: item.title,
          posterPath: item.posterPath,
          backdropPath: item.backdropPath,
          voteAverage: item.voteAverage,
        },
      });
      await queryClient.invalidateQueries({ queryKey: ["watchlist"] });
      if (res.saved) {
        toast.success("Adicionado à Minha Lista");
      } else {
        toast("Removido da Minha Lista");
      }
    } catch {
      toast.error("Erro ao atualizar Minha Lista");
    }
  };

  // Action: Open Details Page
  const handleOpenDetails = (e: React.MouseEvent) => {
    e.stopPropagation();
    setIsExpanded(false);
    setShowTeaser(false);
    router.push(`/titulo/${item.mediaType || "movie"}/${item.id}`);
  };

  // Base Poster Card
  const baseCard = (
    <div
      ref={cardRef}
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
      onClick={() => {
        if (onCardClick) {
          onCardClick(item);
        } else {
          router.push(`/titulo/${item.mediaType || "movie"}/${item.id}`);
        }
      }}
      className="group relative aspect-[2/3] w-full rounded-2xl overflow-hidden border border-white/10 hover:border-white/40 bg-neutral-900 shadow-lg hover:shadow-[0_15px_35px_rgba(0,0,0,0.85)] transition-all duration-300 transform hover:scale-[1.04] hover:-translate-y-1 cursor-pointer select-none"
    >
      {poster ? (
        <img
          src={poster}
          alt={item.title}
          loading="lazy"
          decoding="async"
          width={500}
          height={750}
          className="w-full h-full object-cover transition-transform duration-500 ease-out group-hover:scale-105 group-hover:brightness-105"
          onError={() => setFailedPosters(current => poster && !current.includes(poster) ? [...current, poster] : current)}
        />
      ) : (
        <div className="flex w-full h-full items-center justify-center p-3 text-center text-xs font-bold text-white/50 bg-neutral-900">
          {item.title}
        </div>
      )}

      {/* Top Media Type Badge */}
      <div className="absolute top-2.5 inset-x-2.5 flex items-center justify-start pointer-events-none z-10">
        <span className="bg-black/40 backdrop-blur-md border border-white/20 px-2 py-0.5 rounded-md text-[9px] font-black uppercase tracking-wider text-white/90 shadow-sm">
          {isMovie ? "FILME" : "SÉRIE"}
        </span>
      </div>

      {/* Hover Play Button on Base Card */}
      {onCardClick && (
        <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity duration-300 z-10 pointer-events-none">
          <div className="size-11 rounded-full bg-white text-black flex items-center justify-center shadow-2xl transform scale-90 group-hover:scale-100 transition-transform duration-300">
            <Play className="size-5 fill-black translate-x-0.5" />
          </div>
        </div>
      )}

      {/* Bottom Year Overlay */}
      {item.year && (
        <div className="absolute bottom-0 inset-x-0 bg-gradient-to-t from-black/80 via-black/30 to-transparent p-2.5 pt-6 pointer-events-none z-10 flex items-end justify-between">
          <span className="text-[11px] font-semibold text-white/60 tracking-wider">
            {item.year}
          </span>
        </div>
      )}

      {/* Bottom Progress Bar Indicator */}
      {progressPercent !== null && (
        <div className="absolute bottom-0 inset-x-0 h-1.5 bg-white/20 z-20 overflow-hidden">
          <div
            className="h-full bg-gradient-to-r from-[var(--t-accent)] to-[var(--t-accent)] rounded-r-full shadow-[0_0_8px_var(--t-accent)]"
            style={{ width: `${progressPercent}%` }}
          />
        </div>
      )}
    </div>
  );

  return (
    <div className={fluid ? "relative block w-full min-w-0" : "relative block w-[125px] xs:w-[145px] sm:w-[165px] md:w-[185px] shrink-0"}>
      {baseCard}

      {/* Floating Expanded Netflix-Style Preview Card (Portal) */}
      {mounted &&
        createPortal(
          <AnimatePresence>
            {isExpanded && (
              <motion.div
                initial={{ opacity: 0, scale: 0.88, y: 10 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.9, transition: { duration: 0.15 } }}
                transition={{ type: "spring", stiffness: 360, damping: 26 }}
                onMouseEnter={handleFloatingMouseEnter}
                onMouseLeave={handleFloatingMouseLeave}
                style={{
                  position: "fixed",
                  top: floatingPos.top,
                  left: floatingPos.left,
                  width: floatingPos.width,
                  zIndex: 9999,
                }}
                className="rounded-2xl overflow-hidden bg-[var(--t-surface)] border border-white/15 shadow-[0_25px_60px_rgba(0,0,0,0.95)] select-none cursor-pointer"
                onClick={handleOpenDetails}
              >
                {/* Upper Photo / Teaser Video Area */}
                <div className="relative aspect-[16/10] w-full overflow-hidden bg-neutral-950">
                  {/* Base Backdrop Image (sempre visível por baixo para transição suave) */}
                  <img
                    src={backdrop || poster || undefined}
                    alt={item.title}
                    className="w-full h-full object-cover brightness-95"
                  />

                  {/* YouTube Teaser Video com recorte limpo de qualquer barra do YouTube */}
                  {showTeaser && trailerKey && (
                    <div
                      className={`absolute inset-0 z-10 overflow-hidden transition-opacity duration-700 ease-in-out ${
                        teaserLoaded ? "opacity-100" : "opacity-0"
                      }`}
                    >
                      <iframe
                        src={`https://www.youtube.com/embed/${trailerKey}?autoplay=1&mute=${
                          isMuted ? 1 : 0
                        }&controls=0&rel=0&playsinline=1&enablejsapi=1&iv_load_policy=3&origin=https://www.youtube.com&widget_referrer=https://www.youtube.com`}
                        title={displayTitle}
                        frameBorder="0"
                        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                        allowFullScreen
                        className="absolute -top-[14%] -left-[14%] w-[128%] h-[128%] pointer-events-none object-cover border-0"
                        onLoad={() => setTeaserLoaded(true)}
                      />
                    </div>
                  )}

                  {/* Dark Gradient Vignettes */}
                  <div className="absolute inset-0 bg-gradient-to-t from-[var(--t-surface)] via-transparent to-black/30 pointer-events-none z-20" />

                  {/* Big Bold Clean Title Typography */}
                  <div
                    className={`absolute bottom-3 inset-x-4 pointer-events-none z-20 transition-opacity duration-500 ${
                      showTeaser && teaserLoaded ? "opacity-0" : "opacity-100"
                    }`}
                  >
                    <h3 className="text-base sm:text-lg font-black text-white tracking-tight drop-shadow-[0_2px_8px_rgba(0,0,0,0.9)] leading-tight">
                      {displayTitle}
                    </h3>
                  </div>

                  {/* Teaser Audio Mute/Unmute Toggle */}
                  {showTeaser && trailerKey && teaserLoaded && (
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        setIsMuted((prev) => !prev);
                      }}
                      title={isMuted ? "Ativar som" : "Desativar som"}
                      className="absolute bottom-3 right-3 z-30 size-7 rounded-full bg-black/70 hover:bg-black/90 border border-white/20 text-white flex items-center justify-center backdrop-blur-md transition-transform hover:scale-110 cursor-pointer"
                    >
                      {isMuted ? <VolumeX size={13} /> : <Volume2 size={13} />}
                    </button>
                  )}

                  {/* Top Media Type Badge */}
                  <div className="absolute top-2.5 left-2.5 pointer-events-none z-30">
                    <span className="bg-black/60 backdrop-blur-md border border-white/20 px-2 py-0.5 rounded-md text-[9px] font-black uppercase tracking-wider text-white shadow-md">
                      {isMovie ? "FILME" : "SÉRIE"}
                    </span>
                  </div>
                </div>

                {/* Lower Action Buttons & Metadata Details */}
                <div className="p-4 space-y-3 bg-[var(--t-surface)]">
                  {/* Action Buttons Row */}
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      {/* Play Button */}
                      <button
                        onClick={handlePlay}
                        title="Assistir"
                        className="size-9 sm:size-10 rounded-full bg-white hover:bg-neutral-200 text-black flex items-center justify-center shadow-lg transition-transform hover:scale-105 active:scale-95 cursor-pointer"
                      >
                        <Play size={17} className="fill-black translate-x-0.5" />
                      </button>

                      {/* Watchlist (+) Button */}
                      <button
                        onClick={handleToggleWatchlist}
                        title={isSavedInWatchlist ? "Remover da Minha Lista" : "Adicionar à Minha Lista"}
                        className="size-9 sm:size-10 rounded-full border border-white/30 hover:border-white text-white hover:bg-white/10 flex items-center justify-center transition-all cursor-pointer"
                      >
                        {isSavedInWatchlist ? (
                          <Check size={16} className="text-white" />
                        ) : (
                          <Plus size={16} />
                        )}
                      </button>
                    </div>

                    {/* Details (v) Button */}
                    <button
                      onClick={handleOpenDetails}
                      title="Mais informações"
                      className="size-9 sm:size-10 rounded-full border border-white/30 hover:border-white text-white hover:bg-white/10 flex items-center justify-center transition-all cursor-pointer"
                    >
                      <ChevronDown size={17} />
                    </button>
                  </div>

                  {/* Metadata Badges Row */}
                  <div className="flex items-center gap-2.5 flex-wrap pt-0.5">
                    <span className="border border-white/40 text-white/90 text-[10px] font-extrabold px-1.5 py-0.5 rounded tracking-wide leading-none">
                      {qualityBadge}
                    </span>
                    <span className="text-[11px] font-bold text-white/80 tracking-wider">
                      {audioBadge}
                    </span>
                    {item.year && (
                      <span className="text-[11px] font-semibold text-white/50">
                        {item.year}
                      </span>
                    )}
                    {item.voteAverage > 0 && (
                      <span className="text-[11px] font-bold text-emerald-400">
                        {item.voteAverage.toFixed(1)} ★
                      </span>
                    )}
                  </div>

                  {/* Genres Row */}
                  <div className="text-[12px] font-medium text-white/70 truncate">
                    {genresBadge}
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>,
          document.body
        )}
    </div>
  );
});
