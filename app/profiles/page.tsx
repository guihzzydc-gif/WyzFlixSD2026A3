"use client";

import { useAuth, Profile } from "@/hooks/use-auth";
import Link from "next/link";
import Image from "next/image";
import logoWyzFlix from "@/assets/logowyzflixsemfundo.png";
import logoWyzFlixDefault from "@/assets/logowyzflix.png";
import { useRouter } from "next/navigation";
import { useState, useEffect, useRef } from "react";
import { Loader2, Plus, X, Pencil, Trash2, LogOut, Check, Lock, Keyboard, Delete } from "lucide-react";
import { BorderGlow } from "@/components/ui/border-glow";
import { motion, AnimatePresence } from "framer-motion";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "@/components/ui/sonner";
import { getHomeRows } from "@/lib/kingplus.functions";
import { listContinueWatching } from "@/lib/watchlist.functions";

const INPUT = "w-full bg-[var(--t-bg)] border border-white/10 rounded-xl px-4 py-3.5 text-white text-base focus:outline-none focus:border-[var(--t-accent)] focus:ring-2 focus:ring-[var(--t-accent)]/20 transition-all font-medium placeholder:text-neutral-500";
const BTN_PRIMARY = "px-8 py-3 rounded-xl bg-gradient-to-r from-[var(--t-accent)] via-[var(--t-accent)] to-[var(--t-accent)] hover:from-[var(--t-accent)] hover:to-[var(--t-accent)] text-white font-bold text-sm shadow-lg shadow-[var(--t-accent)]/30 disabled:opacity-40 transition-all flex items-center justify-center gap-2 cursor-pointer";

