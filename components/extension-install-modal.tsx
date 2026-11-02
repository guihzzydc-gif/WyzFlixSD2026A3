"use client";

import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  X,
  Download,
  Check,
  Copy,
  Sparkles,
  Puzzle,
  Monitor,
  FolderArchive,
  Terminal,
  Zap,
} from "lucide-react";
import { toast } from "@/components/ui/sonner";

interface ExtensionInstallModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function ExtensionInstallModal({
  open,
  onOpenChange,
}: ExtensionInstallModalProps) {
  const [copiedLink, setCopiedLink] = useState(false);
  const [downloading, setDownloading] = useState(false);

  if (!open) return null;

  const handleDownload = () => {
    setDownloading(true);
    const link = document.createElement("a");
    link.href = "/api/download/extension";
    link.download = "wyzflix-discord-rpc.zip";
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    toast.success("Download da extensão iniciado com sucesso!");
    setTimeout(() => setDownloading(false), 2000);
  };

  const handleCopyChromeUrl = () => {
    navigator.clipboard.writeText("chrome://extensions");
    setCopiedLink(true);
    toast.success("Copiado: chrome://extensions");
    setTimeout(() => setCopiedLink(false), 2500);
  };

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 select-none">
        {/* Backdrop */}
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={() => onOpenChange(false)}
          className="absolute inset-0 bg-black/85 backdrop-blur-md"
        />

        {/* Modal Window */}
        <motion.div
          initial={{ opacity: 0, scale: 0.96, y: 12 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.96, y: 12 }}
          transition={{ duration: 0.2, ease: "easeOut" }}
          className="relative w-full max-w-2xl bg-[var(--t-bg)] border border-white/10 rounded-3xl shadow-[0_25px_60px_-15px_rgba(0,0,0,0.9)] overflow-hidden z-10 flex flex-col max-h-[92vh]"
        >
          {/* Header */}
          <div className="p-6 pb-4 border-b border-white/10 flex items-center justify-between bg-white/[0.01]">
            <div className="flex items-center gap-3.5">
              <div className="size-11 rounded-2xl bg-gradient-to-br from-[var(--t-accent)] to-[var(--t-accent)] flex items-center justify-center text-white shadow-lg shadow-[var(--t-accent)]/25 border border-white/15">
                <Puzzle className="size-5" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="text-lg sm:text-xl font-black text-white tracking-tight">
                    Instalar Extensão de Navegador
                  </h2>
                  <span className="px-2 py-0.5 rounded-full bg-[var(--t-accent)]/15 border border-[var(--t-accent)]/30 text-[9px] font-extrabold uppercase tracking-widest text-[var(--t-accent)]">
                    CHROME & EDGE
                  </span>
                </div>
                <p className="text-xs text-neutral-400 mt-0.5">
                  Exiba seus filmes e séries no perfil do Discord em tempo real
                </p>
              </div>
            </div>

            <button
              onClick={() => onOpenChange(false)}
              className="size-9 rounded-full bg-white/5 hover:bg-white/10 border border-white/10 flex items-center justify-center text-neutral-400 hover:text-white transition-all cursor-pointer"
            >
              <X className="size-4" />
            </button>
          </div>

          {/* Body Content */}
          <div className="p-6 space-y-5 overflow-y-auto custom-scrollbar">
            {/* Top Download Card Banner */}
            <div className="p-5 rounded-2xl bg-gradient-to-r from-[var(--t-accent)]/15 via-neutral-900/80 to-black/60 border border-[var(--t-accent)]/25 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-xl relative overflow-hidden group">
              <div className="absolute top-0 right-0 w-48 h-full bg-gradient-to-l from-[var(--t-accent)]/10 to-transparent pointer-events-none" />

              <div className="space-y-1 z-10">
                <div className="flex items-center gap-2">
                  <span className="text-[10px] font-extrabold uppercase tracking-[0.2em] text-[var(--t-accent)]">
                    DOWNLOAD OFICIAL
                  </span>
                  <span className="text-[9px] text-neutral-500 font-mono">v1.0.0</span>
                </div>
                <h3 className="text-base font-bold text-white tracking-tight flex items-center gap-2">
                  <FolderArchive className="size-4 text-[var(--t-accent)]" />
                  Pacote da Extensão WyzFlix RPC (.ZIP)
                </h3>
                <p className="text-xs text-neutral-300/80 max-w-md">
                  Contém a extensão pronta para o navegador e o script de ponte automática com o Discord.
                </p>
              </div>

              <button
                onClick={handleDownload}
                disabled={downloading}
                className="h-11 px-6 rounded-full bg-gradient-to-r from-[var(--t-accent)] to-[var(--t-accent)] hover:from-[var(--t-accent)] hover:to-[var(--t-accent)] text-white font-bold text-xs uppercase tracking-wider transition-all flex items-center justify-center gap-2.5 shadow-lg shadow-[var(--t-accent)]/30 shrink-0 cursor-pointer active:scale-95 disabled:opacity-50 z-10"
              >
                <Download className="size-4" />
                <span>
                  {downloading ? "Baixando..." : "Baixar Extensão (.zip)"}
                </span>
              </button>
            </div>

            {/* Step by step installation */}
            <div className="space-y-3">
              <div className="flex items-center justify-between pb-1">
                <span className="text-[10.5px] font-extrabold uppercase tracking-[0.2em] text-neutral-400">
                  Passo a Passo de Instalação (3 minutos):
                </span>
                <span className="text-[10px] font-bold text-neutral-500">
                  3 ETAPAS SIMPLES
                </span>
              </div>

              {/* Step 1 */}
              <div className="p-4 rounded-2xl bg-white/[0.02] border border-white/10 hover:border-white/15 transition-all flex items-start gap-4">
                <div className="size-8 rounded-xl bg-[var(--t-accent)]/15 border border-[var(--t-accent)]/30 flex items-center justify-center font-black text-sm text-[var(--t-accent)] shrink-0">
                  1
                </div>
                <div className="space-y-1 flex-1">
                  <h4 className="text-sm font-bold text-white">
                    Baixe e Extraia o arquivo ZIP
                  </h4>
                  <p className="text-xs text-neutral-400 leading-relaxed">
                    Clique no botão acima para baixar o{" "}
                    <strong className="text-white font-mono text-[11px]">
                      wyzflix-discord-rpc.zip
                    </strong>{" "}
                    e extraia o conteúdo em qualquer pasta no seu computador.
                  </p>
                </div>
              </div>

              {/* Step 2 */}
              <div className="p-4 rounded-2xl bg-white/[0.02] border border-white/10 hover:border-white/15 transition-all flex items-start gap-4">
                <div className="size-8 rounded-xl bg-[var(--t-accent)]/15 border border-[var(--t-accent)]/30 flex items-center justify-center font-black text-sm text-[var(--t-accent)] shrink-0">
                  2
                </div>
                <div className="space-y-2 flex-1">
                  <h4 className="text-sm font-bold text-white">
                    Carregue a extensão no Navegador
                  </h4>
                  <p className="text-xs text-neutral-400 leading-relaxed">
                    Abra uma nova aba no Chrome ou Edge e digite{" "}
                    <code className="px-1.5 py-0.5 rounded bg-white/10 text-white font-mono text-[11px]">
                      chrome://extensions
                    </code>{" "}
                    (ou{" "}
                    <code className="px-1.5 py-0.5 rounded bg-white/10 text-white font-mono text-[11px]">
                      edge://extensions
                    </code>
                    ).
                  </p>
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <button
                      onClick={handleCopyChromeUrl}
                      className="px-3 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-[11px] font-semibold text-neutral-300 hover:text-white transition-all flex items-center gap-1.5 cursor-pointer active:scale-95"
                    >
                      {copiedLink ? (
                        <>
                          <Check className="size-3 text-emerald-400" />
                          <span className="text-emerald-400">Copiado!</span>
                        </>
                      ) : (
                        <>
                          <Copy className="size-3" />
                          <span>Copiar endereço</span>
                        </>
                      )}
                    </button>
                    <span className="text-[11px] text-neutral-400">
                      Ative o <strong>Modo do desenvolvedor</strong> no canto superior e clique em{" "}
                      <strong className="text-white">"Carregar sem compactação"</strong> selecionando a pasta extraída.
                    </span>
                  </div>
                </div>
              </div>

              {/* Step 3 */}
              <div className="p-4 rounded-2xl bg-white/[0.02] border border-white/10 hover:border-white/15 transition-all flex items-start gap-4">
                <div className="size-8 rounded-xl bg-[var(--t-accent)]/15 border border-[var(--t-accent)]/30 flex items-center justify-center font-black text-sm text-[var(--t-accent)] shrink-0">
                  3
                </div>
                <div className="space-y-1.5 flex-1">
                  <h4 className="text-sm font-bold text-white flex items-center gap-2">
                    <span>Ative a Ponte com 1 Clique</span>
                    <span className="px-2 py-0.5 rounded-full bg-emerald-500/10 border border-emerald-500/25 text-[9px] font-extrabold uppercase tracking-wider text-emerald-400">
                      AUTOMÁTICO
                    </span>
                  </h4>
                  <p className="text-xs text-neutral-400 leading-relaxed">
                    Dentro da pasta extraída, entre na subpasta{" "}
                    <strong className="text-white">bridge</strong> e dê dois cliques no arquivo{" "}
                    <strong className="text-emerald-400 font-mono text-[11.5px] bg-emerald-950/30 px-1.5 py-0.5 rounded border border-emerald-500/20">
                      iniciar-ponte-discord.bat
                    </strong>
                    .
                  </p>
                  <p className="text-[11px] text-neutral-400 pt-0.5">
                    ✨ Ele iniciará <strong>100% invisível em segundo plano</strong> e já se configurará para iniciar sozinho sempre que você ligar o Windows!
                  </p>
                </div>
              </div>
            </div>

            {/* Desktop App recommendation callout */}
            <div className="p-4 rounded-2xl bg-neutral-950/70 border border-white/10 flex items-center justify-between gap-3 text-xs text-neutral-400">
              <div className="flex items-center gap-3">
                <div className="size-8 rounded-xl bg-white/5 border border-white/10 flex items-center justify-center text-neutral-300 shrink-0">
                  <Monitor className="size-4" />
                </div>
                <div>
                  <strong className="text-white block font-semibold">Prefere sem extensão?</strong>
                  <span>No <strong>App Desktop do WyzFlix</strong>, o Rich Presence funciona automaticamente sem precisar de ponte nem de extensão.</span>
                </div>
              </div>
            </div>
          </div>

          {/* Footer */}
          <div className="p-4 px-6 border-t border-white/10 bg-neutral-950/60 flex items-center justify-between">
            <span className="text-[10px] text-neutral-500">
              Compatível com Windows 10/11 • Discord Desktop
            </span>
            <button
              onClick={() => onOpenChange(false)}
              className="px-6 py-2 rounded-full border border-white/15 bg-white/5 hover:bg-white/10 text-xs font-semibold text-white transition-all cursor-pointer"
            >
              Fechar
            </button>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
}
