"use client";

import { useState, useEffect, Suspense } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import { Tv, ShieldCheck, CheckCircle2, AlertCircle, Loader2, ArrowRight, XCircle, Sparkles } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

interface DeviceInfo {
  userCode: string;
  deviceName: string;
  platform: string;
  expiresAt: string;
}

function TvPairingContent() {
  const searchParams = useSearchParams();
  const router = useRouter();

  const codeParam = searchParams.get("code") || "";
  const [code, setCode] = useState("");
  const [loading, setLoading] = useState(false);
  const [fetchingDevice, setFetchingDevice] = useState(false);
  const [deviceInfo, setDeviceInfo] = useState<DeviceInfo | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  // Formata o código automaticamente no padrão ABCD-EFGH
  const formatInputCode = (val: string) => {
    const clean = val.replace(/[^A-Za-z0-9]/g, "").toUpperCase().slice(0, 8);
    if (clean.length > 4) {
      return `${clean.slice(0, 4)}-${clean.slice(4)}`;
    }
    return clean;
  };

  const fetchDeviceDetails = async (inputCode: string) => {
    const clean = inputCode.replace(/[^A-Za-z0-9]/g, "").toUpperCase();
    if (clean.length < 8) return;

    setFetchingDevice(true);
    setError(null);
    try {
      const res = await fetch(`/api/tv/device/authorize?code=${clean}`);
      const json = await res.json();
      if (json.success && json.data) {
        setDeviceInfo(json.data);
      } else {
        setDeviceInfo(null);
        setError(json.error || "Código inválido ou expirado.");
      }
    } catch {
      setError("Erro de conexão ao verificar código.");
    } finally {
      setFetchingDevice(false);
    }
  };

  useEffect(() => {
    if (codeParam) {
      const formatted = formatInputCode(codeParam);
      setCode(formatted);
      fetchDeviceDetails(formatted);
    }
  }, [codeParam]);

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const formatted = formatInputCode(e.target.value);
    setCode(formatted);
    setError(null);

    const clean = formatted.replace(/[^A-Za-z0-9]/g, "");
    if (clean.length === 8) {
      fetchDeviceDetails(formatted);
    } else {
      setDeviceInfo(null);
    }
  };

  const handleAuthorize = async () => {
    if (!code) return;
    setLoading(true);
    setError(null);

    try {
      const res = await fetch("/api/tv/device/authorize", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          userCode: code,
          action: "authorize",
        }),
      });

      const json = await res.json();
      if (json.success) {
        setSuccess(true);
        toast.success("Dispositivo conectado com sucesso!");
        setTimeout(() => {
          router.push("/");
        }, 3500);
      } else {
        setError(json.error || "Não foi possível autorizar o dispositivo.");
        toast.error(json.error || "Erro ao autorizar");
      }
    } catch {
      setError("Erro ao conectar com o servidor.");
    } finally {
      setLoading(false);
    }
  };

  const handleDeny = async () => {
    if (!code) return;
    setLoading(true);
    try {
      await fetch("/api/tv/device/authorize", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          userCode: code,
          action: "deny",
        }),
      });
      toast.info("Conexão recusada.");
      setDeviceInfo(null);
      setCode("");
    } catch {
      toast.error("Erro ao processar solicitação.");
    } finally {
      setLoading(false);
    }
  };

  const platformLabels: Record<string, string> = {
    "android-tv": "Android TV / Google TV",
    "google-tv": "Google TV",
    tizen: "Samsung Smart TV (Tizen)",
    webos: "LG Smart TV (webOS)",
    tvos: "Apple TV (tvOS)",
    desktop: "WyzFlix Desktop",
    web: "Navegador Web",
  };

  return (
    <div className="min-h-screen bg-[var(--t-bg)] text-white flex flex-col items-center justify-center p-4 relative overflow-hidden">
      {/* Background Ambient Glow */}
      <div className="absolute top-1/4 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[600px] h-[350px] bg-[var(--t-accent)]/15 blur-[120px] rounded-full pointer-events-none" />

      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4 }}
        className="w-full max-w-md bg-neutral-900/80 border border-white/10 rounded-3xl p-6 sm:p-8 backdrop-blur-2xl shadow-2xl relative z-10"
      >
        {/* Header */}
        <div className="flex flex-col items-center text-center mb-6">
          <div className="size-14 rounded-2xl bg-white/5 border border-white/10 flex items-center justify-center mb-4 shadow-inner">
            <Tv className="size-7 text-[var(--t-accent)]" />
          </div>
          <h1 className="text-xl sm:text-2xl font-black tracking-tight text-white flex items-center gap-2">
            Conectar Dispositivo
            <Sparkles className="size-4 text-[var(--t-accent)]" />
          </h1>
          <p className="text-xs sm:text-sm text-neutral-400 mt-1 max-w-xs">
            Digite o código exibido na tela da sua TV para liberar o acesso à sua conta.
          </p>
        </div>

        {/* Success State */}
        <AnimatePresence mode="wait">
          {success ? (
            <motion.div
              key="success"
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ opacity: 0 }}
              className="flex flex-col items-center text-center py-6 space-y-4"
            >
              <div className="size-16 rounded-full bg-emerald-500/20 border border-emerald-500/30 flex items-center justify-center text-emerald-400 shadow-[0_0_30px_rgba(16,185,129,0.3)]">
                <CheckCircle2 className="size-9" />
              </div>
              <div>
                <h3 className="text-lg font-bold text-white">TV Conectada com Sucesso!</h3>
                <p className="text-xs text-neutral-400 mt-1">
                  Sua TV já foi autenticada e pode começar a transmitir imediatamente.
                </p>
              </div>
              <p className="text-[11px] text-neutral-500 animate-pulse">
                Redirecionando para o início em instantes...
              </p>
            </motion.div>
          ) : (
            <motion.div key="form" className="space-y-5">
              {/* Code Input */}
              <div className="space-y-2">
                <label className="text-xs font-semibold text-neutral-300 block">
                  Código de 8 dígitos da TV
                </label>
                <div className="relative">
                  <Input
                    type="text"
                    value={code}
                    onChange={handleInputChange}
                    placeholder="Ex: K7F2-XP9D"
                    maxLength={9}
                    className="h-14 bg-black/60 border-white/15 focus:border-[var(--t-accent)] text-center font-mono text-xl sm:text-2xl font-extrabold tracking-widest uppercase text-white rounded-xl shadow-inner placeholder:text-neutral-600 placeholder:text-base placeholder:tracking-normal placeholder:font-sans"
                    disabled={loading}
                    autoFocus
                  />
                  {fetchingDevice && (
                    <div className="absolute right-4 top-1/2 -translate-y-1/2">
                      <Loader2 className="size-5 text-[var(--t-accent)] animate-spin" />
                    </div>
                  )}
                </div>
              </div>

              {/* Error Message */}
              {error && (
                <motion.div
                  initial={{ opacity: 0, y: -5 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="flex items-center gap-2 p-3 rounded-xl bg-red-500/10 border border-red-500/20 text-red-400 text-xs font-medium"
                >
                  <AlertCircle className="size-4 shrink-0" />
                  <span>{error}</span>
                </motion.div>
              )}

              {/* Device Preview Card */}
              {deviceInfo && (
                <motion.div
                  initial={{ opacity: 0, scale: 0.95 }}
                  animate={{ opacity: 1, scale: 1 }}
                  className="p-4 rounded-2xl bg-white/[0.03] border border-white/10 space-y-3"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-neutral-400">
                      Dispositivo Identificado
                    </span>
                    <span className="px-2 py-0.5 rounded-full bg-[var(--t-accent)]/20 border border-[var(--t-accent)]/30 text-[10px] font-extrabold text-[var(--t-accent)] uppercase">
                      Pendente
                    </span>
                  </div>

                  <div className="flex items-center gap-3">
                    <div className="size-10 rounded-xl bg-white/5 flex items-center justify-center text-white shrink-0">
                      <Tv className="size-5" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-white truncate">
                        {deviceInfo.deviceName || "WyzFlix TV"}
                      </p>
                      <p className="text-xs text-neutral-400 truncate">
                        {platformLabels[deviceInfo.platform] || deviceInfo.platform}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 text-[11px] text-neutral-400 pt-1 border-t border-white/5">
                    <ShieldCheck className="size-3.5 text-emerald-400 shrink-0" />
                    <span>Conexão segura criptografada (OAuth 2.0 Device Flow)</span>
                  </div>
                </motion.div>
              )}

              {/* Action Buttons */}
              <div className="flex flex-col gap-2 pt-2">
                <Button
                  onClick={handleAuthorize}
                  disabled={loading || !deviceInfo}
                  className="h-12 w-full bg-gradient-to-r from-[var(--t-accent)] to-[var(--t-accent)] hover:from-[var(--t-accent)] hover:to-[var(--t-accent)] text-white font-bold rounded-xl shadow-[0_0_20px_color-mix(in_srgb,_var(--t-accent)_40%,_transparent)] transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {loading ? (
                    <Loader2 className="size-5 animate-spin" />
                  ) : (
                    <span className="flex items-center gap-2">
                      Autorizar Dispositivo
                      <ArrowRight className="size-4" />
                    </span>
                  )}
                </Button>

                {deviceInfo && (
                  <Button
                    variant="ghost"
                    onClick={handleDeny}
                    disabled={loading}
                    className="h-10 w-full text-neutral-400 hover:text-white hover:bg-white/5 text-xs font-semibold rounded-xl"
                  >
                    Recusar Conexão
                  </Button>
                )}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </motion.div>
    </div>
  );
}

export default function TvPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[var(--t-bg)] flex items-center justify-center">
          <Loader2 className="size-8 text-[var(--t-accent)] animate-spin" />
        </div>
      }
    >
      <TvPairingContent />
    </Suspense>
  );
}
