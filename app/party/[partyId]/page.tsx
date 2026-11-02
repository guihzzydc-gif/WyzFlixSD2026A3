"use client";

import { useQuery } from "@tanstack/react-query";
import { useState, useEffect } from "react";
import { useParams, useRouter } from "next/navigation";
import { useAuth } from "@/hooks/use-auth";
import { PlayerModal } from "@/components/player-modal";
import { SiteHeader } from "@/components/site-header";
import { Loader2, AlertCircle, ArrowLeft, Users, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { getSeasonEpisodes, getTitleDetail } from "@/lib/kingplus.functions";

export default function PartyPage() {
  const params = useParams();
  const router = useRouter();
  const partyId = params?.["partyId"] as string;

  const { user, loading: authLoading, activeProfile } = useAuth();
  const [playerOpen, setPlayerOpen] = useState(true);
  const [currentEpisodeId, setCurrentEpisodeId] = useState<number | null>(null);
  const [currentSeason, setCurrentSeason] = useState<number>(1);
  const [activeStreamUrl, setActiveStreamUrl] = useState<string | null>(null);

  // Authentication check
  useEffect(() => {
    if (!authLoading) {
      if (!user) {
        router.push(`/auth?redirect=/party/${partyId}`);
      } else if (!user.activeProfileId) {
        router.push(`/profiles?redirect=/party/${partyId}`);
      }
    }
  }, [user, authLoading, router, partyId]);

  // Fetch party state
  const { data, isLoading, error } = useQuery({
    queryKey: ["watch-party", partyId, activeProfile?.id],
    queryFn: async () => {
      const discord = activeProfile?.discord || user?.discord;
      const avatarUrl = discord?.avatar && discord.id
        ? (discord.avatar.startsWith("http") ? discord.avatar : `https://cdn.discordapp.com/avatars/${discord.id}/${discord.avatar}.png`)
        : activeProfile?.avatarUrl || "/avatars/avatar-1.png";
      const q = `profileId=${encodeURIComponent(activeProfile?.id || "")}&profileName=${encodeURIComponent(activeProfile?.name || user?.name || "Convidado")}&avatarUrl=${encodeURIComponent(avatarUrl)}`;
      const res = await fetch(`/api/party/${partyId}?${q}`);
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || "Watch Party não encontrada");
      }
      return json.party;
    },
    enabled: Boolean(user && user.activeProfileId && partyId),
    retry: 1,
  });

  const isSeries = data?.contentType === "series";

  // Fetch complete title details (streams, seasons, metadata)
  const detailQuery = useQuery({
    queryKey: ["party-title-detail", data?.contentType, data?.contentId],
    queryFn: () =>
      getTitleDetail({
        data: {
          mediaType: isSeries ? "tv" : "movie",
          id: Number(data?.contentId),
        },
      }),
    enabled: Boolean(data && data.contentId),
    staleTime: 10 * 60 * 1000,
  });

  // Series episodes query if applicable
  const episodesQuery = useQuery({
    queryKey: ["party-season-episodes", data?.contentId, currentSeason],
    queryFn: () =>
      getSeasonEpisodes({
        data: {
          id: Number(data?.contentId),
          seasonNumber: currentSeason,
        },
      }),
    enabled: Boolean(data && isSeries && data.contentId),
  });

  useEffect(() => {
    if (data) {
      const epId = data.currentEpisodeId || (isSeries ? data.streamId : null);
      setCurrentEpisodeId(epId ? Number(epId) : null);
      if (data.seasonNumber) setCurrentSeason(data.seasonNumber);

      const availableStreams = detailQuery.data?.streams || [];
      let targetStreamId = epId || data.streamId;
      if (!isSeries && !targetStreamId && availableStreams.length > 0 && availableStreams[0]?.id) {
        targetStreamId = availableStreams[0].id;
      }

      const sType = isSeries ? "series" : "vod";
      setActiveStreamUrl(`/api/video/${targetStreamId}?type=${sType}&partyId=${partyId}`);
    }
  }, [data, detailQuery.data, isSeries, partyId]);

  const handleSelectEpisode = (epId: number) => {
    setCurrentEpisodeId(epId);
    setActiveStreamUrl(`/api/video/${epId}?type=series&partyId=${partyId}`);
  };

  if (authLoading || (!user && !error)) {
    return (
      <div className="min-h-screen bg-[var(--t-bg)] flex flex-col items-center justify-center gap-4 text-white">
        <Loader2 className="animate-spin size-8 text-[var(--t-accent)]" />
        <p className="text-xs text-white/50 animate-pulse">Carregando perfil...</p>
      </div>
    );
  }

  if (isLoading) {
    return (
      <div className="min-h-screen bg-[var(--t-bg)] flex flex-col items-center justify-center gap-4 text-white">
        <div className="size-14 rounded-2xl bg-gradient-to-tr from-[var(--t-accent)] to-[var(--t-accent)] flex items-center justify-center shadow-xl shadow-[var(--t-accent)]/30">
          <Users className="size-7 text-white animate-pulse" />
        </div>
        <div className="text-center space-y-1">
          <h2 className="text-base font-bold text-white flex items-center justify-center gap-2">
            Conectando à Watch Party
            <Sparkles size={14} className="text-[var(--t-accent)] animate-spin" />
          </h2>
          <p className="text-xs text-white/50">Sincronizando com o Host...</p>
        </div>
        <Loader2 className="animate-spin size-5 text-[var(--t-accent)] mt-2" />
      </div>
    );
  }

  if (error || !data || data.status === "closed") {
    return (
      <div className="min-h-screen bg-[var(--t-bg)] text-white flex flex-col">
        <SiteHeader />
        <div className="flex-1 flex flex-col items-center justify-center p-6 text-center">
          <div className="max-w-md w-full p-8 rounded-3xl bg-[var(--t-surface)]/90 border border-white/10 shadow-2xl backdrop-blur-xl flex flex-col items-center gap-4">
            <div className="size-16 rounded-2xl bg-red-500/10 border border-red-500/20 flex items-center justify-center text-red-400">
              <AlertCircle size={32} />
            </div>

            <div className="space-y-1.5">
              <h2 className="text-lg font-bold text-white tracking-tight">
                Watch Party Indisponível
              </h2>
              <p className="text-xs text-white/60 leading-relaxed">
                Esta sessão foi encerrada pelo proprietário, expirou por inatividade ou o link é inválido.
              </p>
            </div>

            <div className="pt-2 flex flex-col sm:flex-row gap-3 w-full">
              <button
                onClick={() => router.push("/")}
                className="flex-1 h-11 rounded-xl bg-white text-black hover:bg-white/90 text-xs font-bold transition-all flex items-center justify-center gap-2 cursor-pointer shadow-lg active:scale-98"
              >
                <ArrowLeft size={16} />
                <span>Ir para o Catálogo</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const epList = episodesQuery.data || [];
  const currentEpObj = epList.find((e) => e.id === currentEpisodeId) || epList[0];
  const currentIndex = currentEpObj ? epList.findIndex((e) => e.id === currentEpObj.id) : -1;
  const nextEpInSeason = currentIndex !== -1 && currentIndex + 1 < epList.length ? epList[currentIndex + 1] : null;

  const currentSeasonIndex = detailQuery.data?.seasons?.findIndex((s) => s.seasonNumber === currentSeason) ?? -1;
  const hasNextSeason = currentSeasonIndex !== -1 && currentSeasonIndex + 1 < (detailQuery.data?.seasons?.length || 0);
  const nextSeasonObj = hasNextSeason ? detailQuery.data?.seasons?.[currentSeasonIndex + 1] : null;

  const hasNextEpisode = Boolean(nextEpInSeason || hasNextSeason);
  const nextEpisodeLabel = nextEpInSeason
    ? `E${String(nextEpInSeason.episodeNumber).padStart(2, "0")}`
    : nextSeasonObj
      ? `T${String(nextSeasonObj.seasonNumber).padStart(2, "0")}E01`
      : undefined;

  const handleNextEpisode = nextEpInSeason
    ? () => handleSelectEpisode(nextEpInSeason.id)
    : nextSeasonObj
      ? () => {
          setCurrentSeason(nextSeasonObj.seasonNumber);
          toast.success(`Iniciando Temporada ${nextSeasonObj.seasonNumber}...`);
        }
      : undefined;

  const displayTitle = isSeries && currentEpObj
    ? `${data.seriesTitle || data.title} - T${currentSeason} E${String(currentEpObj.episodeNumber).padStart(2, "0")}: ${currentEpObj.name}`
    : data.title;

  return (
    <div className="min-h-screen bg-[var(--t-bg)]">
      <PlayerModal
        open={playerOpen}
        onOpenChange={(openState) => {
          setPlayerOpen(openState);
          if (!openState) {
            router.push("/");
          }
        }}
        title={displayTitle}
        seriesTitle={isSeries ? (data.seriesTitle || undefined) : undefined}
        streamUrl={activeStreamUrl}
        loading={isLoading || detailQuery.isLoading}
        streams={detailQuery.data?.streams || []}
        streamType={isSeries ? "series" : "vod"}
        mediaType={isSeries ? "tv" : "movie"}
        posterPath={data.posterPath || detailQuery.data?.posterPath || null}
        backdropPath={data.backdropPath || detailQuery.data?.backdropPath || null}
        seasonNumber={isSeries ? currentSeason : undefined}
        episodeNumber={isSeries ? (currentEpObj?.episodeNumber ?? data.episodeNumber) : undefined}
        episodeName={isSeries ? (currentEpObj?.name ?? data.episodeName) : undefined}
        currentEpisodeId={isSeries ? (currentEpisodeId || (epList[0]?.id ?? null)) : null}
        hasNextEpisode={isSeries ? hasNextEpisode : false}
        nextEpisodeLabel={isSeries ? nextEpisodeLabel : undefined}
        onNextEpisode={isSeries ? handleNextEpisode : undefined}
        initialPartyId={partyId}
        initialResumeTime={data?.currentTime || 0}
        mediaUrl={`/titulo/${isSeries ? "tv" : "movie"}/${data.contentId}`}
        progressKey={`wyz_progress_${activeProfile?.id || "default"}_${isSeries ? "tv" : "movie"}_${data.contentId}`}
        seasons={isSeries ? detailQuery.data?.seasons : undefined}
        currentSeason={currentSeason}
        onSelectSeason={(s) => setCurrentSeason(s)}
        episodes={isSeries ? episodesQuery.data : undefined}
        onSelectEpisode={handleSelectEpisode}
      />
    </div>
  );
}
