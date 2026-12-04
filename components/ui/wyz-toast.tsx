"use client";

import { toast as sonnerToast } from "sonner";
import { X } from "lucide-react";
import logoWyzFlix from "@/assets/logowyzflixsemfundo.png";

export type ToastType = "success" | "error" | "info" | "warning" | "default";

interface WyzToastProps {
  id: string | number;
  type?: ToastType;
  message: string;
  source?: string;
}

export function WyzToastCard({
  id,
  type = "success",
  message,
  source = "WYZFLIX",
}: WyzToastProps) {
  const isSuccess = type === "success" || type === "default";
  const isError = type === "error";
  const isWarning = type === "warning";
  const isInfo = type === "info";

  const title = isSuccess
    ? "Sucesso"
    : isError
      ? "Aviso de Erro"
      : isWarning
        ? "Atenção"
        : "Notificação";

  const statusDotBg = isSuccess
    ? "bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.8)]"
    : isError
      ? "bg-rose-500 shadow-[0_0_8px_color-mix(in_srgb,_var(--t-accent)_80%,_transparent)]"
      : isWarning
        ? "bg-amber-400 shadow-[0_0_8px_rgba(251,191,36,0.8)]"
        : "bg-sky-400 shadow-[0_0_8px_rgba(56,189,248,0.8)]";

  return (
    <div className="relative w-full min-w-[310px] sm:min-w-[360px] max-w-[420px] bg-[var(--t-raised)]/85 hover:bg-[var(--t-raised)]/95 backdrop-blur-2xl backdrop-saturate-150 border border-white/[0.14] rounded-[22px] p-3.5 shadow-[0_12px_40px_rgba(0,0,0,0.65),0_1px_1px_color-mix(in_srgb,_var(--t-text)_15%,_transparent)_inset] select-none font-sans text-left transition-all duration-300">
      <div className="flex items-start gap-3">
        {/* iOS Squircle App Icon com Logo Oficial Wyz */}
        <div className="size-9 rounded-[10px] bg-gradient-to-br from-[var(--t-surface)] via-[var(--t-surface)] to-[var(--t-surface)] p-1 flex items-center justify-center shadow-md shadow-[var(--t-accent)]/30 shrink-0 border border-white/15">
          <img
            src={typeof logoWyzFlix === "string" ? logoWyzFlix : (logoWyzFlix as any).src}
            alt="Wyz Logo"
            className="w-7 h-7 object-contain drop-shadow-[0_0_8px_color-mix(in_srgb,_var(--t-accent)_70%,_transparent)]"
          />
        </div>

        {/* Content Area */}
        <div className="flex-1 min-w-0 pr-0.5">
          {/* Header Row: App Name · Time & Close Button */}
          <div className="flex items-center justify-between gap-2 mb-0.5">
            <div className="flex items-center gap-1.5 text-[11px] font-bold tracking-wider uppercase">
              {source === "WYZFLIX" ? (
                <span className="text-white font-black tracking-[0.14em]">
                  WYZ<span className="text-[var(--t-accent)]">FLIX</span>
                </span>
              ) : (
                <span className="text-white/90 font-black tracking-wider">{source}</span>
              )}
              <span className="text-neutral-600 font-normal">·</span>
              <span className="text-neutral-400 font-normal lowercase tracking-normal text-[11px]">agora</span>
            </div>

            <button
              type="button"
              onClick={() => sonnerToast.dismiss(id)}
              className="size-5 rounded-full bg-white/10 hover:bg-white/20 text-neutral-400 hover:text-white flex items-center justify-center transition-colors cursor-pointer shrink-0"
              aria-label="Fechar notificação"
            >
              <X size={11} strokeWidth={2.5} />
            </button>
          </div>

          {/* Title with Status Indicator */}
          <div className="flex items-center gap-1.5 mt-0.5">
            <span className={`size-1.5 rounded-full ${statusDotBg}`} />
            <h4 className="text-[13px] font-bold text-white tracking-tight">
              {title}
            </h4>
          </div>

          {/* Body Message */}
          <p className="text-[12.5px] text-[var(--t-text)]/90 font-normal leading-snug tracking-tight mt-0.5 break-words">
            {message}
          </p>
        </div>
      </div>
    </div>
  );
}

// Function to trigger styled toast
export function showWyzToast(message: string, type: ToastType = "default", source = "WYZFLIX") {
  return sonnerToast.custom((id) => (
    <WyzToastCard id={id} message={message} type={type} source={source} />
  ), {
    duration: 3500,
  });
}
