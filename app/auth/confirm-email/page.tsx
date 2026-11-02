"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { ArrowLeft, ArrowRight, Loader2, ShieldCheck } from "lucide-react";
import logo from "@/assets/logowyzflixsemfundo.png";

export default function ConfirmEmailPage() {
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);
  const [ready, setReady] = useState(false);
  const [countdown, setCountdown] = useState(60);

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const response = await fetch("/api/auth/confirm-email", { signal: controller.signal, cache: "no-store" });
        const data = await response.json();
        if (!response.ok) throw new Error(data.error);
        setEmail(data.email);
        setReady(true);
      } catch (error) {
        if (!controller.signal.aborted) setError(error instanceof Error ? error.message : "Não foi possível carregar seu cadastro.");
      }
    }
    void load();
    return () => controller.abort();
  }, []);

  useEffect(() => {
    if (countdown <= 0) return;
    const timer = setTimeout(() => setCountdown(value => value - 1), 1000);
    return () => clearTimeout(timer);
  }, [countdown]);

  async function confirm(resend = false) {
    if (loading) return;
    setLoading(true);
    setError("");
    setMessage("");
    try {
      const response = await fetch("/api/auth/confirm-email", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(resend ? { action: "resend" } : { code }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Não foi possível confirmar seu e-mail.");
      if (resend) {
        setCode("");
        setCountdown(60);
        setMessage(data.message);
      } else {
        window.location.href = "/profiles";
      }
    } catch (error) {
      setError(error instanceof Error ? error.message : "Não foi possível conectar. Tente novamente.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="wyz-page flex min-h-screen items-center justify-center bg-[var(--t-bg)] px-5 py-12 text-white">
      <div className="w-full max-w-md">
        <Link href="/auth" className="mx-auto mb-10 block w-40">
          <Image src={logo} alt="WyzFlix" priority className="h-auto w-full" />
        </Link>
        <section className="rounded-2xl border border-white/10 bg-[var(--t-surface)] p-7 sm:p-9">
          <h1 className="text-3xl font-bold tracking-tight">Confirme seu e-mail</h1>
          <p className="mt-4 text-sm leading-6 text-neutral-400">
            {email ? <>Enviamos um código para <strong className="break-all font-medium text-white">{email}</strong>. Digite abaixo para concluir seu cadastro.</> : "Estamos buscando os dados do seu cadastro."}
          </p>
          <form onSubmit={event => { event.preventDefault(); void confirm(); }} className="mt-7 space-y-4">
            <label htmlFor="code" className="block text-xs font-medium text-neutral-300">Código de confirmação</label>
            <input id="code" type="text" inputMode="numeric" autoComplete="one-time-code" autoFocus maxLength={6} pattern="[0-9]{6}" required disabled={!ready || loading} value={code} onChange={event => setCode(event.target.value.replace(/\D/g, ""))} placeholder="000000" className="h-16 w-full rounded-xl border border-white/15 bg-black/30 text-center font-mono text-3xl tracking-[0.3em] text-white outline-none transition focus:border-[var(--t-accent)] focus:ring-2 focus:ring-[var(--t-accent)]/20 disabled:opacity-40" />
            <p className="flex items-center gap-2 text-xs text-neutral-500"><ShieldCheck size={14} /> O código é válido por 15 minutos.</p>
            {error && <p role="alert" className="rounded-xl border border-red-500/20 bg-red-500/10 p-3 text-sm text-red-300">{error}</p>}
            {message && <p role="status" className="text-sm text-emerald-300">{message}</p>}
            <button type="submit" disabled={!ready || loading || code.length !== 6} className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[var(--t-accent)] to-[var(--t-accent)] text-sm font-bold transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-40">
              {loading ? <Loader2 size={18} className="animate-spin" /> : <>Confirmar e continuar <ArrowRight size={17} /></>}
            </button>
          </form>
          <div className="mt-7 border-t border-white/10 pt-6 text-center">
            <p className="text-xs leading-5 text-neutral-500">Não recebeu? Confira sua caixa de spam.</p>
            <button type="button" onClick={() => void confirm(true)} disabled={!ready || loading || countdown > 0} className="mt-2 text-sm font-medium text-rose-400 hover:text-rose-300 disabled:opacity-40">
              {countdown > 0 ? `Reenviar código em ${countdown}s` : "Reenviar código"}
            </button>
          </div>
        </section>
        <Link href="/auth" className="mt-7 flex items-center justify-center gap-2 text-xs text-neutral-500 transition hover:text-white"><ArrowLeft size={14} /> Voltar ao cadastro</Link>
      </div>
    </main>
  );
}
