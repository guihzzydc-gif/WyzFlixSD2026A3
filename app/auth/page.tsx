"use client";

import { useEffect, useState } from "react";
import { toast } from "@/components/ui/sonner";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/hooks/use-auth";
import Link from "next/link";
import Image from "next/image";
import logoWyzFlix from "@/assets/logowyzflixsemfundo.png";
import { useRouter } from "next/navigation";
import dynamic from "next/dynamic";

const FoldText = dynamic(() => import("@/components/ui/fold-text"), { ssr: false });
const TextType = dynamic(() => import("@/components/ui/text-type"), { ssr: false });
import { 
  Mail, 
  Lock, 
  User, 
  Eye, 
  EyeOff, 
  Loader2, 
  ArrowRight,
  ArrowLeft,
  KeyRound,
  ShieldCheck,
  RotateCcw,
  CheckCircle2
} from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { BorderGlow } from "@/components/ui/border-glow";

const POSTERS_COL_1 = [
  "https://image.tmdb.org/t/p/w500/1g0dhYtq4irTY1GPXvft6k4YLjm.jpg",
  "https://image.tmdb.org/t/p/w500/7WsyChQLEftFiDOVTGkv3hFpyyt.jpg",
  "https://image.tmdb.org/t/p/w500/qJ2tW6WMUDux911r6m7haRef0WH.jpg",
  "https://image.tmdb.org/t/p/w500/kOVEVeg59E0wsnXmF9nrh6OmWII.jpg",
];

const POSTERS_COL_2 = [
  "https://image.tmdb.org/t/p/w500/gEU2QniE6E77NI6lCU6MxlNBvIx.jpg",
  "https://image.tmdb.org/t/p/w500/8Y43POKjjKDGI9MH89NW0NAzzp8.jpg",
  "https://image.tmdb.org/t/p/w500/tRS6jvPM9qPrrnx2KRp3ew96Yot.jpg",
  "https://image.tmdb.org/t/p/w500/or06FN3Dka5tukK1e9sl16pB3iy.jpg",
];

const POSTERS_COL_3 = [
  "https://image.tmdb.org/t/p/w500/9gk7adHYeDvHkCSEqAvQNLV5Uge.jpg",
  "https://image.tmdb.org/t/p/w500/rzRwTcFvttcN1ZpX2xv4j3tSdJu.jpg",
  "https://image.tmdb.org/t/p/w500/udDclJoHjfjb8Ekgsd4FDteOkCU.jpg",
  "https://image.tmdb.org/t/p/w500/c24sv2weTHPsmDa7jEMN0m2P3RT.jpg",
];

