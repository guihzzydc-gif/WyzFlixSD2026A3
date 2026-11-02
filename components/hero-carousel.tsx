"use client";

import { useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Play, Info, Loader2, Lock, Film } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAuth } from "@/hooks/use-auth";
import { Button } from "@/components/ui/button";
import type { TitleSummary } from "@/lib/kingplus";
import { getHighResBannerUrl } from "@/lib/image-utils";

interface HeroCarouselProps {
  heroes: TitleSummary[];
  onWatch: (hero: TitleSummary) => void;
  onTrailer?: (hero: TitleSummary) => void;
  playerLoading: boolean;
}

export function HeroCarousel({ heroes, onWatch, onTrailer, playerLoading }: HeroCarouselProps) {
  const { user } = useAuth();
  const router = useRouter();
  const [currentIndex, setCurrentIndex] = useState(0);
  const [manualReset, setManualReset] = useState(0);

  useEffect(() => {
    if (heroes.length <= 1) return;

    const interval = setInterval(() => {
      setCurrentIndex((prev) => (prev + 1) % heroes.length);
    }, 10000); // 10 seconds

    return () => clearInterval(interval);
  }, [heroes.length, manualReset]);

  if (!heroes || heroes.length === 0) return null;

  const currentHero = heroes[currentIndex];
  if (!currentHero) return null;

  // Convert genres string if it's comma separated to a clean array
  const genres = currentHero?.genre
    ? currentHero.genre.split(",").map((g) => g.trim()).slice(0, 4)
    : [];

  const bannerImgUrl = getHighResBannerUrl(currentHero.backdropPath ?? currentHero.posterPath) ?? "";

  return (
    <section className="relative h-[85vh] sm:h-[88vh] lg:h-[90vh] min-h-[580px] sm:min-h-[640px] lg:min-h-[700px] w-full overflow-hidden">
      <AnimatePresence mode="popLayout" initial={false}>
        <motion.div
          key={currentHero.id}
          initial={{ opacity: 0, scale: 1.05 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 1.2, ease: "easeInOut" }}
          className="absolute inset-0 size-full"
        >
          <img
            src={bannerImgUrl}
            alt={currentHero.title}
            className="size-full object-cover object-[center_28%] filter contrast-[1.05] brightness-[0.92]"
            loading="eager"
            fetchPriority="high"
            onError={(e) => {
              const currentSrc = e.currentTarget.src;
              if (
                !currentSrc.includes("/api/image-proxy") &&
                (currentSrc.startsWith("http://") || currentSrc.startsWith("https://"))
              ) {
                e.currentTarget.src = `/api/image-proxy?url=${encodeURIComponent(currentSrc)}`;
              }
            }}
          />
        </motion.div>
      </AnimatePresence>

      {/* Seamless Cinema Gradients (Top, Left, Bottom blending) */}
      <div className="absolute inset-x-0 top-0 h-56 md:h-64 bg-gradient-to-b from-black/95 via-black/60 to-transparent pointer-events-none z-[1]" />
      <div className="absolute inset-y-0 left-0 w-full lg:w-[68%] bg-gradient-to-r from-black via-black/75 via-black/40 to-transparent pointer-events-none z-[1]" />
      
      {/* Progressive Multi-Stop Bottom Gradient for 100% Seamless Fade into Content Rows */}
      <div className="absolute inset-x-0 bottom-0 h-[480px] bg-gradient-to-t from-black via-black/90 via-black/40 to-transparent pointer-events-none z-[1]" />
      <div className="absolute inset-x-0 bottom-0 h-40 bg-gradient-to-t from-black via-black/95 to-transparent pointer-events-none z-[1]" />
      <div className="absolute inset-x-0 -bottom-1 h-16 bg-black pointer-events-none z-[1]" />

      {/* Content */}
      <div className="relative flex h-full max-w-[1600px] flex-col pt-24 sm:pt-28 md:pt-32 pb-16 sm:pb-20 md:pb-24 px-4 sm:px-6 md:px-10 z-10">
        <AnimatePresence mode="wait">
          <motion.div
            key={currentHero.id}
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -20 }}
            transition={{ duration: 0.5, delay: 0.2 }}
            className="mt-auto flex flex-col gap-3 sm:gap-4 max-w-2xl sm:max-w-3xl lg:max-w-4xl"
          >
            {/* Tag Em Destaque */}
            <div className="flex items-center gap-2">
              <div className="px-3 py-1 rounded-full border border-white/20 bg-black/40 backdrop-blur-sm text-[10px] uppercase tracking-widest font-bold text-white/80">
                <span className="text-white">Em Destaque</span> - {String(currentIndex + 1).padStart(2, '0')} / {String(heroes.length).padStart(2, '0')}
              </div>
            </div>

            {/* Titulo */}
            <h1 className="font-sans font-black text-2xl sm:text-4xl md:text-5xl lg:text-6xl xl:text-7xl tracking-tight leading-[1.08] text-white drop-shadow-2xl">
              {currentHero.title}
            </h1>

            {/* Info Pill */}
            <div className="flex items-center gap-3">
              {currentHero.year && (
                <div className="px-3 py-0.5 sm:py-1 rounded-full border border-white/20 bg-white/10 backdrop-blur-md text-xs font-semibold">
                  {currentHero.year}
                </div>
              )}
            </div>

            {/* Sinopse */}
            <p className="max-w-xl text-xs sm:text-sm md:text-base leading-relaxed text-white/80 line-clamp-2 sm:line-clamp-3 md:line-clamp-4 font-medium">
              {currentHero.overview.slice(0, 220)}
              {currentHero.overview.length > 220 ? "..." : ""}
            </p>

            {/* Generos */}
            {genres.length > 0 && (
              <div className="flex items-center flex-wrap gap-2 text-[10px] sm:text-xs font-semibold text-white/60 tracking-widest uppercase">
                {genres.map((genre, idx) => (
                  <span key={genre} className="flex items-center gap-2">
                    {genre}
                    {idx < genres.length - 1 && <span className="text-white/30">•</span>}
                  </span>
                ))}
              </div>
            )}

            {/* Botoes */}
            <div className="flex flex-wrap items-center gap-2.5 sm:gap-3 mt-2 sm:mt-4">
              {!user?.hasActiveSubscription ? (
                <Button
                  size="lg"
                  className="rounded-full bg-gradient-to-r from-[var(--t-accent)] via-[var(--t-accent)] to-[var(--t-accent)] hover:from-[var(--t-accent)] hover:to-[var(--t-accent)] text-white font-extrabold px-6 sm:px-8 shadow-xl shadow-[var(--t-accent)]/30 cursor-pointer min-h-[44px]"
                  onClick={() => {
                    router.push("/planos");
                  }}
                >
                  <Lock className="size-4 mr-2 text-white" />
                  Assinatura Necessária
                </Button>
              ) : (
                <Button
                  size="lg"
                  className="rounded-full bg-white text-black hover:bg-gray-200 font-bold px-6 sm:px-8 min-h-[44px]"
                  onClick={() => onWatch(currentHero)}
                >
                  {playerLoading ? <Loader2 className="size-4 animate-spin mr-2" /> : <Play className="size-4 fill-current mr-2" />}
                  Assistir agora
                </Button>
              )}

              {onTrailer && (
                <Button
                  size="lg"
                  variant="outline"
                  className="rounded-full border-white/20 bg-white/10 hover:bg-white/20 text-white font-bold backdrop-blur-md min-h-[44px] cursor-pointer"
                  onClick={() => onTrailer(currentHero)}
                >
                  <Film className="size-4 mr-2 text-[var(--t-accent)]" />
                  Trailer
                </Button>
              )}

              <Button
                asChild
                size="lg"
                variant="outline"
                className="rounded-full border-white/30 bg-black/40 hover:bg-white/10 text-white font-semibold backdrop-blur-md min-h-[44px]"
              >
                <Link href={`/titulo/${currentHero.mediaType}/${currentHero.id}`}>
                  <Info className="size-4 mr-2" />
                  Mais info
                </Link>
              </Button>
            </div>
          </motion.div>
        </AnimatePresence>

        {/* Carousel Indicators */}
        {heroes.length > 1 && (
          <div className="flex items-center gap-1.5 pt-4 sm:pt-6 z-20">
            {heroes.map((_, idx) => (
              <button
                key={idx}
                onClick={() => {
                  setCurrentIndex(idx);
                  setManualReset((r) => r + 1);
                }}
                className="py-1 cursor-pointer group flex items-center justify-center min-h-[28px]"
                aria-label={`Ir para o slide ${idx + 1}`}
              >
                <div 
                  className="h-1.5 rounded-full transition-all duration-300 group-hover:bg-white/70"
                  style={{
                    width: currentIndex === idx ? "28px" : "12px",
                    backgroundColor: currentIndex === idx ? "var(--t-accent, #ffffff)" : "color-mix(in srgb, var(--t-text, #ffffff) 30%, transparent)",
                  }}
                />
              </button>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
