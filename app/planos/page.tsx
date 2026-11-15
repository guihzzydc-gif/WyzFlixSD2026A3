"use client";

import { useState, Suspense, useEffect, useRef, useCallback } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/hooks/use-auth";
import { SiteHeader } from "@/components/site-header";
import { AVAILABLE_PLANS, Plan } from "@/lib/plans";
import { 
  Check, 
  Sparkles, 
  ShieldCheck, 
  Zap, 
  Copy, 
  CheckCircle2, 
  Loader2, 
  Tv, 
  ArrowRight,
  MessageSquare,
  ExternalLink,
  QrCode,
  X,
  AlertCircle,
  Clock
} from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { toast } from "@/components/ui/sonner";
import { cn } from "@/lib/utils";

type Step = "idle" | "creating" | "pending" | "approved" | "error";

interface PixPayment {
  paymentId: string;
  qrCodeBase64: string;
  brCode: string;
}

const POLL_INTERVAL = 3000;
const PIX_TTL_SECONDS = 30 * 60;

function PlanosContent() {
  const { user, fetchUser } = useAuth();
  const router = useRouter();

  const [selectedPlan, setSelectedPlan] = useState<Plan>(AVAILABLE_PLANS[1] || AVAILABLE_PLANS[0]!); // Default: 2 Telas
  const [modalOpen, setModalOpen] = useState(false);
  const [step, setStep] = useState<Step>("idle");
  const [payMsg, setPayMsg] = useState<string>("");
  const [pix, setPix] = useState<PixPayment | null>(null);
  const [approvedInfo, setApprovedInfo] = useState<{ planName: string; expiresAt: string | null } | null>(null);
  const [expiresIn, setExpiresIn] = useState(PIX_TTL_SECONDS);
  const [copiedBr, setCopiedBr] = useState(false);

  const pollRef = useRef<number | null>(null);
  const countRef = useRef<number | null>(null);

  const stopTimers = useCallback(() => {
    if (pollRef.current) { window.clearInterval(pollRef.current); pollRef.current = null; }
    if (countRef.current) { window.clearInterval(countRef.current); countRef.current = null; }
  }, []);

  useEffect(() => () => stopTimers(), [stopTimers]);

  // contagem regressiva do PIX
  useEffect(() => {
    if (step !== "pending") return;
    countRef.current = window.setInterval(() => {
      setExpiresIn((v) => (v > 0 ? v - 1 : 0));
    }, 1000);
    return () => {
      if (countRef.current) { window.clearInterval(countRef.current); countRef.current = null; }
    };
  }, [step]);

  const formatCountdown = () => {
    const m = Math.floor(expiresIn / 60);
    const s = expiresIn % 60;
    return `${m}:${String(s).padStart(2, "0")}`;
  };

  const handleOpenPixModal = (plan: Plan) => {
    setSelectedPlan(plan);
    setModalOpen(true);
    setStep("idle");
    setPayMsg("");
    setPix(null);
    setApprovedInfo(null);
    setCopiedBr(false);
  };

  const closeModal = () => {
    stopTimers();
    setModalOpen(false);
  };

  const startPolling = (paymentId: string) => {
    stopTimers();
    pollRef.current = window.setInterval(async () => {
      try {
        const res = await fetch(`/api/payments/status/${paymentId}`);
        if (!res.ok) return;
        const data = await res.json();
        if (data.status === "approved") {
          stopTimers();
          setApprovedInfo({ planName: data.planName || selectedPlan.name, expiresAt: data.expiresAt || null });
          setStep("approved");
          fetchUser(false); // recarrega hasActiveSubscription
          toast.success("Pagamento aprovado! Sua assinatura já está ativa.");
        } else if (data.status === "expired" || data.status === "cancelled") {
          stopTimers();
          setPayMsg("A cobrança PIX expirou. Gere um novo código para continuar.");
          setStep("error");
        }
      } catch { /* rede instável — tenta de novo */ }
    }, POLL_INTERVAL);
  };

  const handleSubscribe = async () => {
    if (!selectedPlan) return;
    if (!user) {
      toast.error("Faça login para assinar com PIX.");
      return;
    }
    if (user?.hasActiveSubscription) {
      toast.info("Você já possui uma assinatura ativa. O novo plano substituirá o atual a partir da aprovação.");
    }
    setStep("creating");
    setPayMsg("");
    try {
      const res = await fetch("/api/payments/create-pix", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ planId: selectedPlan.id }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.paymentId) {
        if (res.status === 401) {
          throw new Error("Sessão expirada. Faça login novamente para assinar.");
        }
        throw new Error(data?.error || "Não foi possível gerar o PIX.");
      }
      setPix({
        paymentId: data.paymentId,
        qrCodeBase64: data.qrCodeBase64 || "",
        brCode: data.qrCode || "",
      });
      setExpiresIn(PIX_TTL_SECONDS);
      setCopiedBr(false);
      setStep("pending");
      startPolling(data.paymentId);
    } catch (e: any) {
      setPayMsg(e?.message || "Erro ao gerar PIX. Tente novamente.");
      setStep("error");
    }
  };

  const handleCopyBr = () => {
    if (!pix) return;
    navigator.clipboard.writeText(pix.brCode);
    setCopiedBr(true);
    toast.success("Código PIX copiado!");
    setTimeout(() => setCopiedBr(false), 2500);
  };

  return (
    <div className="wyz-page min-h-screen bg-[var(--t-bg)] text-white font-sans selection:bg-[var(--t-accent)] selection:text-white pb-28 md:pb-20 md:pl-[72px] relative overflow-hidden">
      <SiteHeader />

      {/* Background glow effects */}
      <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[1000px] h-[500px] bg-gradient-to-b from-[var(--t-accent)]/20 via-rose-900/10 to-transparent blur-[140px] pointer-events-none -z-0" />
      <div className="absolute top-80 right-0 w-[500px] h-[500px] bg-purple-950/15 blur-[160px] pointer-events-none -z-0" />

      <main className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pt-20 md:pt-32 relative z-10">
        {/* Header Section */}
        <div className="text-center max-w-3xl mx-auto space-y-3 sm:space-y-4 mb-10 sm:mb-16">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/5 border border-white/10 backdrop-blur-md">
            <Sparkles size={14} className="text-[var(--t-accent)]" />
            <span className="text-[10px] sm:text-xs font-black uppercase tracking-[0.2em] text-white/90">
              WyzFlix Premium Pass
            </span>
          </div>

          <h1 className="text-2xl sm:text-4xl md:text-5xl lg:text-6xl font-black text-white tracking-tight leading-[1.1]">
            Escolha o Plano Ideal <br className="hidden sm:inline" />
            <span className="bg-gradient-to-r from-white via-neutral-200 to-[var(--t-accent)] bg-clip-text text-transparent">
              para Assistir Sem Limites
            </span>
          </h1>

          <p className="text-xs sm:text-sm md:text-base text-neutral-400 font-medium leading-relaxed max-w-2xl mx-auto">
            Desbloqueie acesso instantâneo a milhares de filmes, séries, animes e lançamentos em alta resolução. Ativação via <span className="text-white font-bold">Discord Oficial</span>.
          </p>

          {user?.hasActiveSubscription && (
            <div className="inline-flex items-center gap-2.5 px-4 py-2 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 text-xs font-bold">
              <CheckCircle2 size={16} />
              <span>Você já possui um plano ativo ({user.subscription?.planName}). Você pode renovar ou alterar seu plano pagando com PIX.</span>
            </div>
          )}
        </div>

        {/* Pricing Cards Grid */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 lg:gap-8 items-stretch mb-20">
          {AVAILABLE_PLANS.map((plan) => {
            const isPopular = plan.popular;
            const isCurrentPlan = user?.subscription?.planId === plan.id;

            return (
              <motion.div
                key={plan.id}
                whileHover={{ y: -6 }}
                transition={{ type: "spring", stiffness: 300, damping: 25 }}
                className={cn(
                  "relative rounded-3xl p-6 sm:p-8 flex flex-col justify-between transition-all duration-300 backdrop-blur-2xl border",
                  isPopular
                    ? "bg-neutral-900/80 border-[var(--t-accent)] shadow-[0_20px_60px_color-mix(in_srgb,_var(--t-accent)_25%,_transparent)] ring-1 ring-[var(--t-accent)]/50"
                    : "bg-neutral-950/70 hover:bg-neutral-900/60 border-white/10 hover:border-white/20 shadow-xl"
                )}
              >
                {/* Popular Badge */}
                {isPopular && (
                  <div className="absolute -top-3.5 left-1/2 -translate-x-1/2 px-4 py-1 rounded-full bg-gradient-to-r from-[var(--t-accent)] to-[var(--t-accent)] text-white text-[10px] font-black uppercase tracking-[0.2em] shadow-lg shadow-[var(--t-accent)]/50 border border-white/20">
                    {plan.badge || "MAIS POPULAR"}
                  </div>
                )}

                {!isPopular && plan.badge && (
                  <div className="absolute -top-3 left-1/2 -translate-x-1/2 px-3 py-0.5 rounded-full bg-white/10 text-white text-[9px] font-black uppercase tracking-widest border border-white/15">
                    {plan.badge}
                  </div>
                )}

                <div>
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <h3 className="text-lg font-black text-white tracking-wide">{plan.name}</h3>
                    {isCurrentPlan && (
                      <span className="px-2.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 text-[10px] font-bold">
                        Plano Atual
                      </span>
                    )}
                  </div>

                  <p className="text-xs text-neutral-400 font-medium min-h-[36px] mb-6">
                    {plan.description}
                  </p>

                  {/* Price */}
                  <div className="flex items-baseline gap-1.5 pb-6 border-b border-white/10 mb-6">
                    <span className="text-3xl sm:text-4xl font-black text-white tracking-tight">
                      {plan.priceFormatted}
                    </span>
                    <span className="text-xs font-bold text-neutral-400">/ mês</span>
                  </div>

                  {/* Feature Checklist */}
                  <ul className="space-y-3 mb-8">
                    {plan.features.map((feature, i) => (
                      <li key={i} className="flex items-start gap-3 text-xs text-neutral-300 font-medium">
                        <div className="size-4 rounded-full bg-[var(--t-accent)]/20 border border-[var(--t-accent)]/40 flex items-center justify-center text-[var(--t-accent)] shrink-0 mt-0.5">
                          <Check size={10} strokeWidth={3} />
                        </div>
                        <span>{feature}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                {/* Action Button */}
                <div className="pt-4 space-y-2">
                  <a
                    href="https://discord.gg/wyz"
                    target="_blank"
                    rel="noopener noreferrer"
                    className={cn(
                      "w-full h-12 rounded-2xl font-black text-xs uppercase tracking-wider transition-all flex items-center justify-center gap-2 cursor-pointer shadow-lg active:scale-[0.98]",
                      isPopular
                        ? "bg-gradient-to-r from-[var(--t-accent)] via-[var(--t-accent)] to-[var(--t-accent)] hover:from-[var(--t-accent)] hover:to-[var(--t-accent)] text-white shadow-[var(--t-accent)]/30 ring-1 ring-white/20"
                        : "bg-white text-black hover:bg-neutral-200 shadow-white/5"
                    )}
                  >
                    <MessageSquare size={16} />
                    <span>Adquirir no Discord</span>
                    <ExternalLink size={14} className="opacity-70" />
                  </a>
                  <p className="text-[10px] text-center text-neutral-400 font-medium flex items-center justify-center gap-1.5">
                    <ShieldCheck size={12} className="text-emerald-400" />
                    <span>discord.gg/wyz • Atendimento e liberação direta</span>
                  </p>
                </div>
              </motion.div>
            );
          })}
        </div>

        {/* Benefits Strip */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 p-6 sm:p-8 rounded-3xl bg-neutral-950/60 border border-white/10 backdrop-blur-xl mb-20">
          <div className="flex items-center gap-4">
            <div className="size-12 rounded-2xl bg-[var(--t-accent)]/15 border border-[var(--t-accent)]/30 flex items-center justify-center text-[var(--t-accent)] shrink-0">
              <Zap size={22} />
            </div>
            <div>
              <h4 className="text-sm font-bold text-white">Ativação Instantânea</h4>
              <p className="text-xs text-neutral-400">Assim que o PIX é confirmado, sua conta é liberada automaticamente.</p>
            </div>
          </div>

          <div className="flex items-center gap-4">
            <div className="size-12 rounded-2xl bg-[var(--t-accent)]/15 border border-[var(--t-accent)]/30 flex items-center justify-center text-[var(--t-accent)] shrink-0">
              <QrCode size={22} />
            </div>
            <div>
              <h4 className="text-sm font-bold text-white">PIX Direto e Seguro</h4>
              <p className="text-xs text-neutral-400">QR Code na tela, copia e cola, sem intermediários.</p>
            </div>
          </div>

          <div className="flex items-center gap-4">
            <div className="size-12 rounded-2xl bg-[var(--t-accent)]/15 border border-[var(--t-accent)]/30 flex items-center justify-center text-[var(--t-accent)] shrink-0">
              <Tv size={22} />
            </div>
            <div>
              <h4 className="text-sm font-bold text-white">Todos os Dispositivos</h4>
              <p className="text-xs text-neutral-400">Assista na TV, Celular, Tablet e Computador.</p>
            </div>
          </div>
        </div>

        {/* FAQ Section */}
        <div className="max-w-3xl mx-auto space-y-4">
          <h3 className="text-xl sm:text-2xl font-black text-white text-center mb-8">
            Dúvidas Frequentes
          </h3>

          {[
            {
              q: "Como funciona a compra com PIX?",
              a: "Clique em 'Assinar com PIX' no plano escolhido, faça login (se ainda não estiver), gere o QR Code e pague pelo app do seu banco. A aprovação é automática: assim que o pagamento cai, sua assinatura é ativada na hora — sem ticket, sem espera."
            },
            {
              q: "Quais formas de pagamento são aceitas?",
              a: "Atualmente aceitamos apenas PIX, com confirmação em tempo real. O QR Code vale por 30 minutos a partir da geração."
            },
            {
              q: "Quantas telas posso assistir simultaneamente?",
              a: "O número de telas varia de acordo com o plano escolhido: 1 tela no Plano Básico, 2 telas no Plano Padrão e até 5 telas simultâneas no Plano Família VIP."
            },
            {
              q: "O acesso expira automaticamente?",
              a: "Sim, os planos duram 30 dias a partir da data de ativação. Você pode renovar facilmente aqui mesmo na página de planos, pagando um novo PIX — sem fidelidade."
            },
            {
              q: "Preciso de ajuda com o pagamento. O que faço?",
              a: "Entre no Discord oficial da Wyz Bots (discord.gg/wyz) e abra um ticket de suporte informando seu e-mail cadastrado. Nossa equipe verifica o pagamento e resolve rapidamente."
            }
          ].map((item, idx) => (
            <div key={idx} className="p-5 rounded-2xl bg-neutral-950/70 border border-white/10">
              <h4 className="text-sm font-bold text-white mb-2">{item.q}</h4>
              <p className="text-xs text-neutral-400 leading-relaxed">{item.a}</p>
            </div>
          ))}
        </div>
      </main>

      {/* ══════════════ MODAL: Checkout PIX ══════════════ */}
      <AnimatePresence>
        {modalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/85 backdrop-blur-xl overflow-y-auto">
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 20 }}
              transition={{ duration: 0.2 }}
              className="w-full max-w-lg rounded-3xl bg-neutral-950/95 border border-white/15 p-5 sm:p-7 shadow-[0_25px_70px_rgba(0,0,0,0.95)] relative overflow-hidden my-auto"
            >
              {/* Top Accent Line */}
              <div className="absolute top-0 inset-x-0 h-px bg-gradient-to-r from-transparent via-[var(--t-accent)] to-transparent" />

              {/* Header */}
              <div className="flex items-center justify-between pb-4 border-b border-white/10 mb-5">
                <div className="flex items-center gap-3">
                  <div className="size-10 rounded-2xl bg-[var(--t-accent)]/15 border border-[var(--t-accent)]/30 flex items-center justify-center text-[var(--t-accent)] shadow-[0_0_20px_color-mix(in_srgb,_var(--t-accent)_20%,_transparent)] shrink-0">
                    <Sparkles size={20} />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="text-base sm:text-lg font-black text-white">{selectedPlan.name}</h3>
                    </div>
                    <p className="text-xs text-neutral-400">
                      {step === "pending"
                        ? "Escaneie ou copie o código para pagar"
                        : step === "approved"
                          ? "Assinatura ativada com sucesso"
                          : "Pagamento direto com PIX — ativação automática"}
                    </p>
                  </div>
                </div>

                <button
                  onClick={closeModal}
                  className="p-2 rounded-xl bg-white/5 border border-white/10 hover:bg-white/10 text-neutral-400 hover:text-white transition-all cursor-pointer"
                  title="Fechar"
                >
                  <X size={18} />
                </button>
              </div>

              {/* ── STEP: idle (resumo + confirmar) ── */}
              {step === "idle" && (
                <>
                  <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4 mb-4">
                    <div className="flex items-baseline justify-between gap-2 border-b border-white/10 pb-3 mb-3">
                      <div>
                        <span className="text-[10px] font-mono uppercase tracking-widest text-neutral-400 block">
                          Assinatura Selecionada
                        </span>
                        <span className="text-base font-bold text-white">
                          {selectedPlan.screens} {selectedPlan.screens > 1 ? "telas simultâneas" : "tela individual"} • {selectedPlan.quality}
                        </span>
                      </div>
                      <div className="text-right">
                        <span className="text-xl sm:text-2xl font-black text-white tracking-tight">
                          {selectedPlan.priceFormatted}
                        </span>
                        <span className="text-[10px] text-neutral-400 block font-semibold">/ mês</span>
                      </div>
                    </div>

                    <ul className="space-y-1.5 text-xs text-neutral-300">
                      {selectedPlan.features.slice(0, 3).map((feat, idx) => (
                        <li key={idx} className="flex items-center gap-2">
                          <CheckCircle2 size={13} className="text-[var(--t-accent)] shrink-0" />
                          <span>{feat}</span>
                        </li>
                      ))}
                    </ul>

                    {/* Account identifier row */}
                    <div className="mt-3 pt-3 border-t border-white/10 flex items-center justify-between text-xs">
                      <span className="text-neutral-400 font-medium">Conta associada:</span>
                      <span className="font-bold text-white truncate max-w-[210px]">
                        {user ? (user.name || user.email) : "Não conectado"}
                      </span>
                    </div>
                  </div>

                  {/* Login prompt */}
                  {!user && (
                    <div className="mb-4 p-4 rounded-2xl border border-amber-500/30 bg-amber-500/10 flex items-start gap-3">
                      <AlertCircle size={18} className="text-amber-400 shrink-0 mt-0.5" />
                      <div className="flex-1">
                        <p className="text-xs text-amber-200 font-semibold mb-2">
                          Você precisa estar logado para gerar o PIX da sua conta.
                        </p>
                        <button
                          type="button"
                          onClick={() => { closeModal(); router.push("/auth"); }}
                          className="px-4 h-9 rounded-xl bg-amber-500 hover:bg-amber-400 text-black text-xs font-black uppercase tracking-wider transition-all cursor-pointer active:scale-[0.98]"
                        >
                          Entrar / Criar conta
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Confirm Button */}
                  <div className="space-y-2.5">
                    <a
                      href="https://discord.gg/wyz"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="w-full h-12 rounded-2xl font-bold text-xs sm:text-sm uppercase tracking-wider bg-emerald-500 hover:bg-emerald-400 text-black transition-all shadow-[0_0_25px_rgba(16,185,129,0.4)] hover:shadow-[0_0_35px_rgba(16,185,129,0.6)] flex items-center justify-center gap-2 cursor-pointer active:scale-[0.99]"
                    >
                      <MessageSquare size={18} />
                      <span>Adquirir no Discord ({selectedPlan.priceFormatted})</span>
                      <ExternalLink size={16} />
                    </a>
                    <p className="text-[10px] text-center text-neutral-500 font-medium flex items-center justify-center gap-1.5">
                      <ShieldCheck size={12} className="text-emerald-400" />
                      Atendimento via ticket • discord.gg/wyz
                    </p>
                  </div>
                </>
              )}

              {/* ── STEP: creating ── */}
              {step === "creating" && (
                <div className="flex flex-col items-center justify-center py-16 gap-4">
                  <Loader2 size={40} className="animate-spin text-[var(--t-accent)]" />
                  <p className="text-sm text-neutral-400 font-medium">
                    Gerando seu PIX de {selectedPlan.priceFormatted}...
                  </p>
                </div>
              )}

              {/* ── STEP: pending (QRCode Pix) ── */}
              {step === "pending" && pix && (
                <motion.div
                  initial={{ opacity: 0, scale: 0.97 }}
                  animate={{ opacity: 1, scale: 1 }}
                  className="space-y-4"
                >
                  {/* QR Code */}
                  <div className="flex flex-col items-center gap-3">
                    <div className="relative p-[3px] rounded-[22px] bg-gradient-to-br from-[var(--t-accent)]/60 via-[var(--t-accent)]/20 to-transparent">
                      <div className="rounded-[19px] bg-white p-3">
                        {pix.qrCodeBase64 ? (
                          <img
                            src={
                              pix.qrCodeBase64.startsWith("data:image")
                                ? pix.qrCodeBase64
                                : `data:image/png;base64,${pix.qrCodeBase64}`
                            }
                            alt="QR Code PIX"
                            className="w-44 h-44 object-contain"
                          />
                        ) : (
                          <div className="w-44 h-44 flex items-center justify-center">
                            <QrCode size={120} className="text-neutral-300" />
                          </div>
                        )}
                      </div>
                    </div>

                    <span className="flex items-center gap-1.5 text-[11px] font-mono text-neutral-400">
                      <Clock size={14} className="text-[var(--t-accent)]" />
                      Expira em {formatCountdown()} •{" "}
                      <span className="flex items-center gap-1 text-emerald-400">
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                        aguardando pagamento
                      </span>
                    </span>
                  </div>

                  {/* Copia e Cola */}
                  <div>
                    <span className="text-xs font-bold text-white uppercase tracking-wider flex items-center gap-2 mb-2">
                      <QrCode size={16} className="text-emerald-400" />
                      PIX Copia e Cola
                    </span>
                    <button
                      type="button"
                      onClick={handleCopyBr}
                      className="w-full h-11 px-4 rounded-xl border border-emerald-500/30 bg-emerald-500/10 hover:bg-emerald-500/20 text-neutral-100 text-xs font-mono font-semibold flex items-center justify-center gap-2 transition-all group cursor-pointer"
                    >
                      {copiedBr ? (
                        <>
                          <Check size={16} className="text-emerald-400" />
                          <span className="text-emerald-400 font-bold">
                            PIX copiado! Pague no app do seu banco
                          </span>
                        </>
                      ) : (
                        <>
                          <span className="truncate max-w-[260px]">
                            {pix.brCode.slice(0, 32) || "Código PIX"}••••
                          </span>
                          <Copy size={16} className="text-emerald-400 shrink-0 group-hover:scale-110 transition-transform" />
                        </>
                      )}
                    </button>

                    <ol className="mt-3 space-y-1.5 px-1 text-[11px] text-neutral-400">
                      <li>1. Abra o app do seu banco e toque em <strong className="text-neutral-200">PIX</strong>.</li>
                      <li>2. Escolha <strong className="text-neutral-200">PIX Copia e Cola</strong> e cole o código (ou escaneie o QR).</li>
                      <li>3. Confirme <strong className="text-neutral-200">{selectedPlan.priceFormatted}</strong>. A liberação é automática.</li>
                    </ol>
                  </div>

                  {/* Actions */}
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={closeModal}
                      className="h-10 px-3 rounded-xl border border-white/10 bg-white/5 hover:bg-white/10 text-neutral-400 hover:text-white text-xs font-semibold flex items-center justify-center gap-2 transition-all cursor-pointer"
                    >
                      <X size={14} />
                      Fechar
                    </button>
                    <button
                      type="button"
                      onClick={handleCopyBr}
                      className="h-10 px-3 rounded-xl border border-emerald-500/30 bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-300 text-xs font-semibold flex items-center justify-center gap-2 transition-all cursor-pointer"
                    >
                      {copiedBr ? (
                        <>
                          <Check size={14} />
                          <span className="font-bold">Copiado!</span>
                        </>
                      ) : (
                        <>
                          <Copy size={14} />
                          Copiar código PIX
                        </>
                      )}
                    </button>
                  </div>
                </motion.div>
              )}

              {/* ── STEP: approved ── */}
              {step === "approved" && (
                <motion.div
                  initial={{ opacity: 0, scale: 0.95 }}
                  animate={{ opacity: 1, scale: 1 }}
                  className="space-y-4 py-2"
                >
                  <div className="flex flex-col items-center gap-3 text-center">
                    <motion.div
                      initial={{ scale: 0 }}
                      animate={{ scale: 1 }}
                      transition={{ type: "spring", damping: 12, stiffness: 200 }}
                    >
                      <CheckCircle2 size={64} className="text-emerald-400" />
                    </motion.div>

                    <h3 className="text-xl font-black text-white">
                      Pagamento Aprovado!
                    </h3>
                    <p className="text-xs text-neutral-400 max-w-[300px] leading-relaxed">
                      Sua assinatura <strong className="text-neutral-200">
                        {approvedInfo?.planName || selectedPlan.name}
                      </strong>{" "}
                      está ativa e liberada agora mesmo.
                      {approvedInfo?.expiresAt && (
                        <> Válida até <strong className="text-neutral-200">
                          {new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric" }).format(new Date(approvedInfo.expiresAt))}
                        </strong>.</>
                      )}
                    </p>

                    <div className="flex items-center gap-2 px-4 py-2.5 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 text-xs font-bold">
                      <CheckCircle2 size={14} />
                      {user?.hasActiveSubscription ? "Assinatura ativa nesta conta" : "Sincronizando status da conta..."}
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={closeModal}
                    className="w-full h-12 rounded-2xl font-bold text-xs sm:text-sm uppercase tracking-wider bg-white text-black hover:bg-neutral-200 transition-all flex items-center justify-center gap-2 cursor-pointer active:scale-[0.99]"
                  >
                    Começar a assistir
                    <ArrowRight size={15} />
                  </button>
                </motion.div>
              )}

              {/* ── STEP: error ── */}
              {step === "error" && (
                <div className="flex flex-col items-center gap-4 py-10 text-center">
                  <AlertCircle size={48} className="text-amber-400" />
                  <h3 className="text-base font-black text-white">
                    Algo deu errado
                  </h3>
                  <p className="text-xs text-neutral-400 max-w-[280px] leading-relaxed">
                    {payMsg}
                  </p>
                  <div className="grid grid-cols-2 gap-2 w-full sm:max-w-[380px]">
                    <button
                      type="button"
                      onClick={() => { setPayMsg(""); setStep("idle"); }}
                      className="h-10 px-3 rounded-xl bg-[var(--t-accent)] hover:bg-[var(--t-accent)] text-white text-xs font-black uppercase tracking-wider transition-all cursor-pointer active:scale-[0.98]"
                    >
                      Tentar novamente
                    </button>
                    <button
                      type="button"
                      onClick={closeModal}
                      className="h-10 px-3 rounded-xl border border-white/10 bg-white/5 hover:bg-white/10 text-neutral-300 hover:text-white text-xs font-semibold transition-all cursor-pointer"
                    >
                      Fechar
                    </button>
                  </div>
                </div>
              )}
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}

export default function PlanosPage() {
  return (
    <Suspense
      fallback={
        <div className="wyz-page min-h-screen bg-[var(--t-bg)] flex items-center justify-center text-white">
          <Loader2 className="animate-spin size-8 text-[var(--t-accent)]" />
        </div>
      }
    >
      <PlanosContent />
    </Suspense>
  );
}
