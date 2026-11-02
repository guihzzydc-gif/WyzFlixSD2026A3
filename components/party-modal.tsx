"use client";

import { useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Users,
  Copy,
  Check,
  Crown,
  Eye,
  LogOut,
  AlertTriangle,
  Loader2,
  Sparkles,
  Link as LinkIcon,
} from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { PartySyncState } from "@/lib/party/party-types";

interface PartyModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  partyId?: string | null | undefined;
  partyState?: PartySyncState | null | undefined;
  isHost?: boolean | undefined;
  memberCount?: number | undefined;
  members?: Array<{
    profileId: string;
    profileName: string;
    avatarUrl?: string | null | undefined;
    isHost: boolean;
  }> | undefined;
  onCreateParty?: (() => Promise<void>) | undefined;
  onCloseParty?: (() => void) | undefined;
  isCreating?: boolean | undefined;
}

export function PartyModal({
  open,
  onOpenChange,
  partyId,
  partyState,
  isHost = false,
  memberCount = 1,
  members = [],
  onCreateParty,
  onCloseParty,
  isCreating = false,
}: PartyModalProps) {
  const [copied, setCopied] = useState(false);

  const partyUrl =
    typeof window !== "undefined" && partyId
      ? `${window.location.origin}/party/${partyId}`
      : partyId
        ? `https://wyzflix.lat/party/${partyId}`
        : "";

  const handleCopyLink = () => {
    if (!partyUrl) return;
    if (navigator.clipboard) {
      navigator.clipboard.writeText(partyUrl);
    }
    setCopied(true);
    toast.success("Link da sessão copiado!", {
      description: "Envie para seus amigos para assistirem juntos.",
    });
    setTimeout(() => setCopied(false), 2500);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md bg-[var(--t-surface)]/95 border-white/10 backdrop-blur-2xl text-white p-6 rounded-3xl shadow-2xl overflow-hidden">
        <DialogHeader className="flex flex-col items-center text-center space-y-2">
          <div className="size-12 rounded-2xl bg-gradient-to-tr from-[var(--t-accent)] to-[var(--t-accent)] flex items-center justify-center shadow-lg shadow-[var(--t-accent)]/30">
            <Users className="size-6 text-white" />
          </div>
          <DialogTitle className="text-xl font-bold tracking-tight text-white flex items-center gap-2">
            Assistir Juntos
            <Sparkles size={16} className="text-[var(--t-accent)] animate-pulse" />
          </DialogTitle>
          <p className="text-xs text-white/60 max-w-xs">
            {partyId
              ? "Sincronização em tempo real. Qualquer membro conectado acompanha a mesma minutagem."
              : "Crie uma sessão para compartilhar este conteúdo em tempo real com amigos."}
          </p>
        </DialogHeader>

        <div className="mt-4 space-y-4">
          {!partyId ? (
            /* Create Party State */
            <div className="flex flex-col items-center gap-4 py-2">
              <div className="w-full p-4 rounded-2xl bg-white/[0.03] border border-white/10 space-y-2 text-left">
                <div className="flex items-center gap-2 text-xs font-semibold text-white/90">
                  <Crown size={14} className="text-amber-400" />
                  <span>Você será o HOST</span>
                </div>
                <p className="text-[11px] text-white/50 leading-relaxed">
                  Somente você poderá controlar play, pause, avançar e trocar de episódios. Seus convidados acompanharão tudo automaticamente.
                </p>
              </div>

              <button
                onClick={onCreateParty}
                disabled={isCreating}
                className="w-full h-11 rounded-xl bg-gradient-to-r from-[var(--t-accent)] to-[var(--t-accent)] hover:brightness-110 active:scale-98 text-white text-xs font-bold transition-all flex items-center justify-center gap-2 shadow-lg shadow-[var(--t-accent)]/25 cursor-pointer disabled:opacity-50"
              >
                {isCreating ? (
                  <>
                    <Loader2 size={16} className="animate-spin" />
                    <span>Criando Watch Party...</span>
                  </>
                ) : (
                  <>
                    <Users size={16} />
                    <span>Criar Sessão e Gerar Link</span>
                  </>
                )}
              </button>
            </div>
          ) : (
            /* Active Party State */
            <div className="space-y-4">
              {/* Role badge */}
              <div className="flex items-center justify-between p-3 rounded-2xl bg-white/[0.04] border border-white/10">
                <div className="flex items-center gap-2.5">
                  {isHost ? (
                    <div className="size-7 rounded-lg bg-amber-500/20 border border-amber-500/30 flex items-center justify-center text-amber-400">
                      <Crown size={14} />
                    </div>
                  ) : (
                    <div className="size-7 rounded-lg bg-blue-500/20 border border-blue-500/30 flex items-center justify-center text-blue-400">
                      <Eye size={14} />
                    </div>
                  )}
                  <div>
                    <div className="text-xs font-bold flex items-center gap-1.5 text-white">
                      {isHost ? "Você é o Host" : "Você é Espectador"}
                    </div>
                    <div className="text-[10px] text-white/50">
                      {isHost
                        ? "Você controla a reprodução de todos"
                        : "Sincronizado automaticamente com o Host"}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[var(--t-accent)]/20 border border-[var(--t-accent)]/40 text-[var(--t-accent)] text-[11px] font-bold">
                  <span className="size-1.5 rounded-full bg-[var(--t-accent)] animate-ping" />
                  <span>{memberCount} conectado{memberCount !== 1 ? "s" : ""}</span>
                </div>
              </div>

              {/* Shareable Link Box */}
              <div className="space-y-1.5">
                <label className="text-[11px] font-semibold text-white/70 flex items-center gap-1.5">
                  <LinkIcon size={12} className="text-[var(--t-accent)]" />
                  Link de Convite
                </label>
                <div className="flex items-center gap-2 p-1.5 pl-3 rounded-xl bg-black/60 border border-white/15">
                  <span className="text-xs font-mono text-white/80 truncate select-all flex-1">
                    {partyUrl}
                  </span>
                  <button
                    onClick={handleCopyLink}
                    className={cn(
                      "h-8 px-3 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer shrink-0",
                      copied
                        ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/30"
                        : "bg-[var(--t-accent)] hover:bg-[var(--t-accent)] text-white shadow-md shadow-[var(--t-accent)]/30"
                    )}
                  >
                    {copied ? (
                      <>
                        <Check size={13} strokeWidth={3} />
                        <span>Copiado</span>
                      </>
                    ) : (
                      <>
                        <Copy size={13} />
                        <span>Copiar</span>
                      </>
                    )}
                  </button>
                </div>
              </div>

              {/* Connected Members List */}
              {members && members.length > 0 && (
                <div className="space-y-1.5">
                  <label className="text-[11px] font-semibold text-white/70">
                    Participantes na sala ({members.length})
                  </label>
                  <div className="max-h-28 overflow-y-auto space-y-1 pr-1 custom-scrollbar">
                    {members.map((m, idx) => (
                      <div
                        key={m.profileId || idx}
                        className="flex items-center justify-between px-3 py-1.5 rounded-xl bg-white/[0.02] border border-white/[0.06] text-xs"
                      >
                        <div className="flex items-center gap-2">
                          <div className="size-5 rounded-full bg-neutral-800 flex items-center justify-center text-[10px] font-bold text-white/80 overflow-hidden border border-white/10">
                            {m.avatarUrl ? (
                              <img
                                src={m.avatarUrl}
                                alt={m.profileName}
                                className="size-full object-cover"
                              />
                            ) : (
                              m.profileName.charAt(0).toUpperCase()
                            )}
                          </div>
                          <span className="font-medium text-white/90 truncate max-w-[140px]">
                            {m.profileName}
                          </span>
                        </div>
                        {m.isHost && (
                          <span className="px-2 py-0.5 rounded-md bg-amber-500/10 border border-amber-500/20 text-[10px] font-bold text-amber-400 flex items-center gap-1">
                            <Crown size={10} /> HOST
                          </span>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Action Buttons */}
              <div className="pt-2 flex items-center justify-between gap-3">
                {isHost ? (
                  <button
                    onClick={onCloseParty}
                    className="flex-1 h-9 rounded-xl bg-red-500/10 hover:bg-red-500/20 border border-red-500/30 text-red-400 text-xs font-semibold transition-all flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <AlertTriangle size={13} />
                    <span>Encerrar Watch Party</span>
                  </button>
                ) : (
                  <button
                    onClick={onCloseParty}
                    className="flex-1 h-9 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] border border-white/10 text-white/70 hover:text-white text-xs font-semibold transition-all flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <LogOut size={13} />
                    <span>Sair da Sala</span>
                  </button>
                )}

                <button
                  onClick={() => onOpenChange(false)}
                  className="px-4 h-9 rounded-xl bg-white/10 hover:bg-white/15 text-white text-xs font-medium transition-all cursor-pointer"
                >
                  Continuar assistindo
                </button>
              </div>
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
