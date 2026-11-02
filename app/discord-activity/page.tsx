"use client";

import React, { useEffect, useState } from "react";
import { useDiscordActivity } from "@/contexts/discord-activity-context";
import { useAuth } from "@/hooks/use-auth";
import { Play, Users, Film, Tv, Sparkles, Radio, Loader2, ArrowRight, ShieldCheck, Flame } from "lucide-react";
import Link from "next/link";
import Image from "next/image";

export default function DiscordActivityPage() {
  const {
    isDiscordActivity,
    isReady,
    isLoading: isDiscordLoading,
    error: discordError,
    discordUser,
    channelId,
    guildId,
    participants,
    openExternalLink,
  } = useDiscordActivity();

  const { user, loading: isAuthLoading } = useAuth();
  const [activeTab, setActiveTab] = useState<"destaques" | "filmes" | "series">("destaques");

  return (
    <div className="min-h-screen bg-[var(--t-surface)] text-white flex flex-col">
      {/* Hero Header no Discord */}
      <div className="relative overflow-hidden border-b border-white/10 bg-gradient-to-b from-[var(--t-accent)]/20 via-[var(--t-surface)] to-[var(--t-surface)] px-4 py-8 sm:px-8">
        <div className="max-w-5xl mx-auto flex flex-col md:flex-row items-center justify-between gap-6">
          <div className="space-y-3 text-center md:text-left">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[var(--t-accent)]/20 border border-[var(--t-accent)]/40 text-[var(--t-accent)] text-xs font-semibold">
              <Radio className="w-3.5 h-3.5 animate-pulse" />
              <span>Discord Embedded App</span>
            </div>

            <h1 className="text-2xl sm:text-4xl font-extrabold tracking-tight">
              WyzFlix no <span className="text-[var(--t-accent)]">Discord</span>
            </h1>

            <p className="text-sm text-zinc-400 max-w-md">
              Assista a filmes, séries e animes em sincronia diretamente na sua chamada de voz do Discord!
            </p>

            {/* Status do Usuário no Discord */}
            {discordUser ? (
              <div className="flex items-center gap-3 bg-black/40 border border-white/10 rounded-xl p-2.5 max-w-sm">
                <img
                  src={
                    discordUser.avatar
                      ? `https://cdn.discordapp.com/avatars/${discordUser.id}/${discordUser.avatar}.png`
                      : "https://cdn.discordapp.com/embed/avatars/0.png"
                  }
                  alt={discordUser.username}
                  className="w-10 h-10 rounded-full border-2 border-[var(--t-accent)]"
                />
                <div className="text-left leading-tight">
                  <div className="font-semibold text-sm text-white">
                    {discordUser.globalName || discordUser.username}
                  </div>
                  <div className="text-xs text-zinc-400 flex items-center gap-1">
                    <ShieldCheck className="w-3 h-3 text-emerald-400" />
                    <span>Conectado com sucesso</span>
                  </div>
                </div>
              </div>
            ) : isDiscordLoading || isAuthLoading ? (
              <div className="flex items-center gap-2 text-zinc-400 text-sm">
                <Loader2 className="w-4 h-4 animate-spin text-[var(--t-accent)]" />
                <span>Autenticando com o Discord...</span>
              </div>
            ) : null}
          </div>

          {/* Card de Participantes no Canal de Voz */}
          <div className="w-full md:w-auto bg-[var(--t-raised)]/90 border border-white/10 rounded-2xl p-5 shadow-2xl backdrop-blur-md min-w-[280px]">
            <div className="flex items-center justify-between pb-3 border-b border-white/5 mb-3">
              <div className="flex items-center gap-2 text-sm font-semibold text-zinc-200">
                <Users className="w-4 h-4 text-[var(--t-accent)]" />
                <span>Na Chamada de Voz</span>
              </div>
              <span className="text-xs bg-[var(--t-accent)]/20 text-[var(--t-accent)] px-2 py-0.5 rounded-full font-bold">
                {participants.length} online
              </span>
            </div>

            {participants.length === 0 ? (
              <p className="text-xs text-zinc-400 py-2 text-center">
                Inicie a atividade em um canal de voz para convidar seus amigos!
              </p>
            ) : (
              <div className="space-y-2 max-h-40 overflow-y-auto pr-1">
                {participants.map((participant) => (
                  <div
                    key={participant.id}
                    className="flex items-center gap-2.5 p-1.5 rounded-lg bg-white/5"
                  >
                    <img
                      src={participant.avatarUrl || "https://cdn.discordapp.com/embed/avatars/0.png"}
                      alt={participant.username}
                      className="w-7 h-7 rounded-full border border-white/20"
                    />
                    <span className="text-xs font-medium text-zinc-200 truncate">
                      {participant.globalName || participant.username}
                    </span>
                  </div>
                ))}
              </div>
            )}

            <div className="mt-4 pt-3 border-t border-white/5">
              <Link
                href="/"
                className="w-full flex items-center justify-center gap-2 bg-[var(--t-accent)] hover:bg-[var(--t-accent)] text-white py-2 px-4 rounded-xl text-xs font-semibold transition-all shadow-lg shadow-[var(--t-accent)]/30 active:scale-95"
              >
                <Play className="w-3.5 h-3.5 fill-current" />
                <span>Navegar no Catálogo</span>
              </Link>
            </div>
          </div>
        </div>
      </div>

      {/* Conteúdo Principal / Acesso Rápido */}
      <div className="max-w-5xl mx-auto w-full px-4 py-8 space-y-8 flex-1">
        {discordError && (
          <div className="bg-rose-500/10 border border-rose-500/30 rounded-xl p-4 text-rose-300 text-xs">
            <div className="font-semibold text-sm mb-1">Aviso da Discord Activity</div>
            {discordError}
          </div>
        )}

        {/* Seção de Recursos da Activity */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="bg-[var(--t-surface)] border border-white/10 rounded-xl p-4 space-y-2 hover:border-[var(--t-accent)]/50 transition-all">
            <div className="w-8 h-8 rounded-lg bg-[var(--t-accent)]/20 flex items-center justify-center text-[var(--t-accent)]">
              <Flame className="w-4 h-4" />
            </div>
            <div className="font-semibold text-sm">Watch Together Nativo</div>
            <div className="text-xs text-zinc-400">
              Reprodução sincronizada para todos no canal de voz. Pause, dê play ou pule e todos assistem juntos.
            </div>
          </div>

          <div className="bg-[var(--t-surface)] border border-white/10 rounded-xl p-4 space-y-2 hover:border-[var(--t-accent)]/50 transition-all">
            <div className="w-8 h-8 rounded-lg bg-pink-500/20 flex items-center justify-center text-pink-400">
              <Film className="w-4 h-4" />
            </div>
            <div className="font-semibold text-sm">Catálogo Completo</div>
            <div className="text-xs text-zinc-400">
              Milhares de filmes, séries e animes dublados e legendados em alta qualidade diretamente no Discord.
            </div>
          </div>

          <div className="bg-[var(--t-surface)] border border-white/10 rounded-xl p-4 space-y-2 hover:border-[var(--t-accent)]/50 transition-all">
            <div className="w-8 h-8 rounded-lg bg-emerald-500/20 flex items-center justify-center text-emerald-400">
              <Sparkles className="w-4 h-4" />
            </div>
            <div className="font-semibold text-sm">Sem Instalação</div>
            <div className="text-xs text-zinc-400">
              Funciona direto pelo Discord no Windows, Mac, Linux, Web e aplicativos móveis.
            </div>
          </div>
        </div>

        {/* Links Rápidos */}
        <div className="flex flex-wrap items-center justify-center gap-3 pt-4">
          <Link
            href="/"
            className="flex items-center gap-2 bg-[var(--t-accent)] hover:bg-[#911336] text-white px-5 py-2.5 rounded-xl text-sm font-semibold transition-all shadow-lg active:scale-95"
          >
            <Play className="w-4 h-4 fill-current" />
            <span>Abrir Início do WyzFlix</span>
          </Link>

          <Link
            href="/filmes"
            className="flex items-center gap-2 bg-white/10 hover:bg-white/20 text-white px-4 py-2.5 rounded-xl text-sm font-medium transition-all"
          >
            <Film className="w-4 h-4" />
            <span>Filmes</span>
          </Link>

          <Link
            href="/series"
            className="flex items-center gap-2 bg-white/10 hover:bg-white/20 text-white px-4 py-2.5 rounded-xl text-sm font-medium transition-all"
          >
            <Tv className="w-4 h-4" />
            <span>Séries</span>
          </Link>
        </div>
      </div>
    </div>
  );
}
