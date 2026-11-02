"use client";

import { useState, Suspense } from "react";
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
  X
} from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { toast } from "@/components/ui/sonner";
import { cn } from "@/lib/utils";

function DiscordIcon({ className = "w-4 h-4" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="currentColor">
      <path d="M20.317 4.37a19.791 19.791 0 0 0-4.885-1.515.074.074 0 0 0-.079.037c-.21.375-.444.864-.608 1.25a18.27 18.27 0 0 0-5.487 0 12.64 12.64 0 0 0-.617-1.25.077.077 0 0 0-.079-.037A19.736 19.736 0 0 0 3.677 4.37a.07.07 0 0 0-.032.027C.533 9.046-.32 13.58.099 18.057a.082.082 0 0 0 .031.057 19.9 19.9 0 0 0 5.993 3.03.078.078 0 0 0 .084-.028 14.09 14.09 0 0 0 1.226-1.994.076.076 0 0 0-.041-.106 13.107 13.107 0 0 1-1.872-.892.077.077 0 0 1-.008-.128 10.2 10.2 0 0 0 .372-.292.074.074 0 0 1 .077-.01c3.928 1.793 8.18 1.793 12.062 0a.074.074 0 0 1 .078.01c.12.098.246.198.373.292a.077.077 0 0 1-.006.127 12.299 12.299 0 0 1-1.873.892.077.077 0 0 0-.041.107c.36.698.772 1.362 1.225 1.993a.076.076 0 0 0 .084.028 19.839 19.839 0 0 0 6.002-3.03.077.077 0 0 0 .032-.054c.5-5.177-.838-9.674-3.549-13.66a.061.061 0 0 0-.031-.03z" />
    </svg>
  );
}

const DISCORD_INVITE_URL = "https://discord.gg/wyz";