export default function AuthPage() {
  const [mode, setMode] = useState<"signin" | "signup" | "forgot_password">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [loading, setLoading] = useState(false);

  const [forgotStep, setForgotStep] = useState<"email" | "verify">("email");
  const [resetEmail, setResetEmail] = useState("");
  const [resetCode, setResetCode] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [resendCountdown, setResendCountdown] = useState(0);

  const router = useRouter();
  const { user } = useAuth();

  useEffect(() => {
    if (user) router.push("/profiles");
  }, [user, router]);

  useEffect(() => {
    if (resendCountdown <= 0) return;
    const timer = setInterval(() => {
      setResendCountdown((prev) => prev - 1);
    }, 1000);
    return () => clearInterval(timer);
  }, [resendCountdown]);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setLoading(true);
    try {
      const endpoint = mode === "signup" ? "/api/auth/signup" : "/api/auth/login";
      const payload = mode === "signup" ? { name, email, password } : { email, password };
      
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      
      const data = await res.json();
      
      if (!res.ok) {
        throw new Error(data.error || "Ocorreu um erro. Tente novamente.");
      }
      
      if (data.requiresVerification) {
        router.push("/auth/confirm-email");
        return;
      }
      toast.success(data.message || (mode === "signin" ? "Bem-vindo de volta!" : "Conta criada com sucesso!"));

      window.location.href = "/profiles";
    } catch (error: any) {
      toast.error(error.message || "Não foi possível continuar");
      setLoading(false);
    }
  };

  const handleSendResetCode = async (event?: React.FormEvent) => {
    if (event) event.preventDefault();
    const targetEmail = (resetEmail || email || "").trim();

    if (!targetEmail) {
      toast.error("Informe seu e-mail cadastrado.");
      return;
    }

    setLoading(true);
    try {
      const res = await fetch("/api/auth/forgot-password/send-code", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: targetEmail }),
      });

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || "Erro ao enviar código de verificação.");
      }

      setResetEmail(targetEmail);
      setForgotStep("verify");
      setResendCountdown(60);
      setResetCode("");
      toast.success(data.message || `Código de verificação enviado para ${targetEmail}!`);
    } catch (error: any) {
      toast.error(error.message || "Erro ao solicitar código de recuperação.");
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyAndReset = async (event: React.FormEvent) => {
    event.preventDefault();

    if (!resetCode || resetCode.trim().length !== 6) {
      toast.error("Informe o código de verificação de 6 dígitos.");
      return;
    }

    if (!newPassword || newPassword.length < 6) {
      toast.error("A nova senha deve ter no mínimo 6 caracteres.");
      return;
    }

    if (newPassword !== confirmPassword) {
      toast.error("As senhas digitadas não coincidem.");
      return;
    }

    setLoading(true);
    try {
      const res = await fetch("/api/auth/forgot-password/verify-and-reset", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: resetEmail,
          code: resetCode.trim(),
          newPassword,
        }),
      });

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || "Erro ao redefinir a senha.");
      }

      toast.success(data.message || "Senha redefinida com sucesso!");

      setEmail(resetEmail);
      setPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setResetCode("");
      setForgotStep("email");
      setMode("signin");
    } catch (error: any) {
      toast.error(error.message || "Não foi possível redefinir a senha.");
    } finally {
      setLoading(false);
    }
  };

  const openForgotPassword = () => {
    setResetEmail(email);
    setForgotStep("email");
    setMode("forgot_password");
  };

  return (
    <div className="wyz-page flex min-h-screen bg-black overflow-hidden font-sans select-none selection:bg-[var(--t-accent)] selection:text-white">
      <style dangerouslySetInnerHTML={{__html: `
        @keyframes scroll-up {
          0% { transform: translateY(0); }
          100% { transform: translateY(-50%); }
        }
        @keyframes scroll-down {
          0% { transform: translateY(-50%); }
          100% { transform: translateY(0); }
        }
        .animate-scroll-up {
          animation: scroll-up 42s linear infinite;
        }
        .animate-scroll-down {
          animation: scroll-down 42s linear infinite;
        }
      `}} />
      <div className="relative hidden w-1/2 overflow-hidden bg-black lg:block xl:w-7/12 h-screen">
        <div className="absolute inset-0 z-10 bg-gradient-to-r from-black/90 via-black/50 to-black pointer-events-none" />
        <div className="absolute inset-0 z-10 bg-gradient-to-b from-black/80 via-transparent to-black pointer-events-none" />
        <div className="absolute -left-32 top-1/3 z-10 w-96 h-96 rounded-full bg-[var(--t-accent)]/20 blur-[120px] pointer-events-none" />
        <div className="absolute left-1/3 bottom-10 z-10 w-80 h-80 rounded-full bg-[var(--t-accent)]/15 blur-[100px] pointer-events-none" />
        <div className="absolute left-6 top-8 z-20">
          <Link href="/" className="inline-flex items-center gap-1.5 group">
            <Image
              src={logoWyzFlix}
              alt="WyzFlix"
              width={68}
              height={68}
              className="h-16 w-auto object-contain drop-shadow-[0_0_20px_color-mix(in_srgb,_var(--t-accent)_60%,_transparent)] group-hover:scale-105 transition-transform duration-300"
              priority
            />
            <span className="wyz-display text-[28px] tracking-[0.14em] text-white font-bold group-hover:text-[var(--t-accent)] transition-colors duration-300">
              Flix
            </span>
          </Link>
        </div>
        <div className="absolute bottom-12 left-10 z-20 max-w-md">
          <h2 className="text-3xl xl:text-4xl font-extrabold text-white leading-tight tracking-tight drop-shadow-md">
            <FoldText
              text="Tudo que vale a pena assistir, num só lugar."
              splitBy="word"
              hinge="top"
              trigger="mount"
              duration={0.65}
              stagger={0.06}
              ease="power3.out"
              perspective={600}
            />
          </h2>
          <p className="mt-3 text-sm text-white/60 line-clamp-3 max-w-sm">
            <TextType
              text="Filmes em 4K, séries aclamadas e os animes mais assistidos do mundo, sem interrupções."
              speed={35}
              initialDelay={900}
              cursor={true}
              cursorChar="|"
              cursorBlinkSpeed={500}
              loop={false}
            />
          </p>
        </div>
        <div className="absolute inset-0 flex gap-5 p-4 opacity-50 hover:opacity-75 grayscale-[65%] hover:grayscale-[20%] transition-all duration-1000 -skew-y-3 scale-110">
          <div className="flex-1 flex flex-col gap-5 animate-scroll-up">
            {[...POSTERS_COL_1, ...POSTERS_COL_1].map((src, i) => (
              <div key={i} className="overflow-hidden rounded-2xl bg-neutral-900 border border-white/10 shadow-2xl flex-shrink-0">
                <img src={src} alt="Poster" className="w-full h-auto object-cover" />
              </div>
            ))}
          </div>
          <div className="flex-1 flex flex-col gap-5 animate-scroll-down">
            {[...POSTERS_COL_2, ...POSTERS_COL_2].map((src, i) => (
              <div key={i} className="overflow-hidden rounded-2xl bg-neutral-900 border border-white/10 shadow-2xl flex-shrink-0">
                <img src={src} alt="Poster" className="w-full h-auto object-cover" />
              </div>
            ))}
          </div>
          <div className="flex-1 flex flex-col gap-5 animate-scroll-up" style={{ animationDelay: '-12s' }}>
            {[...POSTERS_COL_3, ...POSTERS_COL_3].map((src, i) => (
              <div key={i} className="overflow-hidden rounded-2xl bg-neutral-900 border border-white/10 shadow-2xl flex-shrink-0">
                <img src={src} alt="Poster" className="w-full h-auto object-cover" />
              </div>
            ))}
          </div>
        </div>
      </div>
      <div className="wyz-auth-panel flex w-full flex-col items-center justify-center p-4 sm:p-6 lg:w-1/2 xl:w-5/12 relative min-h-screen">
        <div className="lg:hidden mb-6 text-center">
          <Link href="/" className="inline-flex items-center gap-1.5 justify-center group">
            <Image
              src={logoWyzFlix}
              alt="WyzFlix"
              width={56}
              height={56}
              className="h-12 w-auto object-contain drop-shadow-[0_0_20px_color-mix(in_srgb,_var(--t-accent)_60%,_transparent)]"
              priority
            />
            <span className="wyz-display text-2xl tracking-[0.14em] text-white font-bold">
              Flix
            </span>
          </Link>
        </div>
        <motion.div 
          initial={{ opacity: 0, y: 15 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, ease: "easeOut" }}
          className="w-full max-w-[440px]"
        >
          <BorderGlow
            glowColor="var(--t-accent)"
            glowSize={380}
            borderWidth={1.5}
            borderRadius="1.75rem"
            fillColor="var(--t-bg)"
            className="p-7 sm:p-9 shadow-2xl"
          >
            {mode !== "forgot_password" ? (
              <div className="mb-7 flex rounded-2xl bg-neutral-900/90 p-1 border border-white/5">
                <button
                  type="button"
                  onClick={() => setMode("signin")}
                  className={`relative flex-1 py-2.5 text-xs font-bold uppercase tracking-wider rounded-xl transition-all duration-200 cursor-pointer ${
                    mode === "signin" 
                      ? "text-[var(--t-on-accent)] shadow-lg shadow-[var(--t-accent)]/30" 
                      : "text-neutral-400 hover:text-white"
                  }`}
                >
                  {mode === "signin" && (
                    <motion.div
                      layoutId="auth-mode-pill"
                      className="absolute inset-0 rounded-xl bg-gradient-to-r from-[var(--t-accent)] to-[var(--t-accent)]"
                      transition={{ type: "spring", stiffness: 350, damping: 30 }}
                    />
                  )}
                  <span className="relative z-10">Entrar</span>
                </button>

                <button
                  type="button"
                  onClick={() => setMode("signup")}
                  className={`relative flex-1 py-2.5 text-xs font-bold uppercase tracking-wider rounded-xl transition-all duration-200 cursor-pointer ${
                    mode === "signup" 
                      ? "text-[var(--t-on-accent)] shadow-lg shadow-[var(--t-accent)]/30" 
                      : "text-neutral-400 hover:text-white"
                  }`}
                >
                  {mode === "signup" && (
                    <motion.div
                      layoutId="auth-mode-pill"
                      className="absolute inset-0 rounded-xl bg-gradient-to-r from-[var(--t-accent)] to-[var(--t-accent)]"
                      transition={{ type: "spring", stiffness: 350, damping: 30 }}
                    />
                  )}
                  <span className="relative z-10">Criar Conta</span>
                </button>
              </div>
            ) : (
              <div className="mb-6 flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => {
                    setMode("signin");
                    setForgotStep("email");
                  }}
                  className="flex items-center gap-1.5 text-xs text-neutral-400 hover:text-white transition-colors cursor-pointer bg-white/5 hover:bg-white/10 px-3 py-1.5 rounded-full border border-white/10"
                >
                  <ArrowLeft className="size-3.5" />
                  <span>Voltar ao Login</span>
                </button>

                <span className="text-[11px] font-bold text-[var(--t-accent)] uppercase tracking-widest bg-[var(--t-accent)]/15 px-2.5 py-0.5 rounded-full border border-[var(--t-accent)]/30">
                  {forgotStep === "email" ? "Etapa 1 de 2" : "Etapa 2 de 2"}
                </span>
              </div>
            )}
            <div className="mb-7 text-left">
              <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-white">
                {mode === "signin" && (
                  <>Entre no <span className="text-[var(--t-accent)] drop-shadow-[0_0_15px_color-mix(in_srgb,_var(--t-accent)_50%,_transparent)]">WyzFlix</span>.</>
                )}
                {mode === "signup" && (
                  <>Crie sua conta <span className="text-[var(--t-accent)] drop-shadow-[0_0_15px_color-mix(in_srgb,_var(--t-accent)_50%,_transparent)]">WyzFlix</span>.</>
                )}
                {mode === "forgot_password" && (
                  <>Redefinir <span className="text-[var(--t-accent)] drop-shadow-[0_0_15px_color-mix(in_srgb,_var(--t-accent)_50%,_transparent)]">Senha</span>.</>
                )}
              </h1>
              <p className="mt-2 text-xs sm:text-sm text-neutral-400 leading-relaxed">
                {mode === "signin" && "Acesse seu perfil para continuar de onde parou."}
                {mode === "signup" && "Cadastre-se para desfrutar de milhares de títulos em 4K."}
                {mode === "forgot_password" && forgotStep === "email" && "Informe seu e-mail cadastrado para enviarmos um código de verificação."}
                {mode === "forgot_password" && forgotStep === "verify" && (
                  <>Código enviado para <strong className="text-white font-semibold">{resetEmail}</strong>. Insira-o abaixo com sua nova senha.</>
                )}
              </p>
            </div>
            {mode !== "forgot_password" ? (
              <form onSubmit={submit} className="space-y-4">
                <AnimatePresence mode="wait">
                  {mode === "signup" && (
                    <motion.div 
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: "auto" }}
                      exit={{ opacity: 0, height: 0 }}
                      transition={{ duration: 0.2 }}
                      className="space-y-1.5"
                    >
                      <label htmlFor="name" className="text-xs font-medium text-neutral-300 block text-left">
                        Nome Completo
                      </label>
                      <div className="relative flex items-center group">
                        <User className="absolute left-3.5 size-4 text-neutral-500 group-focus-within:text-white pointer-events-none transition-colors" />
                        <input
                          id="name"
                          type="text"
                          required={mode === "signup"}
                          value={name}
                          onChange={(event) => setName(event.target.value)}
                          className="h-12 w-full rounded-xl border border-white/10 bg-neutral-900/70 hover:bg-neutral-900/90 focus:bg-black/90 pl-10 pr-4 text-white text-sm placeholder:text-neutral-500 focus:outline-none focus:border-[var(--t-accent)]/80 focus:ring-2 focus:ring-[var(--t-accent)]/20 transition-all shadow-inner"
                          placeholder="Ex: Rodrigo Fontes"
                        />
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
                <div className="space-y-1.5">
                  <label htmlFor="email" className="text-xs font-medium text-neutral-300 block text-left">
                    E-mail
                  </label>
                  <div className="relative flex items-center group">
                    <Mail className="absolute left-3.5 size-4 text-neutral-500 group-focus-within:text-white pointer-events-none transition-colors" />
                    <input
                      id="email"
                      type="email"
                      required
                      value={email}
                      onChange={(event) => setEmail(event.target.value)}
                      className="h-12 w-full rounded-xl border border-white/10 bg-neutral-900/70 hover:bg-neutral-900/90 focus:bg-black/90 pl-10 pr-4 text-white text-sm placeholder:text-neutral-500 focus:outline-none focus:border-[var(--t-accent)]/80 focus:ring-2 focus:ring-[var(--t-accent)]/20 transition-all shadow-inner"
                      placeholder="seuemail@exemplo.com"
                    />
                  </div>
                </div>
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label htmlFor="password" className="text-xs font-medium text-neutral-300 block">
                      Senha
                    </label>
                    {mode === "signin" && (
                      <button 
                        type="button" 
                        onClick={openForgotPassword}
                        className="text-xs text-neutral-400 hover:text-white transition-colors cursor-pointer"
                      >
                        Esqueceu a senha?
                      </button>
                    )}
                  </div>
                  <div className="relative flex items-center group">
                    <Lock className="absolute left-3.5 size-4 text-neutral-500 group-focus-within:text-white pointer-events-none transition-colors" />
                    <input
                      id="password"
                      type={showPassword ? "text" : "password"}
                      required
                      minLength={6}
                      value={password}
                      onChange={(event) => setPassword(event.target.value)}
                      className="h-12 w-full rounded-xl border border-white/10 bg-neutral-900/70 hover:bg-neutral-900/90 focus:bg-black/90 pl-10 pr-11 text-white text-sm placeholder:text-neutral-500 focus:outline-none focus:border-[var(--t-accent)]/80 focus:ring-2 focus:ring-[var(--t-accent)]/20 transition-all shadow-inner"
                      placeholder="••••••••"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      className="absolute right-3.5 p-1 text-neutral-500 hover:text-white transition-colors cursor-pointer"
                      aria-label={showPassword ? "Ocultar senha" : "Ver senha"}
                    >
                      {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                    </button>
                  </div>
                </div>
                {mode === "signin" && (
                  <div className="flex items-center justify-between pt-1">
                    <label className="flex items-center gap-2.5 cursor-pointer group select-none">
                      <input
                        type="checkbox"
                        checked={rememberMe}
                        onChange={(e) => setRememberMe(e.target.checked)}
                        className="size-4 rounded-md border border-white/20 bg-neutral-900 accent-[var(--t-accent)] cursor-pointer"
                      />
                      <span className="text-xs text-neutral-400 group-hover:text-neutral-200 transition-colors">
                        Lembrar de mim
                      </span>
                    </label>
                  </div>
                )}
                <Button 
                  type="submit" 
                  disabled={loading} 
                  className="mt-3 h-12 w-full rounded-xl bg-gradient-to-r from-[var(--t-accent)] via-[var(--t-accent)] to-[var(--t-accent)] hover:from-[var(--t-accent)] hover:via-[var(--t-accent)] hover:to-[var(--t-accent)] text-sm font-bold tracking-wide text-white shadow-lg shadow-[var(--t-accent)]/35 hover:shadow-[var(--t-accent)]/55 hover:scale-[1.01] active:scale-[0.99] transition-all duration-200 cursor-pointer"
                >
                  {loading ? (
                    <span className="flex items-center gap-2">
                      <Loader2 className="size-4 animate-spin text-white" />
                      {mode === "signin" ? "Entrando no WyzFlix..." : "Criando sua conta..."}
                    </span>
                  ) : (
                    <span className="flex items-center justify-center gap-2">
                      {mode === "signin" ? "Entrar na Conta" : "Criar conta"}
                      <ArrowRight className="size-4" />
                    </span>
                  )}
                </Button>
              </form>
            ) : (
              
              <div className="space-y-4">
                {forgotStep === "email" ? (
                  
                  <form onSubmit={handleSendResetCode} className="space-y-4">
                    <div className="space-y-1.5">
                      <label htmlFor="reset-email" className="text-xs font-medium text-neutral-300 block text-left">
                        E-mail Cadastrado
                      </label>
                      <div className="relative flex items-center group">
                        <Mail className="absolute left-3.5 size-4 text-neutral-500 group-focus-within:text-white pointer-events-none transition-colors" />
                        <input
                          id="reset-email"
                          type="email"
                          required
                          value={resetEmail}
                          onChange={(event) => setResetEmail(event.target.value)}
                          className="h-12 w-full rounded-xl border border-white/10 bg-neutral-900/70 hover:bg-neutral-900/90 focus:bg-black/90 pl-10 pr-4 text-white text-sm placeholder:text-neutral-500 focus:outline-none focus:border-[var(--t-accent)]/80 focus:ring-2 focus:ring-[var(--t-accent)]/20 transition-all shadow-inner"
                          placeholder="seuemail@exemplo.com"
                        />
                      </div>
                    </div>

                    <Button 
                      type="submit" 
                      disabled={loading || !resetEmail.trim()} 
                      className="mt-3 h-12 w-full rounded-xl bg-gradient-to-r from-[var(--t-accent)] via-[var(--t-accent)] to-[var(--t-accent)] hover:from-[var(--t-accent)] hover:via-[var(--t-accent)] hover:to-[var(--t-accent)] text-sm font-bold tracking-wide text-white shadow-lg shadow-[var(--t-accent)]/35 hover:shadow-[var(--t-accent)]/55 hover:scale-[1.01] active:scale-[0.99] transition-all duration-200 cursor-pointer disabled:opacity-50"
                    >
                      {loading ? (
                        <span className="flex items-center gap-2">
                          <Loader2 className="size-4 animate-spin text-white" />
                          Enviando código...
                        </span>
                      ) : (
                        <span className="flex items-center justify-center gap-2">
                          Enviar Código de Verificação
                          <ArrowRight className="size-4" />
                        </span>
                      )}
                    </Button>
                  </form>
                ) : (
                  
                  <form onSubmit={handleVerifyAndReset} className="space-y-4">
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between">
                        <label htmlFor="reset-code" className="text-xs font-medium text-neutral-300 block text-left">
                          Código de Verificação (6 dígitos)
                        </label>
                        <button
                          type="button"
                          onClick={() => setForgotStep("email")}
                          className="text-[11px] text-[var(--t-accent)] hover:text-[var(--t-accent)] underline transition-colors cursor-pointer"
                        >
                          Trocar e-mail
                        </button>
                      </div>

                      <div className="relative flex items-center group">
                        <KeyRound className="absolute left-3.5 size-4 text-neutral-500 group-focus-within:text-[var(--t-accent)] pointer-events-none transition-colors" />
                        <input
                          id="reset-code"
                          type="text"
                          required
                          maxLength={6}
                          value={resetCode}
                          onChange={(event) => setResetCode(event.target.value.replace(/\D/g, ""))}
                          className="h-12 w-full rounded-xl border border-white/15 bg-neutral-900/80 hover:bg-neutral-900 focus:bg-black pl-10 pr-4 text-white text-base font-mono font-bold tracking-[0.3em] placeholder:text-neutral-600 placeholder:tracking-normal focus:outline-none focus:border-[var(--t-accent)] focus:ring-2 focus:ring-[var(--t-accent)]/25 transition-all shadow-inner text-center"
                          placeholder="123456"
                          autoFocus
                        />
                      </div>
                    </div>
                    <div className="space-y-1.5">
                      <label htmlFor="new-password" className="text-xs font-medium text-neutral-300 block text-left">
                        Nova Senha
                      </label>
                      <div className="relative flex items-center group">
                        <Lock className="absolute left-3.5 size-4 text-neutral-500 group-focus-within:text-white pointer-events-none transition-colors" />
                        <input
                          id="new-password"
                          type={showNewPassword ? "text" : "password"}
                          required
                          minLength={6}
                          value={newPassword}
                          onChange={(event) => setNewPassword(event.target.value)}
                          className="h-12 w-full rounded-xl border border-white/10 bg-neutral-900/70 hover:bg-neutral-900/90 focus:bg-black/90 pl-10 pr-11 text-white text-sm placeholder:text-neutral-500 focus:outline-none focus:border-[var(--t-accent)]/80 focus:ring-2 focus:ring-[var(--t-accent)]/20 transition-all shadow-inner"
                          placeholder="Mínimo de 6 caracteres"
                        />
                        <button
                          type="button"
                          onClick={() => setShowNewPassword(!showNewPassword)}
                          className="absolute right-3.5 p-1 text-neutral-500 hover:text-white transition-colors cursor-pointer"
                          aria-label={showNewPassword ? "Ocultar senha" : "Ver senha"}
                        >
                          {showNewPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                        </button>
                      </div>
                    </div>
                    <div className="space-y-1.5">
                      <label htmlFor="confirm-password" className="text-xs font-medium text-neutral-300 block text-left">
                        Confirmar Nova Senha
                      </label>
                      <div className="relative flex items-center group">
                        <ShieldCheck className="absolute left-3.5 size-4 text-neutral-500 group-focus-within:text-white pointer-events-none transition-colors" />
                        <input
                          id="confirm-password"
                          type={showConfirmPassword ? "text" : "password"}
                          required
                          minLength={6}
                          value={confirmPassword}
                          onChange={(event) => setConfirmPassword(event.target.value)}
                          className="h-12 w-full rounded-xl border border-white/10 bg-neutral-900/70 hover:bg-neutral-900/90 focus:bg-black/90 pl-10 pr-11 text-white text-sm placeholder:text-neutral-500 focus:outline-none focus:border-[var(--t-accent)]/80 focus:ring-2 focus:ring-[var(--t-accent)]/20 transition-all shadow-inner"
                          placeholder="Repita a nova senha"
                        />
                        <button
                          type="button"
                          onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                          className="absolute right-3.5 p-1 text-neutral-500 hover:text-white transition-colors cursor-pointer"
                          aria-label={showConfirmPassword ? "Ocultar senha" : "Ver senha"}
                        >
                          {showConfirmPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                        </button>
                      </div>
                    </div>
                    <div className="flex items-center justify-between text-xs pt-1">
                      <span className="text-neutral-400">Não recebeu o código?</span>
                      {resendCountdown > 0 ? (
                        <span className="text-neutral-500 font-mono text-[11px]">
                          Reenviar em {resendCountdown}s
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleSendResetCode()}
                          disabled={loading}
                          className="text-[var(--t-accent)] hover:text-[var(--t-accent)] font-semibold transition-colors cursor-pointer flex items-center gap-1"
                        >
                          <RotateCcw className="size-3" />
                          Reenviar código
                        </button>
                      )}
                    </div>

                    <Button 
                      type="submit" 
                      disabled={loading || resetCode.length !== 6 || newPassword.length < 6 || !confirmPassword} 
                      className="mt-3 h-12 w-full rounded-xl bg-gradient-to-r from-[var(--t-accent)] via-[var(--t-accent)] to-[var(--t-accent)] hover:from-[var(--t-accent)] hover:via-[var(--t-accent)] hover:to-[var(--t-accent)] text-sm font-bold tracking-wide text-white shadow-lg shadow-[var(--t-accent)]/35 hover:shadow-[var(--t-accent)]/55 hover:scale-[1.01] active:scale-[0.99] transition-all duration-200 cursor-pointer disabled:opacity-50"
                    >
                      {loading ? (
                        <span className="flex items-center gap-2">
                          <Loader2 className="size-4 animate-spin text-white" />
                          Salvando nova senha...
                        </span>
                      ) : (
                        <span className="flex items-center justify-center gap-2">
                          <CheckCircle2 className="size-4" />
                          Redefinir Senha
                        </span>
                      )}
                    </Button>
                  </form>
                )}
              </div>
            )}
            <div className="relative my-6">
              <div className="absolute inset-0 flex items-center">
                <span className="w-full border-t border-white/10" />
              </div>
              <div className="relative flex justify-center text-xs">
                <span className="bg-[var(--t-bg)] px-3 text-[11px] uppercase tracking-widest text-neutral-500 font-semibold">
                  {mode === "signin" ? "ou crie uma conta" : mode === "signup" ? "já é cadastrado?" : "lembra sua senha?"}
                </span>
              </div>
            </div>
            <div className="text-center">
              {mode === "forgot_password" ? (
                <button
                  type="button"
                  onClick={() => {
                    setMode("signin");
                    setForgotStep("email");
                  }}
                  className="text-xs text-neutral-400 hover:text-white transition-colors cursor-pointer"
                >
                  Lembrou sua senha?{" "}
                  <span className="font-bold text-[var(--t-accent)] hover:text-[var(--t-accent)] underline underline-offset-4 decoration-[var(--t-accent)]/50 transition-colors">
                    Fazer Login
                  </span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setMode(mode === "signin" ? "signup" : "signin")}
                  className="text-xs text-neutral-400 hover:text-white transition-colors cursor-pointer"
                >
                  {mode === "signin" ? "Ainda não possui uma conta? " : "Já possui uma conta ativa? "}
                  <span className="font-bold text-[var(--t-accent)] hover:text-[var(--t-accent)] underline underline-offset-4 decoration-[var(--t-accent)]/50 transition-colors">
                    {mode === "signin" ? "Cadastre-se gratuitamente" : "Entrar agora"}
                  </span>
                </button>
              )}
            </div>
          </BorderGlow>
        </motion.div>
      </div>
    </div>
  );
}
