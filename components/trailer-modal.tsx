"use client";

import { useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { X, ExternalLink } from "lucide-react";
import { setTrailerPresence, clearWatchingPresence } from "@/lib/discord-rpc-client";

interface TrailerModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  trailerKey: string | null;
  title: string;
  loading?: boolean;
}

export function TrailerModal({
  open,
  onOpenChange,
  trailerKey,
  title,
  loading = false,
}: TrailerModalProps) {
  const [iframeLoaded, setIframeLoaded] = useState(false);

  useEffect(() => {
    if (open && title) {
      setTrailerPresence(title);
      setIframeLoaded(false);
    } else if (!open) {
      clearWatchingPresence();
    }
  }, [open, title]);

  // Handle ESC key to close
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && open) {
        onOpenChange(false);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [open, onOpenChange]);

  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 md:p-10 select-none">
          {/* Backdrop Overlay */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2, ease: "easeOut" }}
            className="fixed inset-0 bg-black/80 backdrop-blur-md"
            onClick={() => onOpenChange(false)}
          />

          {/* Central Modal Container */}
          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 8 }}
            transition={{ duration: 0.22, ease: "easeOut" }}
            className="relative w-full max-w-5xl bg-[var(--t-bg)] border border-white/10 rounded-2xl sm:rounded-3xl shadow-[0_20px_60px_rgba(0,0,0,0.9)] overflow-hidden z-10 flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Minimal Header */}
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-white/[0.08] bg-black/40">
              <div className="min-w-0 pr-4">
                <span className="text-[10px] font-semibold uppercase tracking-widest text-white/40 block">
                  Trailer Oficial
                </span>
                <h2 className="text-xs sm:text-sm font-semibold text-white truncate max-w-lg mt-0.5">
                  {title}
                </h2>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {trailerKey && (
                  <a
                    href={`https://www.youtube.com/watch?v=${trailerKey}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="p-2 text-white/40 hover:text-white rounded-full bg-white/[0.04] hover:bg-white/[0.08] transition-colors"
                    title="Abrir no YouTube"
                  >
                    <ExternalLink size={14} />
                  </a>
                )}
                <button
                  onClick={() => onOpenChange(false)}
                  className="size-8 rounded-full bg-white/[0.08] hover:bg-white/[0.15] text-white/70 hover:text-white flex items-center justify-center transition-colors cursor-pointer"
                  title="Fechar"
                >
                  <X size={15} />
                </button>
              </div>
            </div>

            {/* Video Player Area */}
            <div className="relative aspect-video w-full bg-black flex items-center justify-center overflow-hidden">
              {loading ? (
                <div className="flex flex-col items-center gap-3 text-white/50">
                  <div className="size-8 border-2 border-white/20 border-t-white rounded-full animate-spin" />
                  <p className="text-xs font-medium tracking-wide">
                    Carregando trailer...
                  </p>
                </div>
              ) : trailerKey ? (
                <>
                  {!iframeLoaded && (
                    <div className="absolute inset-0 flex items-center justify-center bg-black z-0">
                      <div className="size-8 border-2 border-white/20 border-t-white rounded-full animate-spin" />
                    </div>
                  )}
                  <iframe
                    src={`https://www.youtube.com/embed/${trailerKey}?autoplay=1&playsinline=1&rel=0&iv_load_policy=3`}
                    title={`Trailer de ${title}`}
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                    allowFullScreen
                    onLoad={() => setIframeLoaded(true)}
                    className="relative z-10 size-full border-0"
                  />
                </>
              ) : (
                <div className="flex flex-col items-center justify-center gap-2 text-center p-6 max-w-sm">
                  <p className="text-xs font-semibold text-white/80">Trailer indisponível</p>
                  <p className="text-[11px] text-white/40">
                    Nenhum trailer oficial foi encontrado para este título.
                  </p>
                </div>
              )}
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