function PlanosContent() {
  const { user } = useAuth();

  const [selectedPlan, setSelectedPlan] = useState<Plan>(AVAILABLE_PLANS[1] || AVAILABLE_PLANS[0]!); // Default: 2 Telas
  const [modalOpen, setModalOpen] = useState(false);
  const [copiedOrder, setCopiedOrder] = useState(false);
  const [copiedInvite, setCopiedInvite] = useState(false);

  const handleOpenTicketModal = (plan: Plan) => {
    setSelectedPlan(plan);
    setModalOpen(true);
    setCopiedOrder(false);
    setCopiedInvite(false);
  };

  const handleCopyOrder = () => {
    const userIdentifier = user?.name 
      ? `${user.name}${user.email ? ` (${user.email})` : ""}` 
      : (user?.email || "A definir no ticket");

    const orderText = [
      `👋 Olá equipe Wyz Bots!`,
      `Gostaria de adquirir uma assinatura no WyzFlix:`,
      `• Plano: ${selectedPlan.name} (${selectedPlan.priceFormatted}/mês)`,
      `• Telas Simultâneas: ${selectedPlan.screens} tela(s)`,
      `• Qualidade: ${selectedPlan.quality}`,
      `• Conta WyzFlix: ${userIdentifier}`,
      ``,
      `Poderiam me orientar com o pagamento e a ativação do meu acesso? Obrigado!`,
    ].join("\n");

    navigator.clipboard.writeText(orderText);
    setCopiedOrder(true);
    toast.success("Dados do pedido copiados para a área de transferência!");
    setTimeout(() => setCopiedOrder(false), 2500);
  };

  const handleCopyInvite = () => {
    navigator.clipboard.writeText(DISCORD_INVITE_URL);
    setCopiedInvite(true);
    toast.success("Link do Discord copiado!");
    setTimeout(() => setCopiedInvite(false), 2000);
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
            Desbloqueie acesso instantâneo a milhares de filmes, séries, animes e lançamentos em alta resolução. Ativação oficial via Ticket na Wyz Bots.
          </p>

          {user?.hasActiveSubscription && (
            <div className="inline-flex items-center gap-2.5 px-4 py-2 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 text-xs font-bold">
              <CheckCircle2 size={16} />
              <span>Você já possui um plano ativo ({user.subscription?.planName}). Você pode renovar ou alterar seu plano abrindo um ticket.</span>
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
                  <button
                    onClick={() => handleOpenTicketModal(plan)}
                    className={cn(
                      "w-full h-12 rounded-2xl font-black text-xs uppercase tracking-wider transition-all flex items-center justify-center gap-2 cursor-pointer shadow-lg active:scale-[0.98]",
                      isPopular
                        ? "bg-gradient-to-r from-[var(--t-accent)] via-[var(--t-accent)] to-[var(--t-accent)] hover:from-[var(--t-accent)] hover:to-[var(--t-accent)] text-white shadow-[var(--t-accent)]/30 ring-1 ring-white/20"
                        : "bg-white text-black hover:bg-neutral-200 shadow-white/5"
                    )}
                  >
                    <MessageSquare size={16} />
                    <span>Adquirir via Ticket</span>
                    <ArrowRight size={14} className="opacity-70" />
                  </button>
                  <p className="text-[10px] text-center text-neutral-400 font-medium flex items-center justify-center gap-1.5">
                    <ShieldCheck size={12} className="text-emerald-400" />
                    <span>Atendimento oficial Wyz Bots</span>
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
              <h4 className="text-sm font-bold text-white">Ativação Rápida</h4>
              <p className="text-xs text-neutral-400">Liberação assistida pela equipe Wyz Bots logo após o ticket.</p>
            </div>
          </div>

          <div className="flex items-center gap-4">
            <div className="size-12 rounded-2xl bg-[var(--t-accent)]/15 border border-[var(--t-accent)]/30 flex items-center justify-center text-[var(--t-accent)] shrink-0">
              <MessageSquare size={22} />
            </div>
            <div>
              <h4 className="text-sm font-bold text-white">Atendimento Oficial</h4>
              <p className="text-xs text-neutral-400">Suporte humanizado direto pelo Discord (discord.gg/wyz).</p>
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
              q: "Como funciona a compra e ativação via Ticket?",
              a: "Ao clicar em 'Adquirir via Ticket', você é encaminhado para o Discord oficial da Wyz Bots (discord.gg/wyz). Lá você abre um ticket de atendimento para solicitar seu plano e nossa equipe fornece o método de pagamento e realiza a ativação imediata do seu acesso."
            },
            {
              q: "Quais formas de pagamento são aceitas no Ticket?",
              a: "Você pode pagar via PIX ou Cartão diretamente pelo atendimento no Discord com total segurança e confirmação em tempo real com nossa equipe."
            },
            {
              q: "Quantas telas posso assistir simultaneamente?",
              a: "O número de telas varia de acordo com o plano escolhido: 1 tela no Plano Básico, 2 telas no Plano Padrão e até 5 telas simultâneas no Plano Família VIP."
            },
            {
              q: "O acesso expira automaticamente?",
              a: "Sim, os planos duram 30 dias a partir da data de ativação. Você pode renovar facilmente abrindo um novo ticket na Wyz Bots sem fidelidade."
            }
          ].map((item, idx) => (
            <div key={idx} className="p-5 rounded-2xl bg-neutral-950/70 border border-white/10">
              <h4 className="text-sm font-bold text-white mb-2">{item.q}</h4>
              <p className="text-xs text-neutral-400 leading-relaxed">{item.a}</p>
            </div>
          ))}
        </div>
      </main>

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
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-[var(--t-accent)]/20 text-[var(--t-accent)] border border-[var(--t-accent)]/30 uppercase">
                        Via Ticket
                      </span>
                    </div>
                    <p className="text-xs text-neutral-400">Atendimento oficial no Discord da Wyz Bots</p>
                  </div>
                </div>

                <button
                  onClick={() => setModalOpen(false)}
                  className="p-2 rounded-xl bg-white/5 border border-white/10 hover:bg-white/10 text-neutral-400 hover:text-white transition-all cursor-pointer"
                  title="Fechar"
                >
                  <X size={18} />
                </button>
              </div>

              {/* Plan Summary Card */}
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
                    {user ? (user.name || user.email) : "Não conectado (informar no ticket)"}
                  </span>
                </div>
              </div>

              {/* Step by Step Discord Box */}
              <div className="rounded-2xl border border-[var(--t-accent)]/30 bg-[var(--t-accent)]/10 p-4 sm:p-5 space-y-3 mb-5">
                <div className="flex items-center gap-2.5 text-[var(--t-accent)]">
                  <MessageSquare size={18} className="shrink-0" />
                  <h4 className="text-xs sm:text-sm font-bold tracking-tight text-white uppercase">
                    Como adquirir na Wyz Bots:
                  </h4>
                </div>

                <div className="space-y-2.5 text-xs text-neutral-300 leading-relaxed">
                  <div className="flex items-start gap-2.5">
                    <span className="flex items-center justify-center size-5 rounded-full bg-[var(--t-accent)]/25 text-[var(--t-accent)] font-mono font-bold text-[11px] shrink-0 mt-0.5">
                      1
                    </span>
                    <p>
                      Entre no servidor oficial da Wyz Bots no Discord através do link{" "}
                      <strong className="text-white font-mono">discord.gg/wyz</strong>.
                    </p>
                  </div>

                  <div className="flex items-start gap-2.5">
                    <span className="flex items-center justify-center size-5 rounded-full bg-[var(--t-accent)]/25 text-[var(--t-accent)] font-mono font-bold text-[11px] shrink-0 mt-0.5">
                      2
                    </span>
                    <p>
                      Acesse a categoria de atendimento e abra um ticket de{" "}
                      <strong className="text-white">Compra / WyzFlix</strong>.
                    </p>
                  </div>

                  <div className="flex items-start gap-2.5">
                    <span className="flex items-center justify-center size-5 rounded-full bg-[var(--t-accent)]/25 text-[var(--t-accent)] font-mono font-bold text-[11px] shrink-0 mt-0.5">
                      3
                    </span>
                    <p>
                      Envie os dados do pedido. Nossa equipe prestará suporte humanizado, fornecerá a forma de pagamento (PIX ou Cartão) e ativará sua conta na hora!
                    </p>
                  </div>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="space-y-2.5">
                {/* Primary Discord Ticket Button */}
                <a
                  href={DISCORD_INVITE_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full block"
                >
                  <button
                    type="button"
                    className="w-full h-12 rounded-2xl font-bold text-xs sm:text-sm uppercase tracking-wider bg-[var(--t-accent)] hover:bg-[var(--t-accent)] text-white transition-all shadow-[0_0_25px_color-mix(in_srgb,_var(--t-accent)_40%,_transparent)] hover:shadow-[0_0_35px_color-mix(in_srgb,_var(--t-accent)_60%,_transparent)] flex items-center justify-center gap-2 cursor-pointer active:scale-[0.99]"
                  >
                    <DiscordIcon className="size-5" />
                    <span>Abrir Ticket na Wyz Bots</span>
                    <ExternalLink size={15} className="opacity-80" />
                  </button>
                </a>

                {/* Secondary Actions */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={handleCopyOrder}
                    className="h-10 px-3 rounded-xl border border-white/10 bg-white/5 hover:bg-white/10 text-neutral-300 hover:text-white text-xs font-semibold flex items-center justify-center gap-2 transition-all cursor-pointer"
                  >
                    {copiedOrder ? (
                      <>
                        <Check size={14} className="text-emerald-400" />
                        <span className="text-emerald-400 font-bold">Pedido Copiado!</span>
                      </>
                    ) : (
                      <>
                        <Copy size={14} />
                        <span>Copiar Dados do Pedido</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={handleCopyInvite}
                    className="h-10 px-3 rounded-xl border border-white/10 bg-white/5 hover:bg-white/10 text-neutral-300 hover:text-white text-xs font-semibold flex items-center justify-center gap-2 transition-all font-mono cursor-pointer"
                  >
                    {copiedInvite ? (
                      <>
                        <Check size={14} className="text-emerald-400" />
                        <span className="text-emerald-400 font-bold">Convite Copiado!</span>
                      </>
                    ) : (
                      <>
                        <Copy size={14} />
                        <span>discord.gg/wyz</span>
                      </>
                    )}
                  </button>
                </div>
              </div>

              {/* Close Footer */}
              <div className="pt-4 border-t border-white/10 mt-4 flex justify-end">
                <button
                  onClick={() => setModalOpen(false)}
                  className="px-5 py-2 rounded-xl text-xs font-bold text-neutral-400 hover:text-white hover:bg-white/10 transition-all cursor-pointer"
                >
                  Fechar
                </button>
              </div>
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