export default function ProfilesPage() {
  const { user, loading, selectProfile, logout, fetchUser } = useAuth();
  const router = useRouter();
  const queryClient = useQueryClient();

  const [isManaging, setIsManaging] = useState(false);
  const [isAdding, setIsAdding] = useState(false);
  const [editingProfile, setEditingProfile] = useState<Profile | null>(null);

  const [selectedProfile, setSelectedProfile] = useState<Profile | null>(null);
  const [isEntering, setIsEntering] = useState(false);
  const [takingLonger, setTakingLonger] = useState(false);

  useEffect(() => {
    let timer: NodeJS.Timeout;
    if (isEntering) {
      timer = setTimeout(() => {
        setTakingLonger(true);
      }, 5000);
    } else {
      setTakingLonger(false);
    }
    return () => clearTimeout(timer);
  }, [isEntering]);

  const [profileName, setProfileName] = useState("");
  const defaultLogoUrl = typeof logoWyzFlixDefault === "string" ? logoWyzFlixDefault : (logoWyzFlixDefault as any).src;
  const [avatarUrl, setAvatarUrl] = useState(defaultLogoUrl);
  const [profilePin, setProfilePin] = useState("");
  const [isSaving, setIsSaving] = useState(false);

  // PIN Prompt Modal state
  const [pinPromptProfile, setPinPromptProfile] = useState<Profile | null>(null);
  const [enteredPin, setEnteredPin] = useState("");
  const pinInputRef = useRef<HTMLInputElement>(null);
  const [pinError, setPinError] = useState(false);
  const [pinSubmitting, setPinSubmitting] = useState(false);

  useEffect(() => {
    if (!loading && !user) {
      router.push("/auth");
    }
  }, [user, loading, router]);

  const executeEnterProfile = async (profile: Profile, pinToVerify?: string) => {
    setSelectedProfile(profile);
    setIsEntering(true);

    try {
      // 1. Salva o perfil selecionado
      await selectProfile(profile.id, pinToVerify);

      // 2. Breve animação cinematográfica
      await new Promise((resolve) => setTimeout(resolve, 700));

      // 3. Redirecionamento instantâneo garantido
      window.location.href = "/";
    } catch (error: any) {
      console.error(error);
      setIsEntering(false);
      setSelectedProfile(null);
      throw error;
    }
  };

  const handleProfileClick = async (profile: Profile) => {
    if (isManaging) {
      setEditingProfile(profile);
      setProfileName(profile.name);
      setAvatarUrl(profile.avatarUrl);
      setProfilePin(profile.pin || "");
      return;
    }

    if (isEntering) return;

    // Se o perfil tiver PIN cadastrado, abre o modal de PIN
    if (profile.hasPin || (profile.pin && profile.pin.length === 4)) {
      setPinPromptProfile(profile);
      setEnteredPin("");
      setPinError(false);
      return;
    }

    try {
      await executeEnterProfile(profile);
    } catch (err: any) {
      toast.error(err?.message || "Não foi possível acessar o perfil.");
    }
  };

  const handleVerifyPinSubmit = async (pinValue: string) => {
    if (!pinPromptProfile || pinValue.length !== 4 || pinSubmitting) return;

    setPinSubmitting(true);
    setPinError(false);

    try {
      await executeEnterProfile(pinPromptProfile, pinValue);
      setPinPromptProfile(null);
    } catch (err: any) {
      setPinError(true);
      toast.error("PIN incorreto. Tente novamente.");
      setEnteredPin("");
      setTimeout(() => setPinError(false), 800);
    } finally {
      setPinSubmitting(false);
    }
  };

  const handlePinDigit = (digit: string) => {
    if (pinSubmitting) return;
    pinInputRef.current?.focus();
    if (enteredPin.length < 4) {
      const next = enteredPin + digit;
      setEnteredPin(next);
      if (next.length === 4) {
        handleVerifyPinSubmit(next);
      }
    }
  };

  const handlePinBackspace = () => {
    if (pinSubmitting) return;
    pinInputRef.current?.focus();
    setEnteredPin((prev) => prev.slice(0, -1));
  };

  useEffect(() => {
    if (pinPromptProfile && !pinSubmitting) pinInputRef.current?.focus();
  }, [pinPromptProfile, pinSubmitting]);


  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      if (file.size > 3 * 1024 * 1024) {
        toast.error("A imagem deve ter no máximo 3MB.");
        return;
      }
      const reader = new FileReader();
      reader.onloadend = () => {
        if (reader.result) setAvatarUrl(reader.result as string);
      };
      reader.readAsDataURL(file);
    }
  };

  const handleSaveAdd = async () => {
    if (!profileName.trim()) return;
    setIsSaving(true);
    try {
      const cleanPin = profilePin.trim().length === 4 ? profilePin.trim() : null;
      const res = await fetch("/api/auth/add-profile", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: profileName.trim(), avatarUrl, pin: cleanPin }),
      });
      if (res.ok) {
        await fetchUser();
        setIsAdding(false);
        setProfileName("");
        setProfilePin("");
        toast.success("Perfil criado com sucesso!");
      } else {
        const d = await res.json();
        toast.error(d.error || "Erro ao criar perfil.");
      }
    } catch (error) {
      console.error(error);
      toast.error("Erro interno do servidor.");
    } finally {
      setIsSaving(false);
    }
  };

  const handleSaveEdit = async () => {
    if (!editingProfile || !profileName.trim()) return;
    setIsSaving(true);
    try {
      const cleanPin = profilePin.trim().length === 4 ? profilePin.trim() : (profilePin.trim() === "" ? null : undefined);
      const res = await fetch("/api/auth/update-profile", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          profileId: editingProfile.id,
          name: profileName.trim(),
          avatarUrl,
          pin: cleanPin,
        }),
      });
      if (res.ok) {
        await fetchUser();
        setEditingProfile(null);
        setProfilePin("");
        toast.success("Perfil atualizado com sucesso!");
      } else {
        const d = await res.json();
        toast.error(d.error || "Erro ao salvar alterações.");
      }
    } catch (error) {
      console.error(error);
      toast.error("Erro interno do servidor.");
    } finally {
      setIsSaving(false);
    }
  };

  const handleDeleteProfile = async () => {
    if (!editingProfile) return;
    if (!confirm(`Tem certeza que deseja excluir o perfil "${editingProfile.name}"?`)) return;
    setIsSaving(true);
    try {
      const res = await fetch("/api/auth/delete-profile", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ profileId: editingProfile.id }),
      });
      const resData = await res.json();
      if (res.ok) {
        await fetchUser();
        setEditingProfile(null);
        toast.success("Perfil excluído com sucesso.");
      } else {
        toast.error(resData.error || "Não foi possível excluir o perfil.");
      }
    } catch (error) {
      console.error(error);
      toast.error("Erro interno ao excluir perfil.");
    } finally {
      setIsSaving(false);
    }
  };

  if (loading || !user) {
    return (
      <div className="wyz-page min-h-screen flex items-center justify-center text-white" style={{ backgroundColor: "var(--t-bg)" }}>
        <Loader2 className="animate-spin size-9 text-[var(--t-accent)]" />
      </div>
    );
  }

  const profilesCount = user.profiles?.length || 0;
  const canAddProfile = profilesCount < 5;

  return (
    <div
      className="wyz-page min-h-screen text-white flex flex-col font-sans select-none selection:bg-[var(--t-accent)] selection:text-white relative overflow-hidden"
      style={{ backgroundColor: "var(--t-bg)" }}
    >
      {/* Luz ambiente de fundo */}
      <motion.div
        animate={{
          scale: isEntering ? 1.6 : 1,
          opacity: isEntering ? 0.3 : 0.1,
        }}
        transition={{ duration: 1.2, ease: "easeOut" }}
        className="absolute top-1/3 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[700px] h-[700px] rounded-full bg-[var(--t-accent)] blur-[180px] pointer-events-none"
      />

      {/* Header */}
      <motion.header
        animate={{
          opacity: isEntering ? 0 : 1,
          y: isEntering ? -20 : 0,
        }}
        transition={{ duration: 0.35 }}
        className="flex justify-between items-center px-6 sm:px-10 py-6 relative z-10"
      >
        <Link href="/" className="inline-flex items-center gap-1.5 group">
          <Image
            src={logoWyzFlix}
            alt="WyzFlix"
            width={60}
            height={60}
            className="h-12 w-auto object-contain drop-shadow-[0_0_20px_color-mix(in_srgb,_var(--t-accent)_60%,_transparent)] group-hover:scale-105 transition-transform duration-300"
            priority
          />
          <span className="wyz-display text-3xl tracking-[0.14em] text-white font-bold group-hover:text-[var(--t-accent)] transition-colors duration-300">
            Flix
          </span>
        </Link>

        <button
          onClick={() => logout()}
          className="text-xs uppercase tracking-widest font-bold text-neutral-400 hover:text-[var(--t-accent)] transition-colors flex items-center gap-1.5 px-3 py-1.5 rounded-lg hover:bg-[var(--t-accent)]/10 cursor-pointer"
        >
          <LogOut className="size-3.5" />
          <span>Sair</span>
        </button>
      </motion.header>

      {/* Main Content */}
      <main className="flex-1 flex flex-col items-center justify-center p-6 relative z-10">
        {/* Caso entrando: Centro com perfil em destaque expandido */}
        {isEntering && selectedProfile ? (
          <motion.div
            initial={{ opacity: 0, scale: 0.8 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
            className="flex flex-col items-center justify-center text-center gap-6"
          >
            {/* Avatar em destaque grande com ring e glow */}
            <div className="relative">
              <motion.div
                initial={{ scale: 0.8, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1] }}
                className="relative w-40 h-40 sm:w-48 sm:h-48 rounded-3xl overflow-hidden ring-4 ring-[var(--t-accent)] shadow-[0_0_60px_color-mix(in_srgb,_var(--t-accent)_65%,_transparent)]"
                style={{ backgroundColor: "var(--t-bg)" }}
              >
                <img
                  src={selectedProfile.avatarUrl}
                  alt={selectedProfile.name}
                  className="w-full h-full object-cover scale-105"
                />
              </motion.div>
            </div>

            {/* Nome do perfil selecionado */}
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.15, duration: 0.4 }}
              className="space-y-2"
            >
              <h2 className="text-2xl sm:text-4xl font-black text-white tracking-tight drop-shadow-lg">
                {selectedProfile.name}
              </h2>

              {/* Mensagem se demorar mais de 5s */}
              <AnimatePresence>
                {takingLonger && (
                  <motion.p
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0 }}
                    className="text-xs font-medium text-neutral-400 max-w-xs animate-pulse mx-auto"
                  >
                    Esta demorando mais que o esperado, aguarde...
                  </motion.p>
                )}
              </AnimatePresence>
            </motion.div>
          </motion.div>
        ) : (
          /* Grid normal com animação de saída */
          <motion.div
            initial={{ opacity: 0, y: 15 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.9 }}
            transition={{ duration: 0.4 }}
            className="flex flex-col items-center max-w-4xl w-full"
          >
            {/* Título */}
            <div className="text-center mb-10">
              <h1 className="text-3xl sm:text-5xl font-black mb-3 tracking-tight">
                {isManaging ? (
                  <>Gerenciar <span className="text-[var(--t-accent)] drop-shadow-[0_0_20px_color-mix(in_srgb,_var(--t-accent)_50%,_transparent)]">Perfis</span></>
                ) : (
                  <>Quem está <span className="text-[var(--t-accent)] drop-shadow-[0_0_20px_color-mix(in_srgb,_var(--t-accent)_50%,_transparent)]">assistindo?</span></>
                )}
              </h1>
              <p className="text-xs sm:text-sm text-neutral-400 max-w-md mx-auto leading-relaxed">
                {isManaging
                  ? "Clique no perfil para editar o nome ou alterar a imagem."
                  : "Selecione o seu perfil para acessar o catálogo personalizado."}
              </p>
            </div>

            {/* Grid de Perfis */}
            <div className="flex flex-wrap justify-center items-center gap-4 xs:gap-6 sm:gap-8 mb-12">
              {user.profiles?.map((profile, i) => {
                const hasProfilePin = Boolean(profile.hasPin || (profile.pin && profile.pin.length === 4));
                return (
                  <div
                    key={profile.id}
                    className="flex flex-col items-center gap-2.5 sm:gap-3 cursor-pointer group"
                    onClick={() => handleProfileClick(profile)}
                  >
                    <div
                      className="w-24 h-24 xs:w-28 xs:h-28 sm:w-36 sm:h-36 rounded-2xl sm:rounded-3xl overflow-hidden border-2 border-white/10 group-hover:border-[var(--t-accent)] group-hover:shadow-[0_0_30px_color-mix(in_srgb,_var(--t-accent)_55.00000000000001%,_transparent)] transition-all duration-300 transform group-hover:scale-105 relative"
                      style={{ backgroundColor: "var(--t-bg)" }}
                    >
                      <img
                        src={profile.avatarUrl}
                        alt={profile.name}
                        className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-110"
                      />

                      {/* Lock badge if profile has PIN */}
                      {hasProfilePin && !isManaging && (
                        <div className="absolute top-2 right-2 sm:top-2.5 sm:right-2.5 size-6 sm:size-7 rounded-full bg-black/75 backdrop-blur-md border border-white/20 flex items-center justify-center text-amber-400 shadow-md">
                          <Lock size={11} />
                        </div>
                      )}

                      {isManaging && (
                        <div className="absolute inset-0 bg-black/60 flex items-center justify-center text-white backdrop-blur-[2px]">
                          <div className="p-2.5 sm:p-3.5 rounded-full bg-[var(--t-accent)] text-white shadow-lg shadow-[var(--t-accent)]/50 transform group-hover:scale-110 transition-transform">
                            <Pencil size={18} />
                          </div>
                        </div>
                      )}
                    </div>
                    <div className="text-center">
                      <div className="flex items-center justify-center gap-1.5">
                        <h3 className="font-bold text-sm sm:text-base text-neutral-300 group-hover:text-white group-hover:drop-shadow-[0_0_10px_color-mix(in_srgb,_var(--t-accent)_40%,_transparent)] transition-colors max-w-[100px] sm:max-w-none truncate">
                          {profile.name}
                        </h3>
                        {hasProfilePin && (
                          <Lock size={12} className="text-amber-400 shrink-0" />
                        )}
                      </div>
                      <span className="inline-block text-[10px] uppercase tracking-widest text-neutral-500 font-semibold mt-0.5 group-hover:text-[var(--t-accent)] transition-colors">
                        Tela 0{i + 1}
                      </span>
                    </div>
                  </div>
                );
              })}

              {canAddProfile && !isManaging && (
                <div
                  className="flex flex-col items-center gap-2.5 sm:gap-3 cursor-pointer group"
                  onClick={() => {
                    setIsAdding(true);
                    setProfileName("");
                    setProfilePin("");
                    setAvatarUrl(defaultLogoUrl);
                  }}
                >
                  <div
                    className="w-24 h-24 xs:w-28 xs:h-28 sm:w-36 sm:h-36 rounded-2xl sm:rounded-3xl border-2 border-dashed border-white/20 group-hover:border-[var(--t-accent)] group-hover:bg-[var(--t-accent)]/10 group-hover:shadow-[0_0_25px_color-mix(in_srgb,_var(--t-accent)_35%,_transparent)] transition-all duration-300 transform group-hover:scale-105 flex items-center justify-center"
                    style={{ backgroundColor: "var(--t-bg)" }}
                  >
                    <Plus className="size-8 sm:size-10 text-neutral-500 group-hover:text-[var(--t-accent)] transition-colors" />
                  </div>
                  <div className="text-center">
                    <h3 className="font-bold text-sm sm:text-base text-neutral-500 group-hover:text-white transition-colors">
                      Adicionar Perfil
                    </h3>
                    <span className="inline-block text-[10px] uppercase tracking-widest text-transparent font-semibold mt-0.5">-</span>
                  </div>
                </div>
              )}
            </div>

            {/* Botão Gerenciar */}
            <div className="flex items-center gap-4">
              <button
                onClick={() => setIsManaging(!isManaging)}
                className={`px-8 py-3 rounded-full border font-bold text-xs uppercase tracking-widest transition-all duration-200 cursor-pointer ${
                  isManaging
                    ? "bg-gradient-to-r from-[var(--t-accent)] to-[var(--t-accent)] text-white border-[var(--t-accent)] shadow-lg shadow-[var(--t-accent)]/35 scale-105"
                    : "border-[var(--t-accent)]/40 bg-[var(--t-accent)]/10 hover:bg-[var(--t-accent)] hover:border-[var(--t-accent)] text-white shadow-md shadow-[var(--t-accent)]/20 hover:shadow-[var(--t-accent)]/40"
                }`}
              >
                {isManaging ? (
                  <span className="flex items-center gap-1.5">
                    <Check className="size-4" />
                    Concluído
                  </span>
                ) : (
                  "Gerenciar Perfis"
                )}
              </button>
            </div>
          </motion.div>
        )}

        <AnimatePresence>
          {pinPromptProfile && (
            <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/90 backdrop-blur-2xl">
              <motion.div
                initial={{ opacity: 0, scale: 0.94, y: 16 }}
                animate={{
                  opacity: 1,
                  scale: 1,
                  y: 0,
                  x: pinError ? [0, -10, 10, -10, 10, 0] : 0,
                }}
                exit={{ opacity: 0, scale: 0.94, y: 16 }}
                transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
                className="w-full max-w-[340px]"
              >
                <div
                  className="relative rounded-[28px] overflow-hidden shadow-[0_25px_60px_-15px_rgba(0,0,0,0.95)] border border-white/[0.07] p-6 sm:p-7 flex flex-col items-center text-center"
                  style={{
                    backgroundColor: "var(--t-bg)",
                    backgroundImage: "radial-gradient(circle at 50% 0%, color-mix(in srgb, var(--t-accent) 12%, transparent) 0%, color-mix(in srgb, var(--t-bg) 98%, transparent) 75%)"
                  }}
                >
                  {/* Subtle top glow line */}
                  <div className="absolute top-0 left-1/2 -translate-x-1/2 w-3/4 h-[1.5px] bg-gradient-to-r from-transparent via-[var(--t-accent)]/50 to-transparent" />

                  {/* Close button */}
                  <button
                    onClick={() => { setPinPromptProfile(null); setEnteredPin(""); setPinError(false); }}
                    className="absolute top-3.5 right-3.5 p-2 rounded-full text-neutral-500 hover:text-white hover:bg-white/[0.06] transition-colors cursor-pointer"
                    aria-label="Fechar"
                  >
                    <X size={15} />
                  </button>

                  {/* Profile Avatar with subtle glow */}
                  <div className="relative mb-3.5 mt-1">
                    <div className="absolute -inset-2 rounded-full bg-[var(--t-accent)]/20 blur-xl -z-10" />
                    <div className="w-16 h-16 sm:w-18 sm:h-18 rounded-2xl overflow-hidden ring-1 ring-[var(--t-accent)]/50 shadow-lg shadow-[var(--t-accent)]/20">
                      <img src={pinPromptProfile.avatarUrl} alt={pinPromptProfile.name} className="w-full h-full object-cover" />
                    </div>
                  </div>

                  {/* Badge */}
                  <div className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-amber-300/90 bg-amber-500/[0.08] border border-amber-500/20 px-2.5 py-0.5 rounded-full mb-2">
                    <Lock size={10} className="text-amber-400" />
                    Perfil Protegido
                  </div>

                  <h2 className="text-lg font-bold text-white tracking-tight">
                    {pinPromptProfile.name}
                  </h2>
                  <p className="text-[12px] text-neutral-400 mt-0.5 mb-5 font-normal">
                    Digite o PIN de 4 dígitos para acessar
                  </p>

                  {/* 4 Digit Slots */}
                  <div className="relative flex items-center justify-center gap-3 mb-5 rounded-2xl focus-within:ring-2 focus-within:ring-[var(--t-accent)]/40 focus-within:ring-offset-4 focus-within:ring-offset-[var(--t-bg)]">
                    <input
                      ref={pinInputRef}
                      type="password"
                      inputMode="numeric"
                      autoComplete="off"
                      maxLength={4}
                      aria-label="PIN do perfil, 4 dígitos"
                      aria-invalid={pinError}
                      disabled={pinSubmitting}
                      value={enteredPin}
                      onChange={event => {
                        const value = event.target.value.replace(/\D/g, "").slice(0, 4);
                        setEnteredPin(value);
                        setPinError(false);
                        if (value.length === 4) void handleVerifyPinSubmit(value);
                      }}
                      onKeyDown={event => {
                        if (event.key === "Escape") {
                          event.preventDefault();
                          setPinPromptProfile(null);
                          setEnteredPin("");
                          setPinError(false);
                        } else if (event.key === "Delete") {
                          event.preventDefault();
                          setEnteredPin("");
                        } else if (event.key === "Enter") {
                          event.preventDefault();
                          if (enteredPin.length === 4) void handleVerifyPinSubmit(enteredPin);
                        }
                      }}
                      className="absolute inset-0 z-10 h-full w-full cursor-text opacity-0"
                    />
                    {[0, 1, 2, 3].map((idx) => {
                      const hasVal = enteredPin.length > idx;
                      return (
                        <div
                          key={idx}
                          className={`w-11 h-13 sm:w-12 sm:h-14 rounded-2xl border flex items-center justify-center transition-all duration-200 ${
                            pinError
                              ? "border-rose-500 bg-rose-500/10 shadow-[0_0_15px_color-mix(in_srgb,_var(--t-accent)_35%,_transparent)]"
                              : hasVal
                              ? "border-[var(--t-accent)] bg-[var(--t-accent)]/15 shadow-[0_0_14px_color-mix(in_srgb,_var(--t-accent)_35%,_transparent)] scale-105"
                              : "border-white/[0.06] bg-white/[0.02]"
                          }`}
                        >
                          {hasVal && (
                            <motion.div
                              initial={{ scale: 0 }}
                              animate={{ scale: 1 }}
                              transition={{ type: "spring", stiffness: 500, damping: 25 }}
                              className="size-3 rounded-full bg-gradient-to-tr from-white via-rose-300 to-[var(--t-accent)] shadow-[0_0_8px_color-mix(in_srgb,_var(--t-accent)_90%,_transparent)]"
                            />
                          )}
                        </div>
                      );
                    })}
                  </div>

                  {/* Numeric Keypad */}
                  <div className="grid grid-cols-3 gap-2 w-full max-w-[220px] mb-3">
                    {["1", "2", "3", "4", "5", "6", "7", "8", "9"].map((num) => (
                      <button
                        key={num}
                        onClick={() => handlePinDigit(num)}
                        disabled={pinSubmitting}
                        className="h-10.5 rounded-xl bg-white/[0.03] hover:bg-white/[0.08] active:bg-[var(--t-accent)]/30 border border-white/[0.04] hover:border-white/[0.1] text-white/90 font-bold text-base transition-all duration-150 active:scale-95 flex items-center justify-center cursor-pointer select-none disabled:opacity-50"
                      >
                        {num}
                      </button>
                    ))}
                    <button
                      onClick={() => setEnteredPin("")}
                      disabled={pinSubmitting}
                      className="h-10.5 rounded-xl text-[11px] font-medium text-neutral-400 hover:text-white transition-colors flex items-center justify-center cursor-pointer disabled:opacity-50"
                    >
                      Limpar
                    </button>
                    <button
                      onClick={() => handlePinDigit("0")}
                      disabled={pinSubmitting}
                      className="h-10.5 rounded-xl bg-white/[0.03] hover:bg-white/[0.08] active:bg-[var(--t-accent)]/30 border border-white/[0.04] hover:border-white/[0.1] text-white/90 font-bold text-base transition-all duration-150 active:scale-95 flex items-center justify-center cursor-pointer select-none disabled:opacity-50"
                    >
                      0
                    </button>
                    <button
                      onClick={handlePinBackspace}
                      disabled={pinSubmitting}
                      className="h-10.5 rounded-xl text-neutral-400 hover:text-white transition-colors flex items-center justify-center cursor-pointer disabled:opacity-50"
                      aria-label="Apagar"
                    >
                      <Delete size={16} />
                    </button>
                  </div>

                  {/* Keyboard Hint */}
                  <div className="flex items-center justify-center gap-1.5 text-[11px] text-neutral-500 font-medium mb-3">
                    <Keyboard size={12} className="text-neutral-400 opacity-75" />
                    <span>Ou digite pelo teclado (0-9)</span>
                  </div>

                  {/* Status / Loading / Cancel */}
                  {pinSubmitting ? (
                    <div className="flex items-center gap-2 text-xs text-[var(--t-accent)] font-bold py-1">
                      <Loader2 className="animate-spin size-3.5" />
                      Validando PIN...
                    </div>
                  ) : (
                    <button
                      onClick={() => { setPinPromptProfile(null); setEnteredPin(""); setPinError(false); }}
                      className="text-xs text-neutral-500 hover:text-neutral-300 font-medium transition-colors cursor-pointer py-1"
                    >
                      Cancelar
                    </button>
                  )}
                </div>
              </motion.div>
            </div>
          )}
        </AnimatePresence>

        <AnimatePresence>
          {isAdding && (
            <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
              <motion.div
                initial={{ opacity: 0, scale: 0.93, y: 20 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.93, y: 20 }}
                transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
                className="w-full max-w-md"
              >
                <div
                  className="relative rounded-[2rem] overflow-hidden shadow-2xl shadow-black/60"
                  style={{ backgroundColor: "var(--t-bg)", border: "1px solid color-mix(in srgb, var(--t-text) 7.000000000000001%, transparent)" }}
                >
                  {/* Glow top bar */}
                  <div className="absolute top-0 left-1/2 -translate-x-1/2 w-2/3 h-px bg-gradient-to-r from-transparent via-[var(--t-accent)]/60 to-transparent" />

                  {/* Close button */}
                  <button
                    onClick={() => setIsAdding(false)}
                    className="absolute top-5 right-5 z-10 w-8 h-8 rounded-full flex items-center justify-center text-neutral-500 hover:text-white transition-colors cursor-pointer"
                    style={{ backgroundColor: "color-mix(in srgb, var(--t-text) 6%, transparent)" }}
                    aria-label="Fechar"
                  >
                    <X size={16} />
                  </button>

                  {/* Content */}
                  <div className="p-8 flex flex-col items-center gap-5">
                    {/* Avatar circular */}
                    <div className="relative group cursor-pointer">
                      <div className="absolute -inset-1 rounded-full bg-gradient-to-br from-[var(--t-accent)]/50 via-transparent to-[var(--t-accent)]/20 blur-sm opacity-70 group-hover:opacity-100 transition-opacity" />
                      <div className="relative w-24 h-24 rounded-full overflow-hidden ring-2 ring-[var(--t-accent)]/30 group-hover:ring-[var(--t-accent)]/70 transition-all duration-300 shadow-xl shadow-[var(--t-accent)]/20" style={{ backgroundColor: "var(--t-bg)" }}>
                        <img src={avatarUrl} alt="Preview" className="w-full h-full object-cover" />
                        <label className="absolute inset-0 rounded-full bg-black/55 opacity-0 group-hover:opacity-100 transition-opacity flex flex-col items-center justify-center gap-1.5 cursor-pointer">
                          <div className="w-8 h-8 rounded-full bg-[var(--t-accent)] flex items-center justify-center">
                            <Plus size={16} className="text-white" />
                          </div>
                          <span className="text-[10px] font-bold text-white/90 tracking-wide">TROCAR</span>
                          <input type="file" accept="image/*" onChange={handleFileChange} className="hidden" />
                        </label>
                      </div>
                    </div>

                    {/* Título */}
                    <div className="text-center -mt-1">
                      <h2 className="text-xl font-black text-white tracking-tight">
                        Novo <span className="text-[var(--t-accent)]">Perfil</span>
                      </h2>
                      <p className="text-[11px] text-neutral-500 mt-0.5">Escolha uma foto, nome e defina um PIN opcional</p>
                    </div>

                    {/* Campo de nome */}
                    <div className="w-full space-y-3">
                      <div
                        className="flex items-center gap-3 rounded-2xl px-4 py-3 border border-white/8 focus-within:border-[var(--t-accent)]/60 focus-within:shadow-[0_0_0_3px_color-mix(in_srgb,_var(--t-accent)_12%,_transparent)] transition-all"
                        style={{ backgroundColor: "var(--t-bg)" }}
                      >
                        <span className="text-neutral-500 shrink-0">
                          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>
                        </span>
                        <input
                          type="text"
                          value={profileName}
                          onChange={(e) => setProfileName(e.target.value)}
                          placeholder="Nome do perfil..."
                          className="flex-1 bg-transparent text-sm text-white placeholder:text-neutral-600 outline-none font-medium"
                          maxLength={15}
                          autoFocus
                        />
                        <span className="text-[10px] text-neutral-600 font-bold shrink-0">
                          {profileName.length}/15
                        </span>
                      </div>

                      {/* Campo de PIN (Opcional) */}
                      <div
                        className="flex items-center gap-3 rounded-2xl px-4 py-3 border border-white/8 focus-within:border-[var(--t-accent)]/60 focus-within:shadow-[0_0_0_3px_color-mix(in_srgb,_var(--t-accent)_12%,_transparent)] transition-all"
                        style={{ backgroundColor: "var(--t-bg)" }}
                      >
                        <span className="text-amber-400/80 shrink-0">
                          <Lock size={15} />
                        </span>
                        <input
                          type="password"
                          inputMode="numeric"
                          maxLength={4}
                          value={profilePin}
                          onChange={(e) => setProfilePin(e.target.value.replace(/\D/g, ""))}
                          placeholder="PIN de 4 dígitos (Opcional)"
                          className="flex-1 bg-transparent text-sm text-white placeholder:text-neutral-600 outline-none font-mono tracking-widest"
                        />
                        {profilePin && (
                          <button
                            type="button"
                            onClick={() => setProfilePin("")}
                            className="text-neutral-500 hover:text-white text-[10px] font-bold"
                          >
                            Limpar
                          </button>
                        )}
                      </div>
                      <p className="text-[10px] text-neutral-500 pl-1">
                        Proteja este perfil com uma senha de 4 números.
                      </p>
                    </div>

                    {/* Ações */}
                    <div className="flex items-center gap-3 w-full pt-1">
                      <button
                        onClick={() => setIsAdding(false)}
                        className="flex-1 py-3 rounded-2xl text-neutral-400 hover:text-white font-semibold text-sm transition-colors cursor-pointer border border-white/8 hover:border-white/20"
                        style={{ backgroundColor: "var(--t-bg)" }}
                      >
                        Cancelar
                      </button>
                      <button
                        onClick={handleSaveAdd}
                        disabled={!profileName.trim() || isSaving}
                        className="flex-1 py-3 rounded-2xl font-bold text-sm text-white disabled:opacity-40 transition-all flex items-center justify-center gap-2 cursor-pointer shadow-lg shadow-[var(--t-accent)]/30"
                        style={{ background: "linear-gradient(135deg, var(--t-accent) 0%, var(--t-accent) 100%)" }}
                      >
                        {isSaving ? <Loader2 className="animate-spin size-4" /> : null}
                        Criar Perfil
                      </button>
                    </div>
                  </div>

                  {/* Glow bottom */}
                  <div className="absolute bottom-0 left-1/2 -translate-x-1/2 w-1/2 h-px bg-gradient-to-r from-transparent via-white/5 to-transparent" />
                </div>
              </motion.div>
            </div>
          )}
        </AnimatePresence>

        <AnimatePresence>
          {editingProfile && (
            <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
              <motion.div
                initial={{ opacity: 0, scale: 0.93, y: 20 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.93, y: 20 }}
                transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
                className="w-full max-w-md"
              >
                <div
                  className="relative rounded-[2rem] overflow-hidden shadow-2xl shadow-black/60"
                  style={{ backgroundColor: "var(--t-bg)", border: "1px solid color-mix(in srgb, var(--t-text) 7.000000000000001%, transparent)" }}
                >
                  {/* Glow top bar */}
                  <div className="absolute top-0 left-1/2 -translate-x-1/2 w-2/3 h-px bg-gradient-to-r from-transparent via-[var(--t-accent)]/60 to-transparent" />

                  {/* Close */}
                  <button
                    onClick={() => setEditingProfile(null)}
                    className="absolute top-5 right-5 z-10 w-8 h-8 rounded-full flex items-center justify-center text-neutral-500 hover:text-white transition-colors cursor-pointer"
                    style={{ backgroundColor: "color-mix(in srgb, var(--t-text) 6%, transparent)" }}
                    aria-label="Fechar"
                  >
                    <X size={16} />
                  </button>

                  {/* Content */}
                  <div className="p-8 flex flex-col items-center gap-5">
                    {/* Avatar circular */}
                    <div className="relative group cursor-pointer">
                      <div className="absolute -inset-1 rounded-full bg-gradient-to-br from-[var(--t-accent)]/50 via-transparent to-[var(--t-accent)]/20 blur-sm opacity-70 group-hover:opacity-100 transition-opacity" />
                      <div className="relative w-24 h-24 rounded-full overflow-hidden ring-2 ring-[var(--t-accent)]/30 group-hover:ring-[var(--t-accent)]/70 transition-all duration-300 shadow-xl shadow-[var(--t-accent)]/20" style={{ backgroundColor: "var(--t-bg)" }}>
                        <img src={avatarUrl} alt="Preview" className="w-full h-full object-cover" />
                        <label className="absolute inset-0 rounded-full bg-black/55 opacity-0 group-hover:opacity-100 transition-opacity flex flex-col items-center justify-center gap-1.5 cursor-pointer">
                          <div className="w-8 h-8 rounded-full bg-[var(--t-accent)] flex items-center justify-center">
                            <Pencil size={14} className="text-white" />
                          </div>
                          <span className="text-[10px] font-bold text-white/90 tracking-wide">EDITAR</span>
                          <input type="file" accept="image/*" onChange={handleFileChange} className="hidden" />
                        </label>
                      </div>
                    </div>

                    {/* Título */}
                    <div className="text-center -mt-1">
                      <h2 className="text-xl font-black text-white tracking-tight">
                        Editar <span className="text-[var(--t-accent)]">Perfil</span>
                      </h2>
                      <p className="text-[11px] text-neutral-500 mt-0.5">Altere foto, nome, senha PIN ou exclua este perfil</p>
                    </div>

                    {/* Campo de nome */}
                    <div className="w-full space-y-3">
                      <div
                        className="flex items-center gap-3 rounded-2xl px-4 py-3 border border-white/8 focus-within:border-[var(--t-accent)]/60 focus-within:shadow-[0_0_0_3px_color-mix(in_srgb,_var(--t-accent)_12%,_transparent)] transition-all"
                        style={{ backgroundColor: "var(--t-bg)" }}
                      >
                        <span className="text-neutral-500 shrink-0">
                          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>
                        </span>
                        <input
                          type="text"
                          value={profileName}
                          onChange={(e) => setProfileName(e.target.value)}
                          placeholder="Nome do perfil..."
                          className="flex-1 bg-transparent text-sm text-white placeholder:text-neutral-600 outline-none font-medium"
                          maxLength={15}
                          autoFocus
                        />
                        <span className="text-[10px] text-neutral-600 font-bold shrink-0">
                          {profileName.length}/15
                        </span>
                      </div>

                      {/* Campo de PIN */}
                      <div
                        className="flex items-center gap-3 rounded-2xl px-4 py-3 border border-white/8 focus-within:border-[var(--t-accent)]/60 focus-within:shadow-[0_0_0_3px_color-mix(in_srgb,_var(--t-accent)_12%,_transparent)] transition-all"
                        style={{ backgroundColor: "var(--t-bg)" }}
                      >
                        <span className="text-amber-400/80 shrink-0">
                          <Lock size={15} />
                        </span>
                        <input
                          type="password"
                          inputMode="numeric"
                          maxLength={4}
                          value={profilePin}
                          onChange={(e) => setProfilePin(e.target.value.replace(/\D/g, ""))}
                          placeholder="PIN de 4 dígitos (Vazio = sem PIN)"
                          className="flex-1 bg-transparent text-sm text-white placeholder:text-neutral-600 outline-none font-mono tracking-widest"
                        />
                        {profilePin && (
                          <button
                            type="button"
                            onClick={() => setProfilePin("")}
                            className="text-neutral-500 hover:text-white text-[10px] font-bold"
                          >
                            Remover PIN
                          </button>
                        )}
                      </div>
                      <p className="text-[10px] text-neutral-500 pl-1">
                        Deixe em branco caso deseje remover a senha deste perfil.
                      </p>
                    </div>

                    {/* Ações */}
                    <div className="flex items-center gap-3 w-full pt-1">
                      <button
                        onClick={handleDeleteProfile}
                        disabled={isSaving}
                        className="w-10 h-10 rounded-2xl border border-red-500/25 text-red-400/70 hover:text-red-400 hover:border-red-500/50 hover:bg-red-500/10 flex items-center justify-center transition-all cursor-pointer shrink-0"
                        style={{ backgroundColor: "var(--t-bg)" }}
                        title="Excluir perfil"
                      >
                        <Trash2 size={15} />
                      </button>
                      <button
                        onClick={() => setEditingProfile(null)}
                        className="flex-1 py-3 rounded-2xl text-neutral-400 hover:text-white font-semibold text-sm transition-colors cursor-pointer border border-white/8 hover:border-white/20"
                        style={{ backgroundColor: "var(--t-bg)" }}
                      >
                        Cancelar
                      </button>
                      <button
                        onClick={handleSaveEdit}
                        disabled={!profileName.trim() || isSaving}
                        className="flex-1 py-3 rounded-2xl font-bold text-sm text-white disabled:opacity-40 transition-all flex items-center justify-center gap-2 cursor-pointer shadow-lg shadow-[var(--t-accent)]/30"
                        style={{ background: "linear-gradient(135deg, var(--t-accent) 0%, var(--t-accent) 100%)" }}
                      >
                        {isSaving ? <Loader2 className="animate-spin size-4" /> : null}
                        Salvar
                      </button>
                    </div>
                  </div>

                  {/* Glow bottom */}
                  <div className="absolute bottom-0 left-1/2 -translate-x-1/2 w-1/2 h-px bg-gradient-to-r from-transparent via-white/5 to-transparent" />
                </div>
              </motion.div>
            </div>
          )}
        </AnimatePresence>
      </main>

      {/* Footer */}
      <motion.footer
        animate={{
          opacity: isEntering ? 0 : 1,
          y: isEntering ? 20 : 0,
        }}
        transition={{ duration: 0.35 }}
        className="p-8 flex flex-col items-center gap-3 text-center relative z-10"
      >
        <div className="border border-[var(--t-accent)]/30 rounded-full px-4 py-1.5 flex items-center bg-[var(--t-accent)]/10 shadow-sm shadow-[var(--t-accent)]/20">
          <span className="text-xs font-bold text-neutral-300 uppercase tracking-widest">
            <strong className="text-[var(--t-accent)]">{profilesCount} / 5</strong> Perfis no plano
          </span>
        </div>
        <p className="text-[11px] text-neutral-500">
          Logado como <strong className="text-neutral-400">{user.email}</strong>
        </p>
      </motion.footer>
    </div>
  );
}
