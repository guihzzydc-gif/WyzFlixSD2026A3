"use client";

import { useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { SiteHeader } from "@/components/site-header";
import { TitleCard } from "@/components/title-card";
import { useAuth } from "@/hooks/use-auth";
import { useRouter } from "next/navigation";
import { Loader2, Bookmark, Film } from "lucide-react";
import { listWatchlist } from "@/lib/watchlist.functions";

export default function MinhaListaPage() {
  const { user, activeProfile, loading: authLoading } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (!authLoading) {
      if (!user) router.push("/auth");
      else if (!user.activeProfileId) router.push("/profiles");
    }
  }, [user, authLoading, router]);

  const { data: savedItems = [], isLoading } = useQuery({
    queryKey: ["watchlist", user?.id, user?.activeProfileId],
    queryFn: () => listWatchlist(),
    enabled: Boolean(user),
    staleTime: 30 * 1000,
  });


  if (authLoading || (isLoading && !savedItems.length)) {
    return (
      <div className="wyz-page min-h-screen bg-[var(--t-bg)] flex items-center justify-center text-white">
        <Loader2 className="animate-spin size-8 text-[var(--t-accent)]" />
      </div>
    );
  }

  return (
    <div className="wyz-page min-h-screen bg-black text-white font-sans selection:bg-white selection:text-black pb-28 md:pb-20 md:pl-[72px]">
      <SiteHeader />

      {/* Header Banner */}
      <section className="relative pt-20 md:pt-32 pb-6 sm:pb-8 px-4 sm:px-6 max-w-7xl mx-auto">
        <div className="flex items-center gap-2.5 mb-2">
          <div className="p-1.5 sm:p-2 rounded-xl bg-[var(--t-accent)]/20 border border-[var(--t-accent)]/30 text-[var(--t-accent)]">
            <Bookmark size={18} />
          </div>
          <span className="text-xs uppercase font-extrabold tracking-widest text-white/50">
            Sua Lista Pessoal
          </span>
        </div>
        <h1 className="text-3xl sm:text-4xl md:text-5xl font-black tracking-tight text-white">
          Minha Lista {activeProfile ? `• ${activeProfile.name}` : ""}
        </h1>
        <p className="text-xs sm:text-sm text-white/50 mt-1.5 sm:mt-2 max-w-xl">
          Filmes e séries que você salvou para assistir depois.
        </p>
      </section>

      {/* Saved Items Grid */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-6 sm:py-8">
        {savedItems.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-16 sm:py-20 text-center border border-white/10 rounded-2xl sm:rounded-3xl bg-neutral-950/50 p-6 sm:p-8 my-6">
            <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-full bg-white/5 flex items-center justify-center mb-4 text-white/30 border border-white/10">
              <Film size={26} />
            </div>
            <h3 className="text-lg sm:text-xl font-bold text-white mb-2">
              Sua lista está vazia
            </h3>
            <p className="text-xs sm:text-sm text-white/40 max-w-md mb-6 leading-relaxed">
              Navegue pelo catálogo e clique em &quot;Minha lista&quot; para
              salvar seus títulos favoritos aqui.
            </p>
            <button
              onClick={() => router.push("/")}
              className="px-6 py-2.5 bg-white text-black font-bold text-xs uppercase tracking-widest rounded-full hover:bg-neutral-200 transition-all shadow-lg min-h-[44px] cursor-pointer"
            >
              Explorar Catálogo
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-2 xs:grid-cols-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 gap-3 sm:gap-4 md:gap-6">
            {savedItems.map((item) => (
              <TitleCard key={`${item.mediaType}-${item.id}`} item={item} />
            ))}
          </div>
        )}
      </main>
    </div>
  );
}
