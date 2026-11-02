"use client";

import React, { useState } from "react";
import { useDiscordActivity } from "@/contexts/discord-activity-context";
import { Users, Tv, Radio, Sparkles, ExternalLink, PictureInPicture } from "lucide-react";
import Image from "next/image";

export function DiscordActivityBar() {
  const {
    isDiscordActivity,
    isReady,
    discordUser,
    participants,
    setActivityPip,
    openExternalLink,
  } = useDiscordActivity();

  const [isPipActive, setIsPipActive] = useState(false);

  if (!isDiscordActivity) return null;

  const handleTogglePip = async () => {
    const nextState = !isPipActive;
    setIsPipActive(nextState);
    await setActivityPip(nextState);
  };

  return (
    <aside
      aria-label="Controles da Atividade do Discord"
      className="sticky top-0 z-40 w-full bg-gradient-to-r from-[var(--t-accent)]/20 via-[var(--t-raised)]/90 to-[var(--t-accent)]/20 backdrop-blur-md border-b border-[var(--t-accent)]/30 px-3 py-1.5 text-xs text-white flex items-center justify-between shadow-lg"
    >
      {/* Lado Esquerdo: Identidade Discord e Status */}
      <div className="flex items-center gap-2.5 min-w-0">
        <div className="flex items-center gap-1.5 bg-[var(--t-accent)] text-white px-2 py-0.5 rounded-full font-semibold text-[11px] shrink-0 shadow-sm animate-pulse">
          <Radio className="w-3 h-3" />
          <span>Discord Activity</span>
        </div>

        {discordUser && (
          <div className="flex items-center gap-1.5 truncate text-zinc-300">
            {discordUser.avatar && (
              <img
                src={
                  discordUser.avatar.startsWith("http")
                    ? discordUser.avatar
                    : `https://cdn.discordapp.com/avatars/${discordUser.id}/${discordUser.avatar}.png`
                }
                alt={discordUser.username}
                className="w-4 h-4 rounded-full border border-[var(--t-accent)]/50"
              />
            )}
            <span className="font-medium text-white truncate max-w-[120px]">
              {discordUser.globalName || discordUser.username}
            </span>
          </div>
        )}
      </div>

      {/* Centro / Direita: Participantes da Chamada de Voz */}
      <div className="flex items-center gap-3">
        {participants.length > 0 && (
          <div className="flex items-center gap-1.5 bg-black/40 border border-white/10 px-2 py-0.5 rounded-full">
            <Users className="w-3 h-3 text-[var(--t-accent)]" />
            <span className="text-zinc-300 font-medium">
              {participants.length} na chamada
            </span>
            <div className="flex -space-x-1.5 overflow-hidden ml-1">
              {participants.slice(0, 4).map((p) => (
                <img
                  key={p.id}
                  src={p.avatarUrl || "https://cdn.discordapp.com/embed/avatars/0.png"}
                  alt={p.username}
                  title={p.globalName || p.username}
                  className="inline-block h-4 w-4 rounded-full ring-1 ring-black object-cover"
                />
              ))}
            </div>
          </div>
        )}

        {/* Botão Picture in Picture no Discord */}
        <button
          type="button"
          onClick={handleTogglePip}
          title={isPipActive ? "Sair do PiP" : "Modo PiP (Miniplayer no Discord)"}
          className={`flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-medium transition-all ${
            isPipActive
              ? "bg-[var(--t-accent)] text-white"
              : "bg-white/10 hover:bg-white/20 text-zinc-300"
          }`}
        >
          <PictureInPicture className="w-3 h-3" />
          <span className="hidden sm:inline">PiP</span>
        </button>

        {/* Abrir no Navegador */}
        <button
          type="button"
          onClick={() => openExternalLink("https://wyzflix.lat")}
          title="Abrir WyzFlix no Navegador Externo"
          className="flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-medium bg-white/10 hover:bg-white/20 text-zinc-300 transition-all"
        >
          <ExternalLink className="w-3 h-3" />
          <span className="hidden sm:inline">Web</span>
        </button>
      </div>
    </aside>
  );
}
