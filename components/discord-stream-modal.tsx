"use client";

import { useState, useEffect } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import {
  Loader2,
  Radio,
  Volume2,
  Server,
  Tv,
  Square,
  Play,
  Pause,
  RotateCcw,
  RotateCw,
  CheckCircle2,
  AlertCircle,
  RefreshCw,
  Search,
  ChevronRight,
  Sparkles,
  ExternalLink,
  ShieldCheck,
  Check
} from "lucide-react";
import { useRouter } from "next/navigation";
import { toast } from "@/components/ui/sonner";
import { cn } from "@/lib/utils";
import { motion, AnimatePresence } from "framer-motion";

interface DiscordGuild {
  id: string;
  name: string;
  icon: string | null;
  role?: string;
  owner?: boolean;
  botInGuild?: boolean;
  selfbotInGuild?: boolean;
}

interface DiscordVoiceChannel {
  id: string;
  name: string;
}

interface StreamState {
  isStreaming: boolean;
  guildId?: string;
  guildName?: string;
  channelId?: string;
  channelName?: string;
  title?: string;
  coverUrl?: string;
  streamUrl?: string;
  streamId?: string | number;
  currentTime?: number;
  formattedCurrentTime?: string;
  error?: string;
}

interface DiscordStreamModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  mediaTitle: string;
  posterUrl?: string;
  streamId: number | string;
  streamType?: "vod" | "series";
}

