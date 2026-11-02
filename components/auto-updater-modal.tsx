"use client";

import { useEffect, useState } from "react";
import { Sparkles, Download, RefreshCw, X, ArrowRight, CheckCircle2 } from "lucide-react";
import { toast } from "@/components/ui/sonner";

export function AutoUpdaterModal() {
  const [isElectron, setIsElectron] = useState(false);
  const [isOpen, setIsOpen] = useState(false);
  const [isMinimizedPill, setIsMinimizedPill] = useState(false);
  const [updateState, setUpdateState] = useState<"idle" | "available" | "downloading" | "ready">("idle");
  const [newVersion, setNewVersion] = useState<string>("");
  const [progressPercent, setProgressPercent] = useState<number>(0);

  useEffect(() => {
    if (typeof window !== "undefined" && window.electronAPI?.isElectron) {
      setIsElectron(true);

      // 1. Escutar quando uma atualização é encontrada
      const unsubStatus = window.electronAPI.onUpdateStatus?.((data) => {
        if (data.status === "available") {
          setNewVersion(data.version || "");
          setUpdateState("available");
          setIsOpen(true);
          setIsMinimizedPill(false);
        } else if (data.status === "up-to-date") {
          if (updateState === "idle") {
            setIsOpen(false);
          }
        }
      });

      const unsubProgress = window.electronAPI.onUpdateProgress?.((progress) => {
        setUpdateState("downloading");
        setProgressPercent(progress.percent || 0);
        setIsOpen(true);
      });

      const unsubDownloaded = window.electronAPI.onUpdateDownloaded?.((info) => {
        setUpdateState("ready");
        setNewVersion(info.version || "");
        setIsOpen(true);
        setIsMinimizedPill(false);

        toast.success(`🎉 Atualização v${info.version || ""} pronta para instalação!`, {
          duration: 15000,
          action: {
            label: "Atualizar Agora",
            onClick: () => {
              window.electronAPI?.restartAndUpdate();
            },
          },
        });
      });

      return () => {
        if (unsubStatus) unsubStatus();
        if (unsubProgress) unsubProgress();
        if (unsubDownloaded) unsubDownloaded();
      };
    }
    return undefined;
  }, [updateState]);

  if (!isElectron || updateState === "idle") {
    return null;
  }

  const handleRestartAndUpdate = () => {
    if (window.electronAPI?.restartAndUpdate) {
      window.electronAPI.restartAndUpdate();
    }
  };

  if (isMinimizedPill) {
    return (
      <div className="fixed bottom-5 right-5 z-[99999] animate-in fade-in slide-in-from-bottom-3 duration-300">
        <button
          onClick={() => {
            setIsMinimizedPill(false);
            setIsOpen(true);
          }}
          className="flex items-center gap-2.5 px-4 py-2.5 rounded-full bg-neutral-900/95 border border-[var(--t-accent)]/40 text-white shadow-[0_4px_25px_color-mix(in_srgb,_var(--t-accent)_40%,_transparent)] backdrop-blur-xl hover:scale-105 active:scale-95 transition-all cursor-pointer group"
        >
          {updateState === "ready" ? (
            <>
              <div className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-pulse" />
              <span className="text-xs font-bold text-white">
                Atualização v{newVersion || ""} Pronta
              </span>
              <span className="text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full bg-[var(--t-accent)] text-white">
                Reiniciar
              </span>
            </>
          ) : (
            <>
              <RefreshCw size={13} className="animate-spin text-[var(--t-accent)]" />
              <span className="text-xs font-medium text-neutral-300">
                Baixando v{newVersion || ""} ({progressPercent}%)
              </span>
            </>
          )}
        </button>
      </div>
    );
  }

  if (!isOpen) return null;

  return (
    <div className="fixed bottom-6 right-6 z-[99999] max-w-sm w-[calc(100vw-3rem)] animate-in fade-in slide-in-from-bottom-5 duration-300">
      <div className="relative overflow-hidden rounded-2xl bg-neutral-950/95 border border-white/10 shadow-[0_10px_40px_rgba(0,0,0,0.8),0_0_20px_color-mix(in_srgb,_var(--t-accent)_25%,_transparent)] backdrop-blur-2xl p-5 select-none">
        
        <div className="absolute -top-12 -right-12 w-32 h-32 bg-[var(--t-accent)]/20 rounded-full blur-3xl pointer-events-none" />

        <button
          onClick={() => {
            setIsMinimizedPill(true);
            setIsOpen(false);
          }}
          className="absolute top-3.5 right-3.5 w-7 h-7 rounded-full bg-white/5 hover:bg-white/10 text-white/50 hover:text-white flex items-center justify-center transition-all cursor-pointer"
          title="Minimizar aviso"
        >
          <X size={14} />
        </button>

        <div className="flex items-center gap-3 mb-3">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-[var(--t-accent)] to-[var(--t-accent)] flex items-center justify-center text-white shadow-[0_0_15px_color-mix(in_srgb,_var(--t-accent)_50%,_transparent)] shrink-0">
            {updateState === "ready" ? (
              <Sparkles size={20} className="text-amber-200 animate-pulse" />
            ) : (
              <Download size={20} className="animate-bounce" />
            )}
          </div>
          <div>
            <span className="text-[10px] font-black tracking-widest uppercase text-[var(--t-accent)] block">
              {updateState === "ready" ? "PRONTO PARA ATUALIZAR" : "ATUALIZAÇÃO ENCONTRADA"}
            </span>
            <h3 className="text-sm font-bold text-white tracking-tight">
              {updateState === "ready" 
                ? `WyzFlix v${newVersion || "1.0.1"}`
                : `Baixando WyzFlix v${newVersion || "1.0.1"}...`}
            </h3>
          </div>
        </div>

        {/* Corpo do Texto */}
        <p className="text-xs text-neutral-300 mb-4 leading-relaxed">
          {updateState === "ready"
            ? "A nova versão foi baixada com sucesso. Reinicie o aplicativo agora para aplicar todas as melhorias e correções!"
            : "Uma nova versão com melhorias e correções está sendo baixada automaticamente em segundo plano."}
        </p>

        {/* Barra de Progresso durante o Download */}
        {updateState === "downloading" && (
          <div className="space-y-1.5 mb-4">
            <div className="flex justify-between text-[11px] font-mono text-neutral-400">
              <span>Baixando atualização</span>
              <span className="font-bold text-white">{progressPercent}%</span>
            </div>
            <div className="w-full h-1.5 bg-white/10 rounded-full overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-[var(--t-accent)] via-[var(--t-accent)] to-pink-500 rounded-full transition-all duration-300"
                style={{ width: `${progressPercent}%` }}
              />
            </div>
          </div>
        )}

        {/* Ações */}
        <div className="flex items-center gap-2 pt-1">
          {updateState === "ready" ? (
            <>
              <button
                onClick={handleRestartAndUpdate}
                className="flex-1 h-9 rounded-xl bg-gradient-to-r from-[var(--t-accent)] to-[var(--t-accent)] hover:from-[var(--t-accent)] hover:to-[var(--t-accent)] text-white font-bold text-xs uppercase tracking-wider flex items-center justify-center gap-1.5 shadow-[0_0_15px_color-mix(in_srgb,_var(--t-accent)_50%,_transparent)] active:scale-95 transition-all cursor-pointer"
              >
                <span>Atualizar Agora</span>
                <ArrowRight size={14} />
              </button>

              <button
                onClick={() => {
                  setIsMinimizedPill(true);
                  setIsOpen(false);
                }}
                className="px-3 h-9 rounded-xl bg-white/5 hover:bg-white/10 text-neutral-300 text-xs font-semibold transition-all cursor-pointer"
              >
                Depois
              </button>
            </>
          ) : (
            <button
              onClick={() => {
                setIsMinimizedPill(true);
                setIsOpen(false);
              }}
              className="w-full h-8 rounded-xl bg-white/5 hover:bg-white/10 text-neutral-300 text-xs font-semibold transition-all cursor-pointer flex items-center justify-center gap-1.5"
            >
              <CheckCircle2 size={13} className="text-emerald-400" />
              <span>Continuar usando em segundo plano</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