export function DiscordStreamModal({
  open,
  onOpenChange,
  mediaTitle,
  posterUrl,
  streamId,
  streamType = "vod",
}: DiscordStreamModalProps) {
  const router = useRouter();
  const [guilds, setGuilds] = useState<DiscordGuild[]>([]);
  const [channels, setChannels] = useState<DiscordVoiceChannel[]>([]);
  const [selectedGuild, setSelectedGuild] = useState<DiscordGuild | null>(null);
  const [selectedChannel, setSelectedChannel] = useState<DiscordVoiceChannel | null>(null);

  const [loadingGuilds, setLoadingGuilds] = useState(false);
  const [loadingChannels, setLoadingChannels] = useState(false);
  const [transmitting, setTransmitting] = useState(false);

  const [streamState, setStreamState] = useState<StreamState>({ isStreaming: false });
  const [searchGuild, setSearchGuild] = useState("");

  const [savedProgress, setSavedProgress] = useState<{ currentTime: number; formattedTime: string } | null>(null);
  const [useResume, setUseResume] = useState(true);

  // Clean media title
  const cleanTitle = mediaTitle
    ? mediaTitle.replace(/\s*[\(\[](DUB|LEG|DUBLADO|LEGENDADO|4K|FHD|HD|DUAL)[\)\]]/gi, "").trim()
    : "Título";

  // Fetch status, guilds, and saved playback progress
  useEffect(() => {
    if (!open) return;

    fetchStreamStatus();
    fetchGuilds();

    if (streamId) {
      fetch(`/api/discord/progress?streamId=${streamId}`)
        .then((res) => res.json())
        .then((data) => {
          if (data.progress && data.progress.currentTime > 5) {
            setSavedProgress({
              currentTime: data.progress.currentTime,
              formattedTime: data.progress.formattedTime,
            });
            setUseResume(true);
          } else {
            setSavedProgress(null);
            setUseResume(false);
          }
        })
        .catch(() => setSavedProgress(null));
    }
  }, [open, streamId]);

  const fetchStreamStatus = async () => {
    try {
      const res = await fetch("/api/discord/stream");
      if (res.ok) {
        const data = await res.json();
        setStreamState(data);
      }
    } catch (e) {
      console.error("Erro ao buscar status do Discord Stream:", e);
    }
  };

  const fetchGuilds = async () => {
    setLoadingGuilds(true);
    try {
      const res = await fetch("/api/discord/guilds");
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Erro ao carregar servidores");
      }
      setGuilds(data.guilds || []);
    } catch (err: any) {
      toast.error(err.message || "Não foi possível carregar os servidores do Discord");
    } finally {
      setLoadingGuilds(false);
    }
  };

  const handleSelectGuild = async (guild: DiscordGuild) => {
    setSelectedGuild(guild);
    setSelectedChannel(null);
    setLoadingChannels(true);
    try {
      const res = await fetch(`/api/discord/channels?guildId=${guild.id}`);
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Erro ao carregar canais");
      }
      setChannels(data.channels || []);
    } catch (err: any) {
      toast.error(err.message || "Erro ao carregar os canais de voz do servidor");
    } finally {
      setLoadingChannels(false);
    }
  };

  const handleStartStream = async () => {
    if (!selectedGuild || !selectedChannel) {
      toast.error("Selecione um servidor e um canal de voz");
      return;
    }

    setTransmitting(true);
    try {
      const res = await fetch("/api/discord/stream", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "start",
          guildId: selectedGuild.id,
          channelId: selectedChannel.id,
          streamId,
          streamType,
          title: cleanTitle,
          coverUrl: posterUrl,
          startTime: useResume && savedProgress ? savedProgress.currentTime : 0,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Falha ao iniciar transmissão");
      }

      setStreamState(data.status || { isStreaming: true });
      toast.success(`Transmissão iniciada com sucesso em ${selectedChannel.name}!`);
    } catch (err: any) {
      toast.error(err.message || "Erro ao iniciar a transmissão");
    } finally {
      setTransmitting(false);
    }
  };

  const handleStopStream = async () => {
    setTransmitting(true);
    try {
      const res = await fetch("/api/discord/stream", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "stop" }),
      });
      const data = await res.json();
      setStreamState(data.status || { isStreaming: false });
      toast.info("Transmissão no Discord encerrada e bot saiu da call.");
    } catch (err: any) {
      toast.error("Erro ao encerrar a transmissão");
    } finally {
      setTransmitting(false);
    }
  };

  // Filtrar APENAS os servidores onde tanto o BOT principal quanto o SELFBOT estão presentes!
  const readyGuilds = guilds.filter(
    (g) => g.botInGuild === true && g.selfbotInGuild === true
  );

  const filteredGuilds = readyGuilds.filter((g) =>
    g.name.toLowerCase().includes(searchGuild.toLowerCase())
  );

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-2xl bg-[var(--t-surface)]/95 text-white border border-white/10 backdrop-blur-3xl shadow-[0_0_80px_rgba(0,0,0,0.85)] p-0 overflow-hidden rounded-3xl">
        {/* Header Visual com Estilo inspirado em Gêneros & WyzFlix */}
        <div className="relative p-6 bg-gradient-to-br from-[var(--t-surface)]/90 via-[var(--t-surface)] to-[var(--t-surface)] border-b border-white/10 overflow-hidden">
          {/* Background Glow */}
          <div className="absolute -top-12 -right-12 size-48 bg-[var(--t-accent)]/20 rounded-full blur-3xl pointer-events-none" />
          <div className="absolute -bottom-12 -left-12 size-48 bg-[var(--t-accent)]/20 rounded-full blur-3xl pointer-events-none" />

          <div className="relative z-10 flex items-start gap-4">
            {/* Movie Poster Preview Thumbnail */}
            {posterUrl ? (
              <img
                src={posterUrl}
                alt={cleanTitle}
                className="size-16 sm:size-20 rounded-2xl object-cover border border-white/15 shadow-xl shrink-0"
              />
            ) : (
              <div className="size-16 sm:size-20 rounded-2xl bg-gradient-to-br from-[var(--t-accent)] to-[var(--t-secondary)] border border-white/15 flex items-center justify-center text-white font-black text-2xl shadow-xl shrink-0">
                {cleanTitle.charAt(0).toUpperCase()}
              </div>
            )}

            <div className="space-y-1.5 min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <span className="px-2.5 py-0.5 rounded-full bg-[var(--t-accent)]/20 border border-[var(--t-accent)]/40 text-[var(--t-accent)] font-black text-[9px] uppercase tracking-widest flex items-center gap-1.5 shadow-sm">
                  <Radio className="size-3 animate-pulse" />
                  <span>TRANSMISSÃO DISCORD</span>
                </span>
                <span className="px-2 py-0.5 rounded-full bg-white/5 border border-white/10 text-neutral-400 font-extrabold text-[9px] uppercase tracking-wider">
                  1080P · 60 FPS
                </span>
              </div>

              <h2 className="text-xl sm:text-2xl font-black text-white tracking-tight truncate">
                {cleanTitle}
              </h2>

              <p className="text-xs text-neutral-400 font-medium leading-relaxed">
                Transmita em alta resolução diretamente para o canal de voz do seu servidor com painel interativo.
              </p>
            </div>
          </div>
        </div>

        {/* Live Active Stream Banner */}
        {streamState.isStreaming && (
          <div className="mx-6 mt-5 p-4 rounded-2xl bg-gradient-to-r from-emerald-950/40 via-neutral-900/60 to-emerald-950/20 border border-emerald-500/30 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 shadow-lg">
            <div className="flex items-center space-x-3 min-w-0">
              <span className="relative flex h-3 w-3 shrink-0">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                <span className="relative inline-flex rounded-full h-3 w-3 bg-emerald-500"></span>
              </span>
              <div className="min-w-0">
                <p className="text-[10px] font-black text-emerald-400 uppercase tracking-widest">
                  TRANSMISSÃO ATIVA AGORA
                </p>
                <p className="text-xs font-bold text-white truncate">
                  {streamState.title} &bull;{" "}
                  <span className="text-neutral-400 font-normal">
                    {streamState.guildName} / #{streamState.channelName}
                  </span>
                </p>
                <p className="text-[10px] text-neutral-400 mt-0.5">
                  ⏱️ Tempo atual: <span className="font-mono text-emerald-300 font-bold">{streamState.formattedCurrentTime || "00:00"}</span> · Botões ativos no chat da call
                </p>
              </div>
            </div>

            <button
              onClick={handleStopStream}
              disabled={transmitting}
              className="px-4 py-2 rounded-xl bg-red-600/90 hover:bg-red-500 text-white text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer shadow-lg shadow-red-600/20 shrink-0 self-end sm:self-auto"
            >
              {transmitting ? (
                <Loader2 className="size-3.5 animate-spin" />
              ) : (
                <Square className="size-3.5 fill-white" />
              )}
              <span>Parar Transmissão</span>
            </button>
          </div>
        )}

        {/* Main Content Area */}
        <div className="p-6 space-y-5 max-h-[60vh] overflow-y-auto custom-scrollbar">

          {/* Minutagem Salva / Retomar */}
          {savedProgress && (
            <div className="p-4 rounded-2xl bg-neutral-900/60 border border-white/10 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 shadow-inner">
              <div className="flex items-center gap-3">
                <div className="size-9 rounded-xl bg-[var(--t-accent)]/20 border border-[var(--t-accent)]/30 flex items-center justify-center text-[var(--t-accent)] shrink-0">
                  <Play className="size-4 fill-current" />
                </div>
                <div>
                  <p className="text-xs font-bold text-white">Retomar reprodução salva</p>
                  <p className="text-[11px] text-neutral-400">
                    Última minutagem: <span className="font-mono font-bold text-[var(--t-accent)]">{savedProgress.formattedTime}</span>
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 w-full sm:w-auto">
                <button
                  type="button"
                  onClick={() => setUseResume(true)}
                  className={cn(
                    "flex-1 sm:flex-none px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer",
                    useResume
                      ? "bg-[var(--t-accent)] text-white shadow-md shadow-[var(--t-accent)]/25"
                      : "bg-white/5 text-neutral-400 hover:text-white"
                  )}
                >
                  Continuar ({savedProgress.formattedTime})
                </button>
                <button
                  type="button"
                  onClick={() => setUseResume(false)}
                  className={cn(
                    "flex-1 sm:flex-none px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer",
                    !useResume
                      ? "bg-white/15 text-white"
                      : "bg-white/5 text-neutral-400 hover:text-white"
                  )}
                >
                  Do Início
                </button>
              </div>
            </div>
          )}

          {/* Etapa 1: Escolha do Servidor (Filtrado: Bot e Self-bot no servidor) */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <label className="text-[10px] font-mono font-bold tracking-widest text-neutral-400 uppercase flex items-center gap-2">
                <Server className="size-3.5 text-[var(--t-accent)]" />
                <span>1. SERVIDORES PRONTOS ({filteredGuilds.length})</span>
              </label>
              <button
                onClick={fetchGuilds}
                disabled={loadingGuilds}
                className="text-xs text-neutral-400 hover:text-white flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <RefreshCw className={cn("size-3", loadingGuilds && "animate-spin")} />
                <span>Atualizar</span>
              </button>
            </div>

            {loadingGuilds ? (
              <div className="py-8 text-center text-neutral-400 flex flex-col items-center justify-center gap-2">
                <Loader2 className="size-6 animate-spin text-[var(--t-accent)]" />
                <span className="text-xs">Buscando servidores disponíveis...</span>
              </div>
            ) : readyGuilds.length === 0 ? (
              /* Nenhum servidor com Bot + Selfbot prontos */
              <div className="p-6 rounded-2xl bg-neutral-900/40 border border-amber-500/20 text-center space-y-3">
                <AlertCircle className="size-8 text-amber-400 mx-auto" />
                <div className="space-y-1">
                  <h4 className="text-sm font-bold text-white">Nenhum servidor pronto para transmitir</h4>
                  <p className="text-xs text-neutral-400 max-w-md mx-auto leading-relaxed">
                    Para transmitir, o bot principal e a conta de transmissão (self-bot) precisam estar no mesmo servidor.
                  </p>
                </div>
                <button
                  onClick={() => {
                    onOpenChange(false);
                    router.push("/configuracoes?tab=discord");
                  }}
                  className="px-4 py-2 rounded-full bg-[var(--t-accent)] hover:bg-[var(--t-accent)] text-white text-xs font-bold tracking-wider transition-all inline-flex items-center gap-2 cursor-pointer shadow-lg shadow-[var(--t-accent)]/20"
                >
                  <span>Configurar Servidores no Discord</span>
                  <ExternalLink className="size-3.5" />
                </button>
              </div>
            ) : (
              <>
                {readyGuilds.length > 4 && (
                  <div className="relative">
                    <Search className="absolute left-3.5 top-3 size-4 text-neutral-500" />
                    <input
                      type="text"
                      placeholder="Pesquisar servidor pronto..."
                      value={searchGuild}
                      onChange={(e) => setSearchGuild(e.target.value)}
                      className="w-full pl-10 pr-4 py-2.5 bg-neutral-900/80 border border-white/10 rounded-xl text-xs text-white placeholder-neutral-500 focus:outline-none focus:border-[var(--t-accent)] transition-colors"
                    />
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-48 overflow-y-auto pr-1 custom-scrollbar">
                  {filteredGuilds.map((guild) => {
                    const isSelected = selectedGuild?.id === guild.id;
                    return (
                      <div
                        key={guild.id}
                        onClick={() => handleSelectGuild(guild)}
                        className={cn(
                          "p-3 rounded-2xl border text-left transition-all cursor-pointer flex items-center justify-between group",
                          isSelected
                            ? "bg-[var(--t-accent)]/20 border-[var(--t-accent)] text-white shadow-lg shadow-[var(--t-accent)]/15"
                            : "bg-neutral-950/60 hover:bg-neutral-900/80 border-white/10 text-neutral-300 hover:text-white"
                        )}
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          {guild.icon ? (
                            <img
                              src={guild.icon}
                              alt={guild.name}
                              className="size-10 rounded-xl object-cover border border-white/10 shadow-sm shrink-0"
                            />
                          ) : (
                            <div className="size-10 rounded-xl bg-gradient-to-br from-[var(--t-accent)] to-[var(--t-secondary)] border border-white/10 flex items-center justify-center font-black text-sm text-white shrink-0">
                              {guild.name.charAt(0).toUpperCase()}
                            </div>
                          )}
                          <div className="min-w-0">
                            <p className="text-xs font-bold truncate text-white">
                              {guild.name}
                            </p>
                            <div className="flex items-center gap-1.5 mt-0.5">
                              <span className="text-[9px] font-extrabold uppercase px-1.5 py-0.2 rounded bg-white/10 text-neutral-400">
                                {guild.role || "ADMIN"}
                              </span>
                              <span className="text-[9px] font-bold text-emerald-400 flex items-center gap-1">
                                <span className="size-1.5 rounded-full bg-emerald-400 animate-pulse" />
                                Pronto
                              </span>
                            </div>
                          </div>
                        </div>

                        {isSelected && (
                          <div className="size-6 rounded-full bg-[var(--t-accent)] flex items-center justify-center text-white shrink-0 ml-2">
                            <Check className="size-3.5 stroke-[3]" />
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </>
            )}
          </div>

          {/* Etapa 2: Seleção do Canal de Voz */}
          {selectedGuild && (
            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              className="space-y-3 pt-3 border-t border-white/10"
            >
              <label className="text-[10px] font-mono font-bold tracking-widest text-neutral-400 uppercase flex items-center gap-2">
                <Volume2 className="size-3.5 text-emerald-400" />
                <span>2. CANAL DE VOZ ({selectedGuild.name.toUpperCase()})</span>
              </label>

              {loadingChannels ? (
                <div className="py-6 text-center text-neutral-400 flex flex-col items-center justify-center gap-2">
                  <Loader2 className="size-5 animate-spin text-emerald-400" />
                  <span className="text-xs">Carregando canais de voz...</span>
                </div>
              ) : channels.length === 0 ? (
                <div className="p-4 rounded-2xl bg-neutral-900/40 border border-white/10 text-center text-xs text-neutral-400">
                  Nenhum canal de voz detectado neste servidor.
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-40 overflow-y-auto pr-1 custom-scrollbar">
                  {channels.map((channel) => {
                    const isSelected = selectedChannel?.id === channel.id;
                    return (
                      <button
                        key={channel.id}
                        type="button"
                        onClick={() => setSelectedChannel(channel)}
                        className={cn(
                          "flex items-center space-x-3 p-3 rounded-2xl border text-left transition-all cursor-pointer",
                          isSelected
                            ? "bg-emerald-950/40 border-emerald-500 text-white shadow-lg shadow-emerald-950/30"
                            : "bg-neutral-950/60 hover:bg-neutral-900/80 border-white/10 text-neutral-300 hover:text-white"
                        )}
                      >
                        <Volume2 className={cn("size-4 shrink-0", isSelected ? "text-emerald-400" : "text-neutral-500")} />
                        <span className="text-xs font-bold truncate flex-1">{channel.name}</span>
                        {isSelected && <CheckCircle2 className="size-4 text-emerald-400 shrink-0" />}
                      </button>
                    );
                  })}
                </div>
              )}
            </motion.div>
          )}

          {/* Botão de Controle do Discord Informativo */}
          {selectedGuild && selectedChannel && (
            <div className="p-3.5 rounded-2xl bg-[var(--t-accent)]/10 border border-[var(--t-accent)]/25 text-xs text-neutral-300 flex items-start gap-3">
              <Sparkles className="size-4 text-[var(--t-accent)] shrink-0 mt-0.5" />
              <p className="leading-relaxed text-[11.5px]">
                Ao iniciar, o <strong>Self-bot</strong> entrará no canal <strong className="text-white">🔊 {selectedChannel.name}</strong> e transmitirá o vídeo. O <strong>Bot oficial</strong> postará o painel de controle interativo (retroceder 10s, pausar, avançar 10s e parar) diretamente no chat do canal!
              </p>
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className="p-5 bg-neutral-950/90 border-t border-white/10 flex items-center justify-between gap-4">
          <button
            onClick={() => onOpenChange(false)}
            className="px-5 py-2.5 rounded-full text-xs font-bold text-neutral-400 hover:text-white transition-colors cursor-pointer"
          >
            Cancelar
          </button>

          <button
            onClick={handleStartStream}
            disabled={!selectedGuild || !selectedChannel || transmitting}
            className={cn(
              "px-7 py-3 rounded-full font-black text-xs uppercase tracking-wider transition-all flex items-center gap-2.5 shadow-xl",
              selectedGuild && selectedChannel && !transmitting
                ? "bg-[var(--t-accent)] hover:bg-[var(--t-accent)] text-white shadow-[var(--t-accent)]/30 cursor-pointer active:scale-95"
                : "bg-neutral-900 text-neutral-600 cursor-not-allowed border border-white/5"
            )}
          >
            {transmitting ? (
              <>
                <Loader2 className="size-4 animate-spin text-white" />
                <span>Iniciando Transmissão...</span>
              </>
            ) : (
              <>
                <Tv className="size-4" />
                <span>Iniciar Transmissão</span>
              </>
            )}
          </button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
