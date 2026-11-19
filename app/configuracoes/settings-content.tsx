"use client";

import { useState, useEffect } from "react";
import { useAuth } from "@/hooks/use-auth";
import { useRouter } from "next/navigation";
import { SiteHeader } from "@/components/site-header";
import {
  User,
  CreditCard,
  Receipt,
  ShieldCheck,
  Monitor,
  MessageSquare,
  ArrowRight,
  Loader2,
  CheckCircle,
  QrCode,
  Users,
  Calendar,
  LogOut,
  Laptop,
  Lock,
  Mail,
  Eye,
  EyeOff,
  Check,
  Shield,
  KeyRound,
  Trash2,
  Sparkles,
  Smartphone,
  ChevronRight,
  ChevronDown,
  Volume2,
  Hash,
  RefreshCw,
  Radio,
  Tv,
  Play,
  Pause,
  Activity,
  ExternalLink,
  Flame,
  Gamepad2,
  Film,
  Puzzle,
  Download,
} from "lucide-react";
import { motion, AnimatePresence, useReducedMotion } from "framer-motion";
import "./settings.css";
import { AppearanceSettings } from "@/components/themes/appearance-settings";
import { toast } from "@/components/ui/sonner";
import { cn } from "@/lib/utils";
import { ExtensionInstallModal } from "@/components/extension-install-modal";
import { Switch } from "@/components/ui/switch";
import {
  getDiscordRpcPreferences,
  setDiscordRpcPreferences,
  setWatchingPresence,
  clearWatchingPresence,
  type DiscordRpcPreferences,
  type DiscordRpcStatus,
} from "@/lib/discord-rpc-client";

type TabType =
  | "conta"
  | "assinatura"
  | "cobranca"
  | "seguranca"
  | "dispositivos"
  | "discord"
  | "aparencia";

export default function SettingsPage() {
  const { user, loading: authLoading, fetchUser } = useAuth();
  const router = useRouter();
  const reducedMotion = useReducedMotion();

  const [activeTab, setActiveTab] = useState<TabType>("seguranca");

  // Active profile
  const activeProfile = user?.profiles?.find(
    (p) => p.id === user?.activeProfileId,
  );
  const [profileName, setProfileName] = useState("");
  const [profileAvatar, setProfileAvatar] = useState("");
  const [profilePin, setProfilePin] = useState("");
  const [showPinInput, setShowPinInput] = useState(false);
  const [showPinDigits, setShowPinDigits] = useState(false);
  const [contaLoading, setContaLoading] = useState(false);

  // Password form
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [passwordLoading, setPasswordLoading] = useState(false);
  const [showCurrentPwd, setShowCurrentPwd] = useState(false);
  const [showNewPwd, setShowNewPwd] = useState(false);
  const [showConfirmPwd, setShowConfirmPwd] = useState(false);

  // Email form
  const [newEmail, setNewEmail] = useState("");
  const [emailCurrentPassword, setEmailCurrentPassword] = useState("");
  const [emailLoading, setEmailLoading] = useState(false);

  // Discord Guilds & Bot Status
  const [discordGuilds, setDiscordGuilds] = useState<
    Array<{
      id: string;
      name: string;
      icon: string | null;
      role?: string;
      owner?: boolean;
      botInGuild?: boolean;
    }>
  >([]);
  const [justConnected, setJustConnected] = useState(false);
  const [selectedGuild, setSelectedGuild] = useState<{
    id: string;
    name: string;
    icon: string | null;
    role?: string;
    owner?: boolean;
    botInGuild?: boolean;
  } | null>(null);
  const [checkingBot, setCheckingBot] = useState(false);
  const [guildBotStatus, setGuildBotStatus] = useState<{
    botInGuild: boolean;
    selfbotInGuild?: boolean;
    clientId?: string;
    channels?: any[];
    roles?: any[];
    config?: any;
  } | null>(null);

  // Guild Config Subtabs state
  const [guildSubTab, setGuildSubTab] = useState<
    "canais" | "cargos" | "permissoes" | "sessao"
  >("canais");
  const [selectedVoiceChannel, setSelectedVoiceChannel] = useState("");
  const [selectedAnnouncementChannel, setSelectedAnnouncementChannel] =
    useState("");
  const [selectedVoteRoles, setSelectedVoteRoles] = useState<string[]>([]);
  const [selectedStreamRoles, setSelectedStreamRoles] = useState<string[]>([]);
  const [selectedManagerRoles, setSelectedManagerRoles] = useState<string[]>(
    [],
  );
  const [savingGuildConfig, setSavingGuildConfig] = useState(false);
  const [requestingAccess, setRequestingAccess] = useState(false);
  const [isVoiceOpen, setIsVoiceOpen] = useState(false);
  const [isAnnouncementOpen, setIsAnnouncementOpen] = useState(false);

  // Invoices & Billing
  const [invoices, setInvoices] = useState<
    Array<{
      id: string;
      paymentId: string;
      planName: string;
      amount: number;
      status: string;
      isPaid: boolean;
      date: string;
    }>
  >([]);
  const [loadingInvoices, setLoadingInvoices] = useState(false);

  // Discord Rich Presence (RPC) State
  const [rpcPrefs, setRpcPrefs] = useState<DiscordRpcPreferences>({
    enabled: true,
    showButtons: true,
    showTime: true,
  });
  const [rpcStatus, setRpcStatus] = useState<DiscordRpcStatus>({
    connected: false,
    user: null,
    enabled: true,
    hasActivity: false,
  });
  const [extensionModalOpen, setExtensionModalOpen] = useState(false);
  const isDesktopApp =
    typeof window !== "undefined" && Boolean(window.electronAPI?.isElectron);


  useEffect(() => {
    const prefs = getDiscordRpcPreferences();
    const discordInfo = (activeProfile?.discord || user?.discord) as any;
    if (discordInfo) {
      if (typeof discordInfo.activityStatusEnabled === "boolean") {
        prefs.enabled = discordInfo.activityStatusEnabled;
      }
      if (typeof discordInfo.showTime === "boolean") {
        prefs.showTime = discordInfo.showTime;
      }
      if (typeof discordInfo.showButtons === "boolean") {
        prefs.showButtons = discordInfo.showButtons;
      }
    }
    setRpcPrefs(prefs);

    if (
      typeof window !== "undefined" &&
      window.electronAPI?.getDiscordRpcStatus
    ) {
      window.electronAPI
        .getDiscordRpcStatus()
        .then((status) => {
          if (status) setRpcStatus(status as any);
        })
        .catch(() => {});

      const unsub = window.electronAPI.onDiscordRpcStatus?.((status) => {
        if (status) setRpcStatus(status as any);
      });

      return () => {
        unsub?.();
      };
    }
    return undefined;
  }, [activeProfile?.discord, user?.discord]);

  const handleToggleRpcEnabled = async (checked: boolean) => {
    const updated = setDiscordRpcPreferences({ enabled: checked });
    setRpcPrefs({ ...updated });
    if (!checked) {
      clearWatchingPresence();
    }
    try {
      await fetch("/api/discord/preferences", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ enabled: checked }),
      });
      if (fetchUser) await fetchUser(false);
    } catch {}
    toast.success(
      checked
        ? "Status de atividade ativado"
        : "Status de atividade desativado"
    );
  };

  const handleToggleRpcShowTime = async (checked: boolean) => {
    const updated = setDiscordRpcPreferences({ showTime: checked });
    setRpcPrefs({ ...updated });
    try {
      await fetch("/api/discord/preferences", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ showTime: checked }),
      });
      if (fetchUser) await fetchUser(false);
    } catch {}
  };

  const handleToggleRpcShowButtons = async (checked: boolean) => {
    const updated = setDiscordRpcPreferences({ showButtons: checked });
    setRpcPrefs({ ...updated });
    try {
      await fetch("/api/discord/preferences", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ showButtons: checked }),
      });
      if (fetchUser) await fetchUser(false);
    } catch {}
  };

  const handleSelectGuild = async (guild: any) => {
    setSelectedGuild(guild);
    setCheckingBot(true);
    setGuildBotStatus(null);
    try {
      const res = await fetch(`/api/discord/guild-status?guildId=${guild.id}`);
      const data = await res.json();
      setGuildBotStatus(data);
      if (data.config) {
        setSelectedVoiceChannel(data.config.voiceChannelId || "");
        setSelectedAnnouncementChannel(data.config.announcementChannelId || "");
        setSelectedVoteRoles(data.config.voteRoles || []);
        setSelectedStreamRoles(data.config.streamRoles || []);
        setSelectedManagerRoles(data.config.managerRoles || []);
      }
    } catch {
      setGuildBotStatus({ botInGuild: false });
    } finally {
      setCheckingBot(false);
    }
  };

  const handleSaveGuildConfig = async () => {
    if (!selectedGuild) return;
    setSavingGuildConfig(true);
    try {
      const payload = {
        guildId: selectedGuild.id,
        voiceChannelId: selectedVoiceChannel,
        announcementChannelId: selectedAnnouncementChannel,
        voteRoles: selectedVoteRoles,
        streamRoles: selectedStreamRoles,
        managerRoles: selectedManagerRoles,
      };
      const res = await fetch("/api/discord/guild-config", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (res.ok) {
        toast.success("Configurações salvas com sucesso!");
      } else {
        toast.error("Erro ao salvar configurações.");
      }
    } catch {
      toast.error("Erro ao salvar configurações.");
    } finally {
      setSavingGuildConfig(false);
    }
  };

  const handleRequestAccess = async () => {
    if (!selectedGuild) return;
    setRequestingAccess(true);
    try {
      const res = await fetch("/api/discord/request-access", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          guildId: selectedGuild.id,
          guildName: selectedGuild.name,
        }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        toast.success(
          "Solicitação enviada com sucesso! O convite foi enviado ao administrador.",
        );
      } else {
        toast.error(data.error || "Erro ao enviar solicitação.");
      }
    } catch {
      toast.error("Erro ao enviar solicitação.");
    } finally {
      setRequestingAccess(false);
    }
  };

  useEffect(() => {
    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      const tabParam = params.get("tab");
      if (
        tabParam === "aparencia" ||
        tabParam === "discord" ||
        tabParam === "conta" ||
        tabParam === "assinatura" ||
        tabParam === "cobranca" ||
        tabParam === "seguranca" ||
        tabParam === "dispositivos"
      ) {
        setActiveTab(tabParam as TabType);
      }
      if (params.get("connected") === "true") {
        setJustConnected(true);
        if (fetchUser) fetchUser(false);
      }

    }
  }, []);

  useEffect(() => {
    if (!activeProfile || authLoading) return;
    if (activeTab === "discord") {
      fetch("/api/discord/guilds")
        .then((res) => res.json())
        .then((data) => {
          if (data.guilds) setDiscordGuilds(data.guilds);
        })
        .catch(() => {});
    }

    if (activeTab === "cobranca") {
      setLoadingInvoices(true);
      fetch("/api/payments/invoices")
        .then((res) => res.json())
        .then((data) => {
          if (data.invoices) setInvoices(data.invoices);
        })
        .catch(() => {})
        .finally(() => setLoadingInvoices(false));
    }
  }, [activeTab, activeProfile, authLoading]);

  useEffect(() => {
    if (activeProfile) {
      setProfileName(activeProfile.name || "");
      setProfileAvatar(activeProfile.avatarUrl || "");
      setProfilePin(activeProfile.pin || "");
      setShowPinInput(Boolean(activeProfile.hasPin || activeProfile.pin));
    }
  }, [activeProfile]);

  useEffect(() => {
    if (!authLoading) {
      if (!user) router.push("/auth");
      else if (!activeProfile) router.replace("/profiles");
    }
  }, [user, activeProfile, authLoading, router]);

  if (authLoading || !user || !activeProfile) {
    return (
      <div className="min-h-screen flex items-center justify-center text-white bg-[var(--t-bg)]">
        <Loader2 className="animate-spin size-9 text-[var(--t-accent)]" />
      </div>
    );
  }

  const handleUpdateProfile = async () => {
    if (!profileName.trim()) {
      toast.error("O nome do perfil não pode estar vazio.");
      return;
    }
    setContaLoading(true);
    try {
      const cleanPin =
        showPinInput && profilePin.trim().length === 4
          ? profilePin.trim()
          : showPinInput
            ? undefined
            : null;

      const res = await fetch("/api/auth/update-profile", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          profileId: user?.activeProfileId,
          name: profileName.trim(),
          avatarUrl: profileAvatar,
          pin: cleanPin,
        }),
      });
      if (res.ok) {
        toast.success("Perfil e configurações atualizados com sucesso!");
        await fetchUser(false);
      } else {
        const data = await res.json();
        toast.error(data.error || "Erro ao atualizar perfil.");
      }
    } catch {
      toast.error("Erro interno do servidor.");
    } finally {
      setContaLoading(false);
    }
  };

  const handleRemovePin = async () => {
    setContaLoading(true);
    try {
      const res = await fetch("/api/auth/update-profile", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          profileId: user?.activeProfileId,
          name: profileName.trim(),
          avatarUrl: profileAvatar,
          pin: null,
        }),
      });
      if (res.ok) {
        setProfilePin("");
        setShowPinInput(false);
        toast.success("PIN de segurança removido do perfil!");
        await fetchUser(false);
      } else {
        const data = await res.json();
        toast.error(data.error || "Erro ao remover PIN.");
      }
    } catch {
      toast.error("Erro interno ao remover PIN.");
    } finally {
      setContaLoading(false);
    }
  };

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      if (file.size > 4 * 1024 * 1024) {
        toast.error("A imagem deve ter no máximo 4MB");
        return;
      }
      const reader = new FileReader();
      reader.onloadend = () => {
        setProfileAvatar(reader.result as string);
      };
      reader.readAsDataURL(file);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword !== confirmPassword) {
      toast.error("As novas senhas não coincidem.");
      return;
    }
    if (newPassword.length < 6) {
      toast.error("A nova senha deve ter no mínimo 6 caracteres.");
      return;
    }
    setPasswordLoading(true);
    try {
      const res = await fetch("/api/auth/change-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      const data = await res.json();
      if (res.ok) {
        toast.success("Senha atualizada com sucesso!");
        setCurrentPassword("");
        setNewPassword("");
        setConfirmPassword("");
      } else {
        toast.error(data.error || "Erro ao atualizar senha.");
      }
    } catch {
      toast.error("Erro interno do servidor.");
    } finally {
      setPasswordLoading(false);
    }
  };

  const NAV_TABS: {
    key: TabType;
    label: string;
    icon: React.ElementType;
    tag?: string;
  }[] = [
    { key: "aparencia", label: "Aparência & Temas", icon: Sparkles },
    { key: "conta", label: "Conta & PIN", icon: User },
    { key: "seguranca", label: "Segurança", icon: ShieldCheck },
    { key: "assinatura", label: "Assinatura", icon: CreditCard },
    { key: "cobranca", label: "Cobrança", icon: Receipt },
    { key: "dispositivos", label: "Dispositivos", icon: Monitor },
    { key: "discord", label: "Discord", icon: MessageSquare },
  ];

  const hasActivePin = Boolean(
    activeProfile?.hasPin ||
    (activeProfile?.pin && activeProfile?.pin.length === 4),
  );

  return (
    <div className="wyz-page wyz-settings min-h-screen text-white font-sans selection:bg-[var(--t-accent)] selection:text-white relative pb-28 md:pl-[72px]">
      <div aria-hidden="true" className="settings-atmosphere" />

      <SiteHeader />

      <div className="relative mx-auto max-w-[1260px] px-4 pt-24 sm:px-7 md:pt-28 lg:px-10">
        <motion.header initial={reducedMotion ? false : { opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.35 }} className="settings-heading mb-8 border-b border-white/[0.08] pb-7">
          <div className="mb-5 flex items-center gap-2 text-xs text-neutral-500"><button type="button" onClick={() => router.push("/")} className="transition-colors hover:text-white">WyzFlix</button><ChevronRight size={12} /><span className="text-neutral-400">Configurações</span></div>
          <div className="flex items-center justify-between gap-5">
            <div><h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">Configurações</h1><p className="mt-2 text-sm text-neutral-400">Gerencie sua conta e as preferências do seu perfil.</p></div>
            <button type="button" onClick={() => setActiveTab("conta")} className="settings-profile-chip flex shrink-0 items-center gap-3 rounded-xl p-2 text-left transition-colors hover:bg-white/[0.04]">
              <img src={profileAvatar || activeProfile.avatarUrl || "/icon.svg"} alt="" className="size-10 rounded-full object-cover ring-1 ring-white/15" />
              <span className="hidden min-w-0 sm:block"><span className="block max-w-36 truncate text-sm font-medium">{profileName || activeProfile.name}</span><span className="mt-0.5 block text-xs text-neutral-500">Editar perfil</span></span><ChevronRight size={14} className="hidden text-neutral-500 sm:block" />
              <span className="sr-only sm:hidden">Editar perfil</span>
            </button>
          </div>
        </motion.header>
      <div className="flex flex-col items-start gap-6 md:flex-row lg:gap-8">
        <aside className="settings-navigation w-full shrink-0 rounded-xl p-1 md:sticky md:top-6 md:w-52 md:p-2 lg:w-56">
          <p className="mb-3 hidden px-3 pt-1 text-xs font-medium text-neutral-500 md:block">Sua conta</p>

          {/* Nav Tabs */}
          <nav aria-label="Seções de configurações" className="flex md:flex-col gap-1.5 overflow-x-auto no-scrollbar py-1">
            {NAV_TABS.map(({ key, label, icon: Icon }) => {
              const isActive = activeTab === key;
              return (
                <button
                  key={key}
                  type="button"
                  aria-pressed={isActive}
                  aria-controls="settings-panel"
                  onClick={() => { setActiveTab(key); const url = new URL(window.location.href); url.searchParams.set("tab", key); window.history.replaceState(null, "", url); }}
                  className={`settings-nav-item flex items-center gap-3 px-4 py-3.5 rounded-xl text-xs font-medium transition-all duration-200 text-left whitespace-nowrap cursor-pointer relative group ${
                    isActive
                      ? "settings-nav-active text-white border border-white/[0.06]"
                      : "text-neutral-400 hover:text-white hover:bg-neutral-900/40 border border-transparent"
                  }`}
                >
                  {/* Active Crimson Left Indicator */}
                  {isActive && (
                    <motion.div
                      layoutId="activeTabIndicator"
                      className="absolute left-0 top-1/2 -translate-y-1/2 w-0.5 h-4 rounded-full bg-rose-400"
                    />
                  )}
                  <Icon
                    size={16}
                    className={`transition-colors shrink-0 ${
                      isActive
                        ? "text-rose-300"
                        : "text-neutral-500 group-hover:text-neutral-300"
                    }`}
                  />
                  <span className="flex-1 tracking-tight">{label}</span>
                  {isActive && (
                    <ChevronRight
                      size={14}
                      className="text-white/30 hidden md:block"
                    />
                  )}
                </button>
              );
            })}
          </nav>

          <div className="mt-5 hidden border-t border-white/[0.06] px-2 pt-4 md:block">
            <button type="button" onClick={() => router.push("/profiles")} className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-xs text-neutral-500 transition-colors hover:bg-white/[0.03] hover:text-white"><Users size={15} /> Trocar perfil <ArrowRight size={13} className="ml-auto" /></button>
          </div>
        </aside>

        <main id="settings-panel" className="settings-main min-w-0 w-full flex-1 pb-10">
          <motion.div key={activeTab} initial={reducedMotion ? false : { opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3 }}>
          {activeTab === "aparencia" && <AppearanceSettings />}
          {activeTab === "conta" && (
            <div className="space-y-6 animate-in fade-in duration-300">
              {/* Header */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2">
                <div>
                  <div className="flex items-center gap-2 text-[10px] font-extrabold uppercase tracking-[0.25em] text-neutral-500 mb-1">
                    <span>CONTA</span>
                    <span>·</span>
                    <span className="text-[var(--t-accent)]">PERFIL & PIN</span>
                  </div>
                  <h1 className="text-xl sm:text-2xl font-semibold text-white tracking-tight">
                    Perfil & <span className="text-[var(--t-accent)]">Trava PIN</span>
                  </h1>
                  <p className="text-xs sm:text-sm text-neutral-400 mt-1 max-w-lg">
                    Personalize sua foto, nome de exibição e configure um PIN de
                    segurança de 4 dígitos.
                  </p>
                </div>

                <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-neutral-900/80 border border-white/10 shrink-0">
                  <div className="size-2 rounded-full bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.8)]" />
                  <span className="text-[11px] font-bold text-neutral-300">
                    {user.email}
                  </span>
                </div>
              </div>

              {/* Card: Foto & Identidade */}
              <div className="settings-card border border-white/[0.08] rounded-2xl p-6 sm:p-8 shadow-xl">
                <div className="flex items-center gap-3 pb-6 border-b border-white/[0.08] mb-6">
                  <div className="size-9 rounded-xl bg-[var(--t-accent)]/15 border border-[var(--t-accent)]/30 flex items-center justify-center text-[var(--t-accent)]">
                    <User size={18} />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-white">
                      Identidade do Perfil
                    </h3>
                    <p className="text-xs text-neutral-400">
                      Como você é visto na tela de início
                    </p>
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row items-start sm:items-center gap-6 mb-6">
                  {/* Avatar Upload */}
                  <div className="relative group cursor-pointer shrink-0">
                    <div className="size-24 rounded-2xl overflow-hidden border-2 border-white/10 group-hover:border-[var(--t-accent)] transition-all duration-300 shadow-xl shadow-black/60 bg-neutral-950">
                      <img
                        src={profileAvatar || "/placeholder-user.jpg"}
                        alt="Preview"
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <label className="absolute inset-0 rounded-2xl bg-black/60 opacity-0 group-hover:opacity-100 transition-opacity flex flex-col items-center justify-center gap-1 cursor-pointer">
                      <User size={20} className="text-white" />
                      <span className="text-[9px] font-bold text-white uppercase tracking-wider">
                        Trocar
                      </span>
                      <input
                        type="file"
                        accept="image/jpeg, image/png, image/webp"
                        onChange={handleImageUpload}
                        className="hidden"
                      />
                    </label>
                  </div>

                  {/* Name Input */}
                  <div className="flex-1 w-full space-y-2">
                    <label className="text-xs font-medium text-neutral-400 block">
                      Nome do perfil
                    </label>
                    <div className="relative">
                      <div className="absolute left-3.5 top-1/2 -translate-y-1/2 text-neutral-500 pointer-events-none">
                        <User size={16} />
                      </div>
                      <input
                        type="text"
                        value={profileName}
                        onChange={(e) => setProfileName(e.target.value)}
                        maxLength={20}
                        placeholder="Nome do perfil..."
                        className="h-12 w-full rounded-xl border border-white/10 bg-neutral-950/80 hover:bg-neutral-950 focus:bg-black pl-11 pr-14 text-white text-sm placeholder:text-neutral-500 focus:outline-none focus:border-[var(--t-accent)] focus:ring-2 focus:ring-[var(--t-accent)]/20 transition-all font-medium"
                      />
                      <span className="absolute right-3.5 top-1/2 -translate-y-1/2 text-[10px] font-bold text-neutral-600">
                        {profileName.length}/20
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Card: PIN do Perfil */}
              <div className="settings-card border border-white/[0.08] rounded-2xl p-6 sm:p-8 shadow-xl">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-white/[0.08] mb-6">
                  <div className="flex items-center gap-3">
                    <div className="size-9 rounded-xl bg-amber-400/10 border border-amber-400/30 flex items-center justify-center text-amber-400">
                      <Lock size={18} />
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="text-sm font-bold text-white">
                          Trava PIN do Perfil
                        </h3>
                        {hasActivePin ? (
                          <span className="px-2.5 py-0.5 rounded-full bg-amber-400/10 border border-amber-400/30 text-[10px] font-bold text-amber-400 uppercase tracking-wider">
                            Ativo
                          </span>
                        ) : (
                          <span className="px-2.5 py-0.5 rounded-full bg-neutral-800 border border-white/10 text-[10px] font-bold text-neutral-400 uppercase tracking-wider">
                            Desativado
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-neutral-400">
                        Exige uma senha de 4 dígitos para entrar neste perfil
                      </p>
                    </div>
                  </div>

                  {/* Toggle button */}
                  {!showPinInput ? (
                    <button
                      type="button"
                      onClick={() => setShowPinInput(true)}
                      className="px-4 py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-bold text-white transition-all self-start sm:self-auto cursor-pointer"
                    >
                      Configurar PIN
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={handleRemovePin}
                      disabled={contaLoading}
                      className="px-4 py-2 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/30 text-xs font-bold text-rose-400 transition-all self-start sm:self-auto flex items-center gap-1.5 cursor-pointer"
                    >
                      <Trash2 size={13} />
                      Desativar PIN
                    </button>
                  )}
                </div>

                {/* PIN Input Area */}
                {showPinInput ? (
                  <div className="space-y-4 max-w-md">
                    <div>
                      <label className="text-xs font-medium text-neutral-400 block mb-1.5">
                        PIN de 4 dígitos
                      </label>
                      <div className="relative">
                        <div className="absolute left-3.5 top-1/2 -translate-y-1/2 text-neutral-500 pointer-events-none">
                          <KeyRound size={16} />
                        </div>
                        <input
                          type={showPinDigits ? "text" : "password"}
                          inputMode="numeric"
                          maxLength={4}
                          value={profilePin}
                          onChange={(e) =>
                            setProfilePin(e.target.value.replace(/\D/g, ""))
                          }
                          placeholder="Ex: 1234"
                          className="h-12 w-full rounded-xl border border-white/10 bg-neutral-950/80 hover:bg-neutral-950 focus:bg-black pl-11 pr-11 text-white text-base tracking-[0.3em] font-mono placeholder:text-neutral-600 placeholder:tracking-normal focus:outline-none focus:border-[var(--t-accent)] focus:ring-2 focus:ring-[var(--t-accent)]/20 transition-all"
                        />
                        <button
                          type="button"
                          onClick={() => setShowPinDigits(!showPinDigits)}
                          className="absolute right-3.5 top-1/2 -translate-y-1/2 text-neutral-500 hover:text-white transition-colors"
                        >
                          {showPinDigits ? (
                            <EyeOff size={16} />
                          ) : (
                            <Eye size={16} />
                          )}
                        </button>
                      </div>
                      <p className="text-[11px] text-neutral-500 mt-1.5">
                        Digite exatamente 4 números. Ao clicar no perfil, este
                        PIN será solicitado.
                      </p>
                    </div>
                  </div>
                ) : (
                  <div className="p-4 rounded-xl bg-neutral-950/40 border border-white/[0.04] text-xs text-neutral-400 flex items-center gap-2.5">
                    <Shield size={16} className="text-neutral-500 shrink-0" />
                    <span>
                      Nenhum PIN ativo. Qualquer pessoa pode alternar livremente
                      para este perfil.
                    </span>
                  </div>
                )}
              </div>

              {/* Bottom Action Save Bar */}
              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={handleUpdateProfile}
                  disabled={contaLoading}
                  className="settings-primary h-11 px-8 text-white transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                >
                  {contaLoading ? (
                    <Loader2 className="animate-spin size-4" />
                  ) : (
                    <Check size={15} />
                  )}
                  <span>Salvar Alterações</span>
                </button>
              </div>
            </div>
          )}

          {activeTab === "seguranca" && (
            <div className="space-y-6 animate-in fade-in duration-300">
              {/* Header */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2">
                <div>
                  <div className="flex items-center gap-2 text-[10px] font-extrabold uppercase tracking-[0.25em] text-neutral-500 mb-1">
                    <span>SEGURANÇA</span>
                    <span>·</span>
                    <span className="text-[var(--t-accent)]">SENHA & E-MAIL</span>
                  </div>
                  <h1 className="text-xl sm:text-2xl font-semibold text-white tracking-tight">
                    Senha & <span className="text-[var(--t-accent)]">Acesso</span>
                  </h1>
                  <p className="text-xs sm:text-sm text-neutral-400 mt-1 max-w-lg">
                    Gerencie suas credenciais de acesso da conta principal e
                    mantenha tudo protegido.
                  </p>
                </div>

                <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[var(--t-accent)]/10 border border-[var(--t-accent)]/30 text-[var(--t-accent)] text-xs font-bold tracking-wider uppercase shrink-0">
                  <ShieldCheck size={14} />
                  <span>Acesso e credenciais</span>
                </div>
              </div>

              {/* Grid 2 Cards: Trocar Senha & Trocar E-mail */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {/* Card: Trocar Senha */}
                <div className="settings-card border border-white/[0.08] rounded-2xl p-6 sm:p-8 shadow-xl flex flex-col justify-between">
                  <div>
                    <div className="flex items-center gap-3 pb-5 border-b border-white/[0.08] mb-5">
                      <div className="size-9 rounded-xl bg-[var(--t-accent)]/15 border border-[var(--t-accent)]/30 flex items-center justify-center text-[var(--t-accent)]">
                        <Lock size={18} />
                      </div>
                      <div>
                        <h3 className="text-sm font-bold text-white">
                          Trocar Senha
                        </h3>
                        <p className="text-xs text-neutral-400">
                          Atualize sua senha de login
                        </p>
                      </div>
                    </div>

                    <form onSubmit={handleChangePassword} className="space-y-4">
                      {[
                        {
                          label: "Senha Atual",
                          val: currentPassword,
                          set: setCurrentPassword,
                          show: showCurrentPwd,
                          toggle: () => setShowCurrentPwd((v) => !v),
                        },
                        {
                          label: "Nova Senha",
                          val: newPassword,
                          set: setNewPassword,
                          show: showNewPwd,
                          toggle: () => setShowNewPwd((v) => !v),
                        },
                        {
                          label: "Confirmar Nova Senha",
                          val: confirmPassword,
                          set: setConfirmPassword,
                          show: showConfirmPwd,
                          toggle: () => setShowConfirmPwd((v) => !v),
                        },
                      ].map(({ label, val, set, show, toggle }) => (
                        <div key={label}>
                          <label className="text-xs font-medium text-neutral-400 block mb-1.5">
                            {label}
                          </label>
                          <div className="relative">
                            <div className="absolute left-3.5 top-1/2 -translate-y-1/2 text-neutral-500 pointer-events-none">
                              <Lock size={15} />
                            </div>
                            <input
                              type={show ? "text" : "password"}
                              value={val}
                              onChange={(e) => set(e.target.value)}
                              placeholder="••••••••"
                              className="h-11 w-full rounded-xl border border-white/10 bg-neutral-950/80 hover:bg-neutral-950 focus:bg-black pl-10 pr-10 text-white text-sm font-mono placeholder:text-neutral-600 focus:outline-none focus:border-[var(--t-accent)] focus:ring-2 focus:ring-[var(--t-accent)]/20 transition-all"
                              required
                            />
                            <button
                              type="button"
                              onClick={toggle}
                              className="absolute right-3.5 top-1/2 -translate-y-1/2 text-neutral-500 hover:text-white transition-colors"
                            >
                              {show ? <EyeOff size={15} /> : <Eye size={15} />}
                            </button>
                          </div>
                        </div>
                      ))}

                      <div className="pt-2">
                        <button
                          type="submit"
                          disabled={passwordLoading}
                          className="settings-primary w-full h-11 text-white transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                        >
                          {passwordLoading ? (
                            <Loader2 className="animate-spin size-4" />
                          ) : null}
                          <span>Atualizar Senha</span>
                          <ArrowRight size={14} />
                        </button>
                      </div>
                    </form>
                  </div>
                </div>

                {/* Card: E-mail da Conta */}
                <div className="settings-card border border-white/[0.08] rounded-2xl p-6 sm:p-8 shadow-xl flex flex-col justify-between">
                  <div>
                    <div className="flex items-center gap-3 pb-5 border-b border-white/[0.08] mb-5">
                      <div className="size-9 rounded-xl bg-[var(--t-accent)]/15 border border-[var(--t-accent)]/30 flex items-center justify-center text-[var(--t-accent)]">
                        <Mail size={18} />
                      </div>
                      <div>
                        <h3 className="text-sm font-bold text-white">
                          E-mail da Conta
                        </h3>
                        <p className="text-xs text-neutral-400">
                          Endereço principal de login
                        </p>
                      </div>
                    </div>

                    <div className="space-y-4">
                      <div>
                        <label className="text-xs font-medium text-neutral-400 block mb-1.5">
                          E-mail Atual
                        </label>
                        <div className="relative">
                          <div className="absolute left-3.5 top-1/2 -translate-y-1/2 text-neutral-500">
                            <Mail size={15} />
                          </div>
                          <input
                            type="email"
                            value={user.email}
                            disabled
                            className="h-11 w-full rounded-xl border border-white/5 bg-neutral-950/40 pl-10 pr-4 text-neutral-400 text-sm font-medium cursor-not-allowed"
                          />
                        </div>
                      </div>

                      <div>
                        <label className="text-xs font-medium text-neutral-400 block mb-1.5">
                          Novo E-mail
                        </label>
                        <div className="relative">
                          <div className="absolute left-3.5 top-1/2 -translate-y-1/2 text-neutral-500">
                            <Mail size={15} />
                          </div>
                          <input
                            type="email"
                            value={newEmail}
                            onChange={(e) => setNewEmail(e.target.value)}
                            placeholder="seu@novoemail.com"
                            className="h-11 w-full rounded-xl border border-white/10 bg-neutral-950/80 hover:bg-neutral-950 focus:bg-black pl-10 pr-4 text-white text-sm placeholder:text-neutral-600 focus:outline-none focus:border-[var(--t-accent)] focus:ring-2 focus:ring-[var(--t-accent)]/20 transition-all"
                          />
                        </div>
                      </div>

                      <div>
                        <label className="text-xs font-medium text-neutral-400 block mb-1.5">
                          Confirmar com Senha Atual
                        </label>
                        <div className="relative">
                          <div className="absolute left-3.5 top-1/2 -translate-y-1/2 text-neutral-500">
                            <Lock size={15} />
                          </div>
                          <input
                            type="password"
                            value={emailCurrentPassword}
                            onChange={(e) =>
                              setEmailCurrentPassword(e.target.value)
                            }
                            placeholder="••••••••"
                            className="h-11 w-full rounded-xl border border-white/10 bg-neutral-950/80 hover:bg-neutral-950 focus:bg-black pl-10 pr-4 text-white text-sm font-mono placeholder:text-neutral-600 focus:outline-none focus:border-[var(--t-accent)] focus:ring-2 focus:ring-[var(--t-accent)]/20 transition-all"
                          />
                        </div>
                      </div>

                      <div className="pt-2">
                        <button
                          type="button"
                          onClick={() =>
                            toast.info(
                              "Link de confirmação enviado para seu novo e-mail!",
                            )
                          }
                          className="settings-primary w-full h-11 text-white transition-all flex items-center justify-center gap-2 cursor-pointer"
                        >
                          <span>Atualizar E-mail</span>
                          <ArrowRight size={14} />
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Card: Sessões & Dispositivos link */}
              <div className="settings-card border border-white/[0.08] rounded-2xl p-6 sm:p-8 shadow-xl flex flex-col sm:flex-row sm:items-center justify-between gap-6">
                <div className="flex items-center gap-4">
                  <div className="size-11 rounded-2xl bg-[var(--t-accent)]/15 border border-[var(--t-accent)]/30 flex items-center justify-center text-[var(--t-accent)] shrink-0">
                    <Monitor size={22} />
                  </div>
                  <div>
                    <h3 className="text-base font-bold text-white">
                      Dispositivos & Sessões Ativas
                    </h3>
                    <p className="text-xs text-neutral-400 mt-0.5">
                      Gerencie os aparelhos onde sua conta do WyzFlix está
                      conectada.
                    </p>
                  </div>
                </div>

                <button
                  onClick={() => setActiveTab("dispositivos")}
                  className="h-10 px-5 rounded-xl border border-white/10 hover:border-[var(--t-accent)]/60 bg-white/5 hover:bg-[var(--t-accent)]/10 text-white font-bold text-xs uppercase tracking-wider transition-all flex items-center gap-2 shrink-0 cursor-pointer"
                >
                  <span>Ver Dispositivos</span>
                  <ArrowRight size={14} />
                </button>
              </div>
            </div>
          )}

          {activeTab === "assinatura" && (
            <div className="space-y-6 animate-in fade-in duration-300">
              {/* Header */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2">
                <div>
                  <div className="flex items-center gap-2 text-[10px] font-extrabold uppercase tracking-[0.25em] text-neutral-500 mb-1">
                    <span>ASSINATURA</span>
                    <span>·</span>
                    <span className="text-[var(--t-accent)]">SEU PLANO</span>
                  </div>
                  <h1 className="text-xl sm:text-2xl font-semibold text-white tracking-tight">
                    Plano & <span className="text-[var(--t-accent)]">Acesso</span>
                  </h1>
                  <p className="text-xs sm:text-sm text-neutral-400 mt-1 max-w-lg">
                    Visualize o plano atual da sua conta, validade e renove com
                    PIX instantâneo.
                  </p>
                </div>

                {user.isDev ? (
                  <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[var(--t-accent)]/20 border border-[var(--t-accent)]/40 text-[var(--t-accent)] text-xs font-black tracking-wider uppercase shrink-0">
                    <div className="size-2 rounded-full bg-[var(--t-accent)] animate-pulse" />
                    <span>Desenvolvedor DEV</span>
                  </div>
                ) : user.hasActiveSubscription ? (
                  <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 text-xs font-bold tracking-wider uppercase shrink-0">
                    <div className="size-2 rounded-full bg-emerald-400 animate-pulse" />
                    <span>Plano Ativo</span>
                  </div>
                ) : (
                  <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-amber-500/10 border border-amber-500/30 text-amber-400 text-xs font-bold tracking-wider uppercase shrink-0">
                    <div className="size-2 rounded-full bg-amber-400" />
                    <span>Sem Assinatura</span>
                  </div>
                )}
              </div>

              {/* Plano Atual */}
              <div className="settings-card border border-white/[0.08] rounded-2xl p-6 sm:p-8 shadow-xl">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-white/[0.08] mb-6">
                  <div>
                    <span className="text-[10px] font-extrabold uppercase tracking-widest text-[var(--t-accent)]">
                      STATUS DO PLANO
                    </span>
                    <h2 className="text-xl sm:text-2xl font-semibold text-white tracking-tight mt-0.5">
                      {user.isDev
                        ? "Acesso Desenvolvedor (Vitalício)"
                        : user.subscription?.planName || "Nenhum plano ativo"}
                    </h2>
                  </div>
                  <div className="text-left sm:text-right">
                    <span className="text-2xl sm:text-3xl font-black text-white">
                      {user.isDev
                        ? "VIP"
                        : user.hasActiveSubscription
                          ? `R$ ${user.subscription?.price?.toFixed(2) || "16,90"}`
                          : "R$ 0,00"}
                    </span>
                    <span className="text-xs font-bold text-neutral-400 block">
                      {user.isDev
                        ? "Acesso total irrestrito"
                        : "/ mês via Wyz Bots"}
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-6">
                  <div className="p-4 rounded-xl border border-white/[0.06] bg-neutral-950/60 flex items-center gap-3.5">
                    <div className="size-10 rounded-xl bg-[var(--t-accent)]/15 flex items-center justify-center text-[var(--t-accent)] shrink-0">
                      <Users size={20} />
                    </div>
                    <div>
                      <p className="text-[10px] font-extrabold uppercase tracking-widest text-neutral-400">
                        Telas Simultâneas
                      </p>
                      <p className="text-lg font-black text-white">
                        {user.isDev
                          ? "Ilimitadas"
                          : `${user.subscription?.screens || 0} Telas`}
                      </p>
                    </div>
                  </div>

                  <div className="p-4 rounded-xl border border-white/[0.06] bg-neutral-950/60 flex items-center gap-3.5">
                    <div className="size-10 rounded-xl bg-[var(--t-accent)]/15 flex items-center justify-center text-[var(--t-accent)] shrink-0">
                      <Calendar size={20} />
                    </div>
                    <div>
                      <p className="text-[10px] font-extrabold uppercase tracking-widest text-neutral-400">
                        Validade do Acesso
                      </p>
                      <p className="text-lg font-black text-white">
                        {user.isDev
                          ? "Vitalício"
                          : user.subscription?.expiresAt
                            ? new Date(
                                user.subscription.expiresAt,
                              ).toLocaleDateString("pt-BR", {
                                day: "2-digit",
                                month: "long",
                                year: "numeric",
                              })
                            : "Inativo"}
                      </p>
                    </div>
                  </div>
                </div>

                {user.hasActiveSubscription &&
                  !user.isDev &&
                  user.subscription?.expiresAt && (
                    <div className="p-4 rounded-xl border border-emerald-500/20 bg-emerald-500/5 flex items-center gap-3 mb-6">
                      <CheckCircle
                        size={18}
                        className="text-emerald-400 shrink-0"
                      />
                      <p className="text-xs text-neutral-300">
                        Vencimento:{" "}
                        <strong className="text-white">
                          {new Date(
                            user.subscription.expiresAt,
                          ).toLocaleDateString("pt-BR")}
                        </strong>{" "}
                        ({user.subscription.daysRemaining} dias restantes)
                      </p>
                    </div>
                  )}

                {!user.hasActiveSubscription && (
                  <div className="p-4 rounded-xl border border-amber-500/20 bg-amber-500/5 flex items-center gap-3 mb-6">
                    <Lock size={18} className="text-amber-400 shrink-0" />
                    <p className="text-xs text-neutral-300">
                      Você precisa de uma assinatura ativa para conseguir
                      reproduzir filmes, séries e animes na WyzFlix.
                    </p>
                  </div>
                )}

                <div className="flex flex-col sm:flex-row gap-3">
                  <button
                    onClick={() => router.push("/planos")}
                    className="flex-1 h-12 rounded-xl bg-gradient-to-r from-[var(--t-accent)] via-[var(--t-accent)] to-[var(--t-accent)] hover:from-[var(--t-accent)] hover:to-[var(--t-accent)] text-white font-bold text-xs uppercase tracking-wider shadow-lg shadow-[var(--t-accent)]/25 hover:scale-[1.01] active:scale-[0.99] transition-all flex items-center justify-center gap-2.5 cursor-pointer"
                  >
                    <QrCode size={18} />
                    <span>
                      {user.hasActiveSubscription
                        ? "Renovar / Alterar Plano com PIX"
                        : "Escolher um Plano & Assinar"}
                    </span>
                  </button>

                  {user.isDev && (
                    <button
                      onClick={() => router.push("/admin")}
                      className="h-12 px-6 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 text-white font-bold text-xs uppercase tracking-wider transition-all flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <ShieldCheck size={16} />
                      <span>Ir para Painel DEV</span>
                    </button>
                  )}
                </div>
              </div>

              {/* Comparativo de Planos */}
              <div className="settings-card border border-white/[0.08] rounded-2xl p-6 sm:p-8 shadow-xl">
                <h3 className="text-sm font-bold text-white mb-4">
                  Conheça Todos os Planos Disponíveis
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  {[
                    {
                      tag: "Plano 1 Tela",
                      price: "R$ 9,90",
                      screens: "1 Tela · Full HD 1080p",
                      id: "plano_1_tela",
                    },
                    {
                      tag: "Plano 2 Telas",
                      price: "R$ 16,90",
                      screens: "2 Telas · Full HD & 4K",
                      id: "plano_2_telas",
                    },
                    {
                      tag: "Plano 5 Telas",
                      price: "R$ 24,90",
                      screens: "5 Telas · Ultra HD 4K Max",
                      id: "plano_5_telas",
                    },
                  ].map(({ tag, price, screens, id }) => (
                    <div
                      key={id}
                      className="p-5 rounded-xl border border-white/10 bg-neutral-950/60 flex flex-col justify-between gap-4"
                    >
                      <div>
                        <span className="text-[10px] font-extrabold uppercase tracking-widest text-[var(--t-accent)] block mb-1">
                          {tag}
                        </span>
                        <div className="flex items-baseline gap-1 mb-1">
                          <span className="text-2xl font-black text-white">
                            {price}
                          </span>
                          <span className="text-xs text-neutral-400">/mês</span>
                        </div>
                        <p className="text-xs text-neutral-400">{screens}</p>
                      </div>
                      <button
                        onClick={() => router.push("/planos")}
                        className="h-10 w-full rounded-lg border border-[var(--t-accent)]/40 bg-[var(--t-accent)]/10 hover:bg-[var(--t-accent)] text-white font-bold text-xs uppercase tracking-wider transition-all flex items-center justify-center gap-2 cursor-pointer"
                      >
                        <Sparkles size={14} />
                        <span>Ver Planos</span>
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {activeTab === "cobranca" && (
            <div className="space-y-6 animate-in fade-in duration-300">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2">
                <div>
                  <div className="flex items-center gap-2 text-[10px] font-extrabold uppercase tracking-[0.25em] text-neutral-500 mb-1">
                    <span>COBRANÇA</span>
                    <span>·</span>
                    <span className="text-[var(--t-accent)]">HISTÓRICO</span>
                  </div>
                  <h1 className="text-xl sm:text-2xl font-semibold text-white tracking-tight">
                    Faturas & <span className="text-[var(--t-accent)]">Histórico</span>
                  </h1>
                  <p className="text-xs sm:text-sm text-neutral-400 mt-1 max-w-lg">
                    Acompanhe os comprovantes de pagamento e faturas da sua
                    assinatura WyzFlix.
                  </p>
                </div>
              </div>

              {/* Histórico */}
              <div className="settings-card border border-white/[0.08] rounded-2xl p-6 sm:p-8 shadow-xl space-y-4">
                <h3 className="text-sm font-bold text-white mb-2">
                  Comprovantes de Pagamento
                </h3>

                {loadingInvoices ? (
                  <div className="py-8 flex justify-center">
                    <Loader2 className="animate-spin size-6 text-[var(--t-accent)]" />
                  </div>
                ) : invoices.length === 0 ? (
                  <div className="py-8 text-center space-y-3">
                    <Receipt size={32} className="text-neutral-500 mx-auto" />
                    <p className="text-xs text-neutral-400">
                      Nenhum comprovante de pagamento registrado ainda.
                    </p>
                    <button
                      onClick={() => router.push("/planos")}
                      className="px-4 py-2 rounded-xl bg-[var(--t-accent)] hover:bg-[var(--t-accent)] text-white font-bold text-xs uppercase tracking-wider transition-all cursor-pointer"
                    >
                      Assinar um Plano
                    </button>
                  </div>
                ) : (
                  invoices.map((item) => (
                    <div
                      key={item.id}
                      className="p-4 rounded-xl border border-white/[0.06] bg-neutral-950/60 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-3.5">
                        <div className="size-10 rounded-xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-emerald-400 shrink-0">
                          <CheckCircle size={18} />
                        </div>
                        <div>
                          <p className="text-sm font-bold text-white">
                            {item.planName}
                          </p>
                          <p className="text-xs text-neutral-400">
                            {item.date} · ID: {item.paymentId}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-4 self-end sm:self-auto">
                        <span className="text-sm font-black text-white">
                          R$ {item.amount?.toFixed(2)}
                        </span>
                        <span className="px-2.5 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/30 text-[10px] font-bold text-emerald-400 uppercase tracking-wider">
                          {item.status}
                        </span>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {activeTab === "dispositivos" && (
            <div className="space-y-6 animate-in fade-in duration-300">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2">
                <div>
                  <div className="flex items-center gap-2 text-[10px] font-extrabold uppercase tracking-[0.25em] text-neutral-500 mb-1">
                    <span>SESSÕES</span>
                    <span>·</span>
                    <span className="text-[var(--t-accent)]">DISPOSITIVOS</span>
                  </div>
                  <h1 className="text-xl sm:text-2xl font-semibold text-white tracking-tight">
                    Aparelhos <span className="text-[var(--t-accent)]">Conectados</span>
                  </h1>
                  <p className="text-xs sm:text-sm text-neutral-400 mt-1 max-w-lg">
                    Veja onde você está logado e desconecte qualquer sessão
                    suspeita.
                  </p>
                </div>
              </div>

              <div className="settings-card border border-white/[0.08] rounded-2xl p-6 sm:p-8 shadow-xl space-y-4">
                {[
                  {
                    name: "WyzFlix Desktop Client (Windows)",
                    type: "Computador",
                    icon: Laptop,
                    profile: profileName,
                    active: "Ativo agora",
                    current: true,
                    isDesktopApp: true,
                  },
                  {
                    name: "Navegador Web (Chrome/Safari)",
                    type: "Navegador",
                    icon: Monitor,
                    profile: profileName,
                    active: "Último acesso: há 1 hora",
                    current: false,
                  },
                  {
                    name: "WyzFlix App (Mobile)",
                    type: "Smartphone",
                    icon: Smartphone,
                    profile: profileName,
                    active: "Último acesso: há 2 horas",
                    current: false,
                  },
                ].map((d, i) => (
                  <div
                    key={i}
                    className="p-4 rounded-xl border border-white/[0.06] bg-neutral-950/60 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                  >
                    <div className="flex items-center gap-3.5">
                      <div className="size-11 rounded-xl bg-[var(--t-accent)]/15 border border-[var(--t-accent)]/30 flex items-center justify-center text-[var(--t-accent)] shrink-0">
                        <d.icon size={20} />
                      </div>
                      <div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <p className="text-sm font-bold text-white">
                            {d.name}
                          </p>
                          {d.current && (
                            <span className="px-2 py-0.5 rounded-full bg-emerald-500/10 border border-emerald-500/30 text-[9px] font-bold text-emerald-400 uppercase tracking-wider">
                              Este Aparelho
                            </span>
                          )}
                          {d.isDesktopApp && (
                            <span className="px-2 py-0.5 rounded-full bg-[var(--t-accent)]/15 border border-[var(--t-accent)]/30 text-[9px] font-bold text-pink-400 uppercase tracking-wider">
                              Auto-Update GitHub
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-neutral-400 mt-0.5">
                          {d.active}
                        </p>
                      </div>
                    </div>

                    {d.isDesktopApp ? (
                      <button
                        onClick={() => {
                          if (
                            typeof window !== "undefined" &&
                            window.electronAPI?.isElectron
                          ) {
                            window.electronAPI.checkForUpdates();
                            toast.info("Verificando se há atualizações......");
                          } else {
                            toast.info(
                              "WyzFlix Desktop: O auto-updater verifica lançamentos no GitHub a cada 15 minutos e ao iniciar.",
                            );
                          }
                        }}
                        className="px-3 py-1.5 rounded-lg border border-[var(--t-accent)]/40 bg-[var(--t-accent)]/10 hover:bg-[var(--t-accent)]/20 text-xs font-bold text-white transition-colors self-start sm:self-auto cursor-pointer flex items-center gap-1.5"
                      >
                        <RefreshCw size={13} className="text-[var(--t-accent)]" />
                        <span>Verificar Atualizações</span>
                      </button>
                    ) : !d.current ? (
                      <button
                        onClick={() =>
                          toast.success("Sessão desconectada com sucesso!")
                        }
                        className="px-3 py-1.5 rounded-lg border border-rose-500/30 bg-rose-500/10 hover:bg-rose-500/20 text-xs font-bold text-rose-400 transition-colors self-start sm:self-auto cursor-pointer"
                      >
                        Desconectar
                      </button>
                    ) : null}
                  </div>
                ))}
              </div>
            </div>
          )}

          {activeTab === "discord" && (
            <div className="animate-in fade-in duration-300">
              {selectedGuild ? (
                /* ═════════ DEDICATED FULL SERVER VIEW (OPENED AS NEW PAGE) ═════════ */
                <div className="space-y-6">
                  {/* Breadcrumb Navigation */}
                  <div className="flex items-center gap-2 text-xs font-mono font-bold tracking-widest text-neutral-400 uppercase">
                    <button
                      onClick={() => {
                        setSelectedGuild(null);
                        setIsVoiceOpen(false);
                        setIsAnnouncementOpen(false);
                      }}
                      className="hover:text-white transition-colors cursor-pointer flex items-center gap-1.5 py-1"
                    >
                      <span className="text-sm">←</span>
                      <span>SERVIDORES</span>
                    </button>
                    <span>/</span>
                    <span className="text-white">
                      {selectedGuild.name.toUpperCase()}
                    </span>
                  </div>

                  {/* Server Header */}
                  <div className="flex items-center gap-4">
                    {selectedGuild.icon ? (
                      <img
                        src={selectedGuild.icon}
                        alt={selectedGuild.name}
                        className="size-16 sm:size-20 rounded-2xl object-cover border border-white/10 shadow-lg shrink-0"
                      />
                    ) : (
                      <div className="size-16 sm:size-20 rounded-2xl bg-gradient-to-br from-[var(--t-accent)] to-[var(--t-secondary)] border border-white/10 flex items-center justify-center text-white font-black text-2xl shadow-lg shrink-0">
                        {selectedGuild.name.charAt(0).toUpperCase()}
                      </div>
                    )}
                    <div className="space-y-1.5">
                      <h2 className="text-xl sm:text-2xl font-semibold text-white tracking-tight">
                        {selectedGuild.name}
                      </h2>
                      <div className="flex items-center gap-2">
                        <span className="px-2.5 py-0.5 rounded-full bg-white/10 border border-white/10 text-[10px] font-extrabold uppercase tracking-wider text-neutral-300">
                          {selectedGuild.role ||
                            (selectedGuild.owner ? "OWNER" : "ADMIN")}
                        </span>
                        <span className="text-xs text-neutral-500 font-mono">
                          ID {selectedGuild.id}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Status Box */}
                  {checkingBot ? (
                    <div className="p-8 rounded-2xl bg-neutral-950/60 border border-white/10 flex items-center justify-center gap-3 text-neutral-400 text-sm">
                      <Loader2 className="size-5 animate-spin text-amber-400" />
                      <span>Verificando presença do bot no servidor...</span>
                    </div>
                  ) : !guildBotStatus?.botInGuild ? (
                    /* ═════════ BOT NOT IN SERVER CARD ═════════ */
                    <div className="border border-amber-500/25 bg-[var(--t-surface)]/80 backdrop-blur-xl rounded-2xl p-6 sm:p-7 shadow-xl space-y-4">
                      <div>
                        <h3 className="text-base sm:text-lg font-bold text-amber-200 tracking-tight">
                          Bot ainda não está nesse servidor.
                        </h3>
                        <p className="text-xs sm:text-sm text-neutral-300/90 mt-1 max-w-xl leading-relaxed">
                          Precisamos do bot no server pra listar canais, cargos
                          e operar transmissões. Adiciona uma vez e depois volta
                          aqui pra configurar.
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-3 pt-1">
                        <a
                          href={`https://discord.com/oauth2/authorize?client_id=${guildBotStatus?.clientId || "1510901395346292736"}&permissions=36755610&scope=bot%20applications.commands&guild_id=${selectedGuild.id}&disable_guild_select=true`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="h-10 px-6 rounded-full bg-amber-400 hover:bg-amber-300 text-black font-black text-xs uppercase tracking-wider transition-all flex items-center gap-2 cursor-pointer shadow-lg shadow-amber-400/25 active:scale-95"
                        >
                          <span>Adicionar bot</span>
                          <span>→</span>
                        </a>

                        <button
                          onClick={() => handleSelectGuild(selectedGuild)}
                          className="h-10 px-5 rounded-full border border-white/15 bg-white/5 hover:bg-white/10 text-white font-semibold text-xs transition-all cursor-pointer"
                        >
                          Já adicionei, verificar novamente
                        </button>
                      </div>
                    </div>
                  ) : (
                    /* ═════════ BOT IS IN SERVER (SCREENSHOTS 1, 2, 3, 4) ═════════ */
                    <div className="space-y-6">
                      {/* Self-bot Not In Server Warning Box (Screenshot 1) */}
                      {!guildBotStatus?.selfbotInGuild && (
                        <div className="border border-amber-500/25 bg-[var(--t-surface)]/80 backdrop-blur-xl rounded-2xl p-6 sm:p-7 shadow-xl space-y-4">
                          <div>
                            <h3 className="text-base sm:text-lg font-bold text-amber-200 tracking-tight">
                              Self-bot fora do server
                            </h3>
                            <p className="text-xs sm:text-sm text-neutral-300/90 mt-1 max-w-2xl leading-relaxed">
                              A conta de transmissão (self-bot) ainda não está
                              nesse server. Você pode configurar as opções
                              abaixo, mas só vai conseguir transmitir depois de
                              solicitar acesso e a conta ser adicionada.
                            </p>
                          </div>
                          <button
                            onClick={handleRequestAccess}
                            disabled={requestingAccess}
                            className="h-10 px-6 rounded-full bg-amber-400 hover:bg-amber-300 text-black font-black text-xs uppercase tracking-wider transition-all flex items-center gap-2 cursor-pointer shadow-lg shadow-amber-400/25 active:scale-95 disabled:opacity-50"
                          >
                            {requestingAccess ? (
                              <>
                                <Loader2 className="size-4 animate-spin text-black" />
                                <span>Enviando solicitação...</span>
                              </>
                            ) : (
                              <span>Solicitar acesso</span>
                            )}
                          </button>
                        </div>
                      )}

                      {/* Sub-Tabs Navigation (Canais, Cargos, Permissões, Sessão) */}
                      <div className="border-b border-white/10 flex items-center gap-8 text-sm font-semibold">
                        {[
                          { id: "canais", label: "Canais" },
                          { id: "cargos", label: "Cargos" },
                          { id: "permissoes", label: "Permissões" },
                          { id: "sessao", label: "Sessão" },
                        ].map((tab) => (
                          <button
                            key={tab.id}
                            onClick={() => {
                              setGuildSubTab(tab.id as any);
                              setIsVoiceOpen(false);
                              setIsAnnouncementOpen(false);
                            }}
                            className={`pb-3 relative transition-colors cursor-pointer ${
                              guildSubTab === tab.id
                                ? "text-white font-bold"
                                : "text-neutral-400 hover:text-white"
                            }`}
                          >
                            {tab.label}
                            {guildSubTab === tab.id && (
                              <motion.div
                                layoutId="guildSubTabUnderline"
                                className="absolute bottom-0 left-0 right-0 h-0.5 bg-white rounded-full"
                              />
                            )}
                          </button>
                        ))}
                      </div>

                      {guildSubTab === "canais" && (
                        <div className="bg-neutral-950/70 border border-white/10 rounded-2xl p-6 sm:p-7 space-y-6 shadow-xl">
                          {/* CANAL DE VOZ */}
                          <div className="space-y-2 relative">
                            <label className="text-[10px] font-mono font-bold tracking-widest text-neutral-400 uppercase block">
                              CANAL DE VOZ
                            </label>
                            <div className="relative">
                              <button
                                type="button"
                                onClick={() => {
                                  setIsVoiceOpen(!isVoiceOpen);
                                  setIsAnnouncementOpen(false);
                                }}
                                className="w-full h-12 rounded-xl bg-neutral-900/90 hover:bg-neutral-800/90 border border-white/10 hover:border-white/20 px-4 text-sm text-white flex items-center justify-between transition-all cursor-pointer shadow-sm active:scale-[0.99]"
                              >
                                <span className="flex items-center gap-2.5 truncate">
                                  {selectedVoiceChannel ? (
                                    <>
                                      <Volume2 className="size-4 text-[var(--t-accent)] shrink-0" />
                                      <span className="font-semibold text-white truncate">
                                        {guildBotStatus.channels?.find(
                                          (c) => c.id === selectedVoiceChannel,
                                        )?.name || selectedVoiceChannel}
                                      </span>
                                    </>
                                  ) : (
                                    <span className="text-neutral-400">
                                      — escolhe um canal de voz —
                                    </span>
                                  )}
                                </span>
                                <ChevronDown
                                  className={`size-4 text-neutral-400 transition-transform duration-200 ${isVoiceOpen ? "rotate-180 text-white" : ""}`}
                                />
                              </button>

                              {/* Custom Clean Glass Popover */}
                              <AnimatePresence>
                                {isVoiceOpen && (
                                  <motion.div
                                    initial={{ opacity: 0, y: -6, scale: 0.98 }}
                                    animate={{ opacity: 1, y: 0, scale: 1 }}
                                    exit={{ opacity: 0, y: -6, scale: 0.98 }}
                                    transition={{ duration: 0.15 }}
                                    className="absolute z-50 top-full mt-2 left-0 right-0 max-h-64 overflow-y-auto rounded-2xl bg-[var(--t-surface)]/95 backdrop-blur-2xl border border-white/15 shadow-2xl p-1.5 space-y-0.5"
                                  >
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setSelectedVoiceChannel("");
                                        setIsVoiceOpen(false);
                                      }}
                                      className={`w-full px-3.5 py-2.5 rounded-xl text-left text-xs font-semibold flex items-center justify-between transition-all cursor-pointer ${
                                        !selectedVoiceChannel
                                          ? "bg-white/10 text-white"
                                          : "text-neutral-400 hover:text-white hover:bg-white/5"
                                      }`}
                                    >
                                      <span>— Nenhum selecionado —</span>
                                      {!selectedVoiceChannel && (
                                        <Check className="size-3.5 text-white" />
                                      )}
                                    </button>

                                    {guildBotStatus.channels?.filter(
                                      (c) => c.isVoice,
                                    ).length ? (
                                      guildBotStatus.channels
                                        ?.filter((c) => c.isVoice)
                                        .map((c) => {
                                          const isSelected =
                                            selectedVoiceChannel === c.id;
                                          return (
                                            <button
                                              key={c.id}
                                              type="button"
                                              onClick={() => {
                                                setSelectedVoiceChannel(c.id);
                                                setIsVoiceOpen(false);
                                              }}
                                              className={`w-full px-3.5 py-2.5 rounded-xl text-left text-xs font-semibold flex items-center justify-between transition-all cursor-pointer ${
                                                isSelected
                                                  ? "bg-[var(--t-accent)]/20 text-white border border-[var(--t-accent)]/40"
                                                  : "text-neutral-300 hover:text-white hover:bg-white/10"
                                              }`}
                                            >
                                              <span className="flex items-center gap-2.5 truncate">
                                                <Volume2 className="size-3.5 text-neutral-400 shrink-0" />
                                                <span className="truncate">
                                                  {c.name}
                                                </span>
                                              </span>
                                              {isSelected && (
                                                <Check className="size-3.5 text-[var(--t-accent)]" />
                                              )}
                                            </button>
                                          );
                                        })
                                    ) : (
                                      <div className="p-3 text-center text-xs text-neutral-500">
                                        Nenhum canal de voz disponível
                                      </div>
                                    )}
                                  </motion.div>
                                )}
                              </AnimatePresence>
                            </div>
                          </div>

                          {/* CANAL DE CARTAZ / ANÚNCIO (OPCIONAL) */}
                          <div className="space-y-2 relative">
                            <label className="text-[10px] font-mono font-bold tracking-widest text-neutral-400 uppercase block">
                              CANAL DE CARTAZ / ANÚNCIO (OPCIONAL)
                            </label>
                            <div className="relative">
                              <button
                                type="button"
                                onClick={() => {
                                  setIsAnnouncementOpen(!isAnnouncementOpen);
                                  setIsVoiceOpen(false);
                                }}
                                className="w-full h-12 rounded-xl bg-neutral-900/90 hover:bg-neutral-800/90 border border-white/10 hover:border-white/20 px-4 text-sm text-white flex items-center justify-between transition-all cursor-pointer shadow-sm active:scale-[0.99]"
                              >
                                <span className="flex items-center gap-2.5 truncate">
                                  {selectedAnnouncementChannel ? (
                                    <>
                                      <Hash className="size-4 text-[var(--t-accent)] shrink-0" />
                                      <span className="font-semibold text-white truncate">
                                        {guildBotStatus.channels?.find(
                                          (c) =>
                                            c.id ===
                                            selectedAnnouncementChannel,
                                        )?.name || selectedAnnouncementChannel}
                                      </span>
                                    </>
                                  ) : (
                                    <span className="text-neutral-400">
                                      Sem anúncio (OFF)
                                    </span>
                                  )}
                                </span>
                                <div className="flex items-center gap-2">
                                  {!selectedAnnouncementChannel && (
                                    <span className="px-2 py-0.5 rounded-full bg-white/5 border border-white/10 text-[9px] font-extrabold uppercase tracking-wider text-neutral-500">
                                      OFF
                                    </span>
                                  )}
                                  <ChevronDown
                                    className={`size-4 text-neutral-400 transition-transform duration-200 ${isAnnouncementOpen ? "rotate-180 text-white" : ""}`}
                                  />
                                </div>
                              </button>

                              {/* Custom Clean Glass Popover */}
                              <AnimatePresence>
                                {isAnnouncementOpen && (
                                  <motion.div
                                    initial={{ opacity: 0, y: -6, scale: 0.98 }}
                                    animate={{ opacity: 1, y: 0, scale: 1 }}
                                    exit={{ opacity: 0, y: -6, scale: 0.98 }}
                                    transition={{ duration: 0.15 }}
                                    className="absolute z-50 top-full mt-2 left-0 right-0 max-h-64 overflow-y-auto rounded-2xl bg-[var(--t-surface)]/95 backdrop-blur-2xl border border-white/15 shadow-2xl p-1.5 space-y-0.5"
                                  >
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setSelectedAnnouncementChannel("");
                                        setIsAnnouncementOpen(false);
                                      }}
                                      className={`w-full px-3.5 py-2.5 rounded-xl text-left text-xs font-semibold flex items-center justify-between transition-all cursor-pointer ${
                                        !selectedAnnouncementChannel
                                          ? "bg-white/10 text-white"
                                          : "text-neutral-400 hover:text-white hover:bg-white/5"
                                      }`}
                                    >
                                      <span className="flex items-center gap-2">
                                        <span>Sem anúncio</span>
                                        <span className="px-1.5 py-0.5 rounded-full bg-white/5 text-[9px] font-mono text-neutral-400">
                                          OFF
                                        </span>
                                      </span>
                                      {!selectedAnnouncementChannel && (
                                        <Check className="size-3.5 text-white" />
                                      )}
                                    </button>

                                    {guildBotStatus.channels?.filter(
                                      (c) => c.isText,
                                    ).length ? (
                                      guildBotStatus.channels
                                        ?.filter((c) => c.isText)
                                        .map((c) => {
                                          const isSelected =
                                            selectedAnnouncementChannel ===
                                            c.id;
                                          return (
                                            <button
                                              key={c.id}
                                              type="button"
                                              onClick={() => {
                                                setSelectedAnnouncementChannel(
                                                  c.id,
                                                );
                                                setIsAnnouncementOpen(false);
                                              }}
                                              className={`w-full px-3.5 py-2.5 rounded-xl text-left text-xs font-semibold flex items-center justify-between transition-all cursor-pointer ${
                                                isSelected
                                                  ? "bg-[var(--t-accent)]/20 text-white border border-[var(--t-accent)]/40"
                                                  : "text-neutral-300 hover:text-white hover:bg-white/10"
                                              }`}
                                            >
                                              <span className="flex items-center gap-2.5 truncate">
                                                <Hash className="size-3.5 text-neutral-400 shrink-0" />
                                                <span className="truncate">
                                                  {c.name}
                                                </span>
                                              </span>
                                              {isSelected && (
                                                <Check className="size-3.5 text-[var(--t-accent)]" />
                                              )}
                                            </button>
                                          );
                                        })
                                    ) : (
                                      <div className="p-3 text-center text-xs text-neutral-500">
                                        Nenhum canal de texto disponível
                                      </div>
                                    )}
                                  </motion.div>
                                )}
                              </AnimatePresence>
                            </div>
                            <p className="text-xs text-neutral-500">
                              Bot manda 'Transmitindo X' nesse canal antes de
                              começar a transmissão.
                            </p>
                          </div>

                          {/* Save Button */}
                          <div className="flex items-center gap-3 pt-2">
                            <button
                              onClick={() => handleSaveGuildConfig()}
                              disabled={
                                !selectedVoiceChannel || savingGuildConfig
                              }
                              className="h-10 px-6 rounded-full bg-[var(--t-accent)] hover:bg-[var(--t-accent)] text-white font-bold text-xs uppercase tracking-wider transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed shadow-md flex items-center gap-2"
                            >
                              {savingGuildConfig ? (
                                <Loader2 className="size-4 animate-spin text-white" />
                              ) : null}
                              <span>Salvar canais</span>
                            </button>
                            {!selectedVoiceChannel && (
                              <span className="text-xs text-neutral-500">
                                Escolhe um canal de voz pra habilitar
                              </span>
                            )}
                          </div>
                        </div>
                      )}

                      {guildSubTab === "cargos" && (
                        <div className="bg-neutral-950/70 border border-white/10 rounded-2xl p-6 sm:p-7 space-y-7 shadow-xl">
                          <div className="flex items-start justify-between gap-4">
                            <p className="text-xs sm:text-sm text-neutral-300 leading-relaxed max-w-2xl">
                              Quais cargos serão{" "}
                              <strong className="text-white font-bold">
                                mencionados
                              </strong>{" "}
                              (pingados) quando rolar uma sessão de votação ou
                              começar uma transmissão. Útil pra avisar a galera
                              sem ter que abrir o Discord.
                            </p>
                            <button
                              onClick={() => handleSelectGuild(selectedGuild)}
                              title="Atualizar cargos"
                              className="p-2 rounded-lg bg-white/5 hover:bg-white/10 text-neutral-400 hover:text-white transition-all cursor-pointer shrink-0"
                            >
                              <RefreshCw className="size-4" />
                            </button>
                          </div>

                          {/* AO INICIAR SESSÃO DE VOTAÇÃO */}
                          <div className="space-y-2.5">
                            <label className="text-[10px] font-mono font-bold tracking-widest text-neutral-400 uppercase block">
                              AO INICIAR SESSÃO DE VOTAÇÃO
                            </label>
                            <p className="text-xs text-neutral-500">
                              Pingados na hora que a sessão é postada no canal
                              de cartaz.
                            </p>
                            <div className="flex flex-wrap gap-2 pt-1">
                              {guildBotStatus.roles &&
                              guildBotStatus.roles.length > 0 ? (
                                guildBotStatus.roles.map((role) => {
                                  const isSelected = selectedVoteRoles.includes(
                                    role.id,
                                  );
                                  return (
                                    <button
                                      key={role.id}
                                      type="button"
                                      onClick={() => {
                                        setSelectedVoteRoles((prev) =>
                                          prev.includes(role.id)
                                            ? prev.filter(
                                                (id) => id !== role.id,
                                              )
                                            : [...prev, role.id],
                                        );
                                      }}
                                      className={`px-3 py-1.5 rounded-full text-xs font-semibold flex items-center gap-2 border transition-all cursor-pointer ${
                                        isSelected
                                          ? "bg-[var(--t-accent)]/25 border-[var(--t-accent)] text-white shadow-[0_0_12px_color-mix(in_srgb,_var(--t-accent)_35%,_transparent)]"
                                          : "bg-neutral-900/80 hover:bg-neutral-800 border-white/10 text-neutral-300"
                                      }`}
                                    >
                                      <span
                                        className="size-2 rounded-full shrink-0"
                                        style={{
                                          backgroundColor:
                                            role.color || "#6b7280",
                                        }}
                                      />
                                      <span>{role.name}</span>
                                    </button>
                                  );
                                })
                              ) : (
                                <p className="text-xs text-neutral-500">
                                  Nenhum cargo encontrado.
                                </p>
                              )}
                            </div>
                          </div>

                          {/* AO INICIAR TRANSMISSÃO */}
                          <div className="space-y-2.5">
                            <label className="text-[10px] font-mono font-bold tracking-widest text-neutral-400 uppercase block">
                              AO INICIAR TRANSMISSÃO
                            </label>
                            <p className="text-xs text-neutral-500">
                              Pingados quando a self-bot entra na call e começa
                              o filme/episódio.
                            </p>
                            <div className="flex flex-wrap gap-2 pt-1">
                              {guildBotStatus.roles &&
                              guildBotStatus.roles.length > 0 ? (
                                guildBotStatus.roles.map((role) => {
                                  const isSelected =
                                    selectedStreamRoles.includes(role.id);
                                  return (
                                    <button
                                      key={role.id}
                                      type="button"
                                      onClick={() => {
                                        setSelectedStreamRoles((prev) =>
                                          prev.includes(role.id)
                                            ? prev.filter(
                                                (id) => id !== role.id,
                                              )
                                            : [...prev, role.id],
                                        );
                                      }}
                                      className={`px-3 py-1.5 rounded-full text-xs font-semibold flex items-center gap-2 border transition-all cursor-pointer ${
                                        isSelected
                                          ? "bg-[var(--t-accent)]/25 border-[var(--t-accent)] text-white shadow-[0_0_12px_color-mix(in_srgb,_var(--t-accent)_35%,_transparent)]"
                                          : "bg-neutral-900/80 hover:bg-neutral-800 border-white/10 text-neutral-300"
                                      }`}
                                    >
                                      <span
                                        className="size-2 rounded-full shrink-0"
                                        style={{
                                          backgroundColor:
                                            role.color || "#6b7280",
                                        }}
                                      />
                                      <span>{role.name}</span>
                                    </button>
                                  );
                                })
                              ) : (
                                <p className="text-xs text-neutral-500">
                                  Nenhum cargo encontrado.
                                </p>
                              )}
                            </div>
                          </div>

                          {/* Save Button */}
                          <div className="pt-2">
                            <button
                              onClick={() => handleSaveGuildConfig()}
                              disabled={savingGuildConfig}
                              className="h-10 px-6 rounded-full bg-[var(--t-accent)] hover:bg-[var(--t-accent)] text-white font-bold text-xs uppercase tracking-wider transition-all cursor-pointer shadow-md flex items-center gap-2"
                            >
                              {savingGuildConfig ? (
                                <Loader2 className="size-4 animate-spin text-white" />
                              ) : null}
                              <span>Salvar cargos</span>
                            </button>
                          </div>
                        </div>
                      )}

                      {guildSubTab === "permissoes" && (
                        <div className="bg-neutral-950/70 border border-white/10 rounded-2xl p-6 sm:p-7 space-y-6 shadow-xl">
                          <div className="flex items-start justify-between gap-4">
                            <p className="text-xs sm:text-sm text-neutral-300 leading-relaxed max-w-2xl">
                              Owner e admin do server{" "}
                              <strong className="text-white font-bold">
                                SEMPRE
                              </strong>{" "}
                              podem operar o painel (pause/resume/skip/stop).
                              Marca aqui cargos extras (mod, etc) que também
                              podem.
                            </p>
                            <button
                              onClick={() => handleSelectGuild(selectedGuild)}
                              title="Atualizar cargos"
                              className="p-2 rounded-lg bg-white/5 hover:bg-white/10 text-neutral-400 hover:text-white transition-all cursor-pointer shrink-0"
                            >
                              <RefreshCw className="size-4" />
                            </button>
                          </div>

                          <div className="flex flex-wrap gap-2 pt-1">
                            {guildBotStatus.roles &&
                            guildBotStatus.roles.length > 0 ? (
                              guildBotStatus.roles.map((role) => {
                                const isSelected =
                                  selectedManagerRoles.includes(role.id);
                                return (
                                  <button
                                    key={role.id}
                                    type="button"
                                    onClick={() => {
                                      setSelectedManagerRoles((prev) =>
                                        prev.includes(role.id)
                                          ? prev.filter((id) => id !== role.id)
                                          : [...prev, role.id],
                                      );
                                    }}
                                    className={`px-3 py-1.5 rounded-full text-xs font-semibold flex items-center gap-2 border transition-all cursor-pointer ${
                                      isSelected
                                        ? "bg-[var(--t-accent)]/25 border-[var(--t-accent)] text-white shadow-[0_0_12px_color-mix(in_srgb,_var(--t-accent)_35%,_transparent)]"
                                        : "bg-neutral-900/80 hover:bg-neutral-800 border-white/10 text-neutral-300"
                                    }`}
                                  >
                                    <span
                                      className="size-2 rounded-full shrink-0"
                                      style={{
                                        backgroundColor:
                                          role.color || "#6b7280",
                                      }}
                                    />
                                    <span>{role.name}</span>
                                  </button>
                                );
                              })
                            ) : (
                              <p className="text-xs text-neutral-500">
                                Nenhum cargo encontrado.
                              </p>
                            )}
                          </div>

                          {/* Save Button */}
                          <div className="pt-2">
                            <button
                              onClick={() => handleSaveGuildConfig()}
                              disabled={savingGuildConfig}
                              className="h-10 px-6 rounded-full bg-[var(--t-accent)] hover:bg-[var(--t-accent)] text-white font-bold text-xs uppercase tracking-wider transition-all cursor-pointer shadow-md flex items-center gap-2"
                            >
                              {savingGuildConfig ? (
                                <Loader2 className="size-4 animate-spin text-white" />
                              ) : null}
                              <span>Salvar cargos</span>
                            </button>
                          </div>
                        </div>
                      )}

                      {guildSubTab === "sessao" && (
                        <div className="space-y-4">
                          {!selectedAnnouncementChannel ? (
                            <div className="border border-amber-500/25 bg-[var(--t-surface)]/80 backdrop-blur-xl rounded-2xl p-6 sm:p-7 shadow-xl space-y-2">
                              <h3 className="text-base font-bold text-amber-200 tracking-tight">
                                Canal de cartaz não configurado.
                              </h3>
                              <p className="text-xs sm:text-sm text-neutral-300/90 leading-relaxed">
                                A sessão de votação é postada no canal de cartaz
                                / anúncio da aba{" "}
                                <strong className="text-white">Canais</strong>.
                                Configure ele antes (e salve) — depois volte
                                aqui pra criar a sessão.
                              </p>
                            </div>
                          ) : (
                            <div className="bg-neutral-950/70 border border-white/10 rounded-2xl p-6 sm:p-7 space-y-4 shadow-xl">
                              <h3 className="text-base font-bold text-white tracking-tight">
                                Criar Sessão de Votação
                              </h3>
                              <p className="text-xs text-neutral-400 leading-relaxed">
                                Posta uma votação interativa no canal #
                                {guildBotStatus.channels?.find(
                                  (c) => c.id === selectedAnnouncementChannel,
                                )?.name || "anúncio"}{" "}
                                com opções de filmes e séries para a comunidade
                                votar antes de transmitir.
                              </p>
                              <button
                                onClick={() =>
                                  toast.info(
                                    "Criador de sessão de votação interativa iniciado!",
                                  )
                                }
                                className="h-10 px-6 rounded-full bg-[var(--t-accent)] hover:bg-[var(--t-accent)] text-white font-bold text-xs uppercase tracking-wider transition-all shadow-md cursor-pointer"
                              >
                                Criar nova sessão
                              </button>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              ) : (activeProfile?.discord || user?.discord || justConnected) ? (
                /* ═════════ MAIN DISCORD OVERVIEW (PROFILE & SERVERS GRID) ═════════ */
                <div className="space-y-6">
                  {/* Top Header */}
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-1">
                    <div>
                      <div className="flex items-center gap-2 text-[10px] font-extrabold uppercase tracking-[0.25em] text-neutral-500 mb-1">
                        <span>CONTA</span>
                        <span>·</span>
                        <span className="text-[var(--t-accent)]">DISCORD</span>
                      </div>
                      <div className="flex items-center gap-3">
                        <h1 className="text-xl sm:text-2xl font-semibold text-white tracking-tight">
                          Integração Discord
                        </h1>
                        <span className="px-2.5 py-0.5 rounded-full bg-white/5 border border-white/10 text-[10px] font-extrabold uppercase tracking-widest text-neutral-400">
                          {activeProfile?.name
                            ? `PERFIL ${activeProfile.name}`
                            : "CONTA"}
                        </span>
                      </div>
                      <p className="text-xs sm:text-sm text-neutral-400 mt-1 max-w-2xl leading-relaxed">
                        Sua conta Discord está vinculada e pronta para o bot e Rich Presence.
                      </p>
                    </div>
                  </div>

                  {/* Top Success Banner */}
                  <div className="border border-emerald-500/30 bg-emerald-950/20 text-emerald-400 text-xs sm:text-sm font-medium px-4 py-3 rounded-xl flex items-center justify-between shadow-sm">
                    <span>
                      Conta Discord conectada com sucesso ({activeProfile?.name ? `perfil ${activeProfile.name}` : "sua conta"}).
                    </span>
                  </div>

                  {/* Connected Profile Card */}
                  <div className="bg-neutral-950/70 backdrop-blur-xl border border-white/10 rounded-2xl p-6 sm:p-7 relative flex flex-col sm:flex-row sm:items-center justify-between gap-6 shadow-xl">
                    <div className="flex items-start gap-5">
                      <img
                        src={
                          (activeProfile?.discord || user?.discord)?.avatar ||
                          "https://cdn.discordapp.com/embed/avatars/0.png"
                        }
                        alt={(activeProfile?.discord || user?.discord)?.username || "Discord User"}
                        className="size-16 sm:size-18 rounded-full border-2 border-white/10 object-cover shrink-0 shadow-lg"
                      />
                      <div className="space-y-1">
                        <span className="text-[10px] font-extrabold uppercase tracking-widest text-emerald-400 block">
                          CONECTADO
                        </span>
                        <h2 className="text-2xl font-black text-white tracking-tight">
                          {(activeProfile?.discord || user?.discord)?.globalName ||
                            (activeProfile?.discord || user?.discord)?.username ||
                            user?.name ||
                            "Discord User"}
                        </h2>
                        <p className="text-xs text-neutral-400 font-medium">
                          @{(activeProfile?.discord || user?.discord)?.username || "discord"} ·{" "}
                          {(activeProfile?.discord || user?.discord)?.email ||
                            user?.email ||
                            "E-mail vinculado"}
                        </p>

                        {/* Scope Pills Row */}
                        <div className="flex flex-wrap items-center gap-1.5 pt-2">
                          {["GUILDS", "IDENTIFY", "EMAIL", "ACTIVITIES.WRITE", "RPC"].map(
                            (scope) => (
                              <span
                                key={scope}
                                className="px-2.5 py-0.5 rounded-full bg-white/5 border border-white/10 text-[9.5px] font-extrabold uppercase tracking-wider text-neutral-400"
                              >
                                {scope}
                              </span>
                            ),
                          )}
                        </div>

                        {/* Monospace Discord ID */}
                        {((activeProfile?.discord || user?.discord)?.id) && (
                          <p className="text-[11px] text-neutral-500 font-mono pt-1.5">
                            Discord ID: {(activeProfile?.discord || user?.discord)?.id}
                          </p>
                        )}
                      </div>
                    </div>

                    {/* Disconnect Button */}
                    <button
                      onClick={async () => {
                        try {
                          await fetch("/api/auth/discord/disconnect", {
                            method: "POST",
                          });
                          if (fetchUser) await fetchUser(false);
                          setJustConnected(false);
                          toast.success(
                            "Conta Discord desconectada com sucesso!",
                          );
                        } catch {
                          toast.error("Erro ao desconectar Discord.");
                        }
                      }}
                      className="self-start sm:self-center px-4 py-1.5 rounded-full border border-white/15 bg-white/5 hover:bg-white/10 text-xs font-semibold text-white/80 hover:text-white transition-all cursor-pointer shadow-sm"
                    >
                      Desconectar
                    </button>
                  </div>


                  <div className="bg-neutral-950/70 backdrop-blur-xl border border-white/10 rounded-2xl p-6 sm:p-7 shadow-xl space-y-5">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div>
                        <div className="flex items-center gap-2.5">
                          <div className="size-8 rounded-xl bg-[var(--t-accent)]/10 border border-[var(--t-accent)]/20 flex items-center justify-center text-[var(--t-accent)]">
                            <Activity className="size-4" />
                          </div>
                          <div>
                            <h3 className="text-base sm:text-lg font-black text-white tracking-tight flex items-center gap-2">
                              Discord Rich Presence (Status no Perfil)
                            </h3>
                            <span className="text-[10px] font-extrabold uppercase tracking-widest text-[var(--t-accent)]">
                              RPC NATIVO
                            </span>
                          </div>
                        </div>
                        <p className="text-xs text-neutral-400 mt-1 max-w-xl leading-relaxed">
                          Mostra automaticamente o filme ou série que você está
                          assistindo no seu perfil do Discord, com capa em alta
                          resolução, tempo decorrido e status.
                        </p>
                      </div>

                      {/* Connection status badge */}
                      <div className="flex items-center gap-2 shrink-0">
                        <div
                          className={cn(
                            "px-3 py-1.5 rounded-full border text-xs font-semibold flex items-center gap-2 transition-all shadow-sm",
                            Boolean((activeProfile?.discord || user?.discord)?.id) || rpcStatus.connected
                              ? "bg-emerald-950/30 border-emerald-500/30 text-emerald-400"
                              : isDesktopApp
                                ? "bg-amber-950/30 border-amber-500/30 text-amber-300"
                                : "bg-white/5 border-white/10 text-neutral-400",
                          )}
                        >
                          <span
                            className={cn(
                              "size-2 rounded-full",
                              Boolean((activeProfile?.discord || user?.discord)?.id) || rpcStatus.connected
                                ? "bg-emerald-400 animate-pulse"
                                : isDesktopApp
                                  ? "bg-amber-400"
                                  : "bg-neutral-500",
                            )}
                          />
                          <span>
                            {Boolean((activeProfile?.discord || user?.discord)?.id) || rpcStatus.connected
                              ? `Discord Conectado (@${(activeProfile?.discord || user?.discord)?.username || rpcStatus.user?.username || "Discord"})`
                              : isDesktopApp
                                ? "Aguardando Discord Desktop..."
                                : "Disponível no App Desktop WyzFlix"}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 pt-1">
                      {/* Left Column: Explanatory & Setup Cards */}
                      <div className="lg:col-span-7 space-y-3.5">
                        {/* Native App Desktop Card (Recommended) */}
                        <div className="p-5 rounded-2xl bg-white/[0.02] border border-white/10 flex items-start gap-4 shadow-sm hover:border-white/15 transition-all">
                          <div className="size-10 rounded-2xl bg-gradient-to-br from-[var(--t-accent)] to-[var(--t-accent)] flex items-center justify-center text-white shrink-0 shadow-lg shadow-[var(--t-accent)]/20 border border-white/10">
                            <Monitor className="size-5" />
                          </div>
                          <div className="space-y-1 flex-1 min-w-0">
                            <div className="flex items-center gap-2">
                              <span className="text-sm font-bold text-white">
                                App Desktop WyzFlix
                              </span>
                              <span className="px-2 py-0.5 rounded-full bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 text-[9px] font-extrabold uppercase tracking-wider">
                                100% AUTOMÁTICO
                              </span>
                            </div>
                            <p className="text-xs text-neutral-400 leading-relaxed">
                              Ao assistir pelo aplicativo oficial para Windows, o Rich Presence se conecta diretamente ao Discord sozinho, sem necessidade de extensão nem configurações extras.
                            </p>
                          </div>
                        </div>

                        {/* Browser Extension Card */}
                        <div className="p-5 rounded-2xl bg-gradient-to-r from-[var(--t-accent)]/15 via-neutral-900/80 to-black/60 border border-[var(--t-accent)]/25 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-xl">
                          <div className="space-y-1 min-w-0">
                            <div className="flex items-center gap-2">
                              <span className="px-2 py-0.5 rounded-full bg-[var(--t-accent)]/20 border border-[var(--t-accent)]/30 text-[9px] font-extrabold uppercase tracking-wider text-[var(--t-accent)]">
                                EXTENSÃO DE NAVEGADOR
                              </span>
                              <span className="text-[10px] text-neutral-400 font-semibold">
                                Chrome, Edge, Brave, Opera
                              </span>
                            </div>
                            <h4 className="text-sm font-bold text-white tracking-tight">
                              Assiste pelo Navegador Web?
                            </h4>
                            <p className="text-xs text-neutral-400 leading-relaxed max-w-sm">
                              Instale a extensão oficial do WyzFlix para sincronizar seu status em tempo real enquanto assiste pelo site.
                            </p>
                          </div>

                          <div className="flex items-center gap-2 shrink-0">
                            <button
                              type="button"
                              onClick={() => setExtensionModalOpen(true)}
                              className="px-4 py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-bold text-white transition-all flex items-center gap-2 cursor-pointer active:scale-95"
                            >
                              <Puzzle className="size-3.5 text-[var(--t-accent)]" />
                              <span>Como Instalar</span>
                            </button>
                            <a
                              href="/api/download/extension"
                              download="wyzflix-discord-rpc.zip"
                              className="px-4 py-2 rounded-xl bg-gradient-to-r from-[var(--t-accent)] to-[var(--t-accent)] hover:from-[var(--t-accent)] hover:to-[var(--t-accent)] text-xs font-bold text-white transition-all flex items-center gap-2 shadow-lg shadow-[var(--t-accent)]/25 cursor-pointer active:scale-95"
                            >
                              <Download className="size-3.5" />
                              <span>Baixar (.zip)</span>
                            </a>
                          </div>
                        </div>

                        {/* Discord Activity Status Controls (Toggles) */}
                        <div className="p-5 rounded-2xl bg-white/[0.02] border border-white/10 space-y-4 shadow-sm">
                          <div className="flex items-center justify-between gap-4">
                            <div className="space-y-0.5">
                              <h4 className="text-sm font-bold text-white">
                                Exibir status de atividade no Discord
                              </h4>
                              <p className="text-xs text-neutral-400">
                                Mostra no seu perfil o que você está assistindo no WyzFlix.
                              </p>
                            </div>
                            <Switch
                              checked={rpcPrefs.enabled}
                              onCheckedChange={handleToggleRpcEnabled}
                              aria-label="Ativar status de atividade no Discord"
                            />
                          </div>

                          {rpcPrefs.enabled && (
                            <div className="pt-3 border-t border-white/5 space-y-3">
                              <div className="flex items-center justify-between gap-4">
                                <div className="space-y-0.5">
                                  <span className="text-xs font-semibold text-neutral-200">
                                    Tempo decorrido e duração
                                  </span>
                                  <p className="text-[11px] text-neutral-400">
                                    Exibe o tempo atual e a barra de progresso da reprodução.
                                  </p>
                                </div>
                                <Switch
                                  checked={rpcPrefs.showTime}
                                  onCheckedChange={handleToggleRpcShowTime}
                                  aria-label="Exibir tempo decorrido"
                                />
                              </div>

                              <div className="flex items-center justify-between gap-4">
                                <div className="space-y-0.5">
                                  <span className="text-xs font-semibold text-neutral-200">
                                    Botão de acesso rápido
                                  </span>
                                  <p className="text-[11px] text-neutral-400">
                                    Adiciona o botão para assistir diretamente no WyzFlix.
                                  </p>
                                </div>
                                <Switch
                                  checked={rpcPrefs.showButtons}
                                  onCheckedChange={handleToggleRpcShowButtons}
                                  aria-label="Exibir botão de acesso rápido"
                                />
                              </div>
                            </div>
                          )}
                        </div>
                      </div>


                      {/* Right Column: Live Discord Profile Preview Card */}
                      <div className="lg:col-span-5 flex flex-col justify-center">
                        <div className="rounded-2xl border border-white/10 bg-[var(--t-raised)] p-4 sm:p-5 shadow-2xl relative overflow-hidden space-y-3">
                          {/* Discord Header inside card */}
                          <div className="flex items-center justify-between pb-2.5 border-b border-white/5">
                            <span className="text-[10px] font-extrabold uppercase tracking-widest text-neutral-400 flex items-center gap-1.5">
                              <span className={cn("size-2 rounded-full", rpcPrefs.enabled ? "bg-emerald-500" : "bg-neutral-500")} />
                              Prévia no seu Perfil Discord
                            </span>
                            <span className="text-[9px] font-bold text-neutral-500 uppercase tracking-wider">
                              DISCORD RPC
                            </span>
                          </div>

                          {/* User Mini Bar */}
                          <div className="flex items-center gap-3">
                            <div className="relative shrink-0">
                              <img
                                src={
                                  activeProfile?.discord?.avatar ||
                                  "https://cdn.discordapp.com/embed/avatars/0.png"
                                }
                                alt="User Avatar"
                                className="size-9 rounded-full object-cover border border-white/10"
                              />
                              <span className={cn("absolute bottom-0 right-0 size-2.5 rounded-full border-2 border-[var(--t-raised)]", rpcPrefs.enabled ? "bg-emerald-500" : "bg-neutral-500")} />
                            </div>
                            <div className="min-w-0">
                              <p className="text-xs font-bold text-white truncate">
                                {activeProfile?.discord?.globalName ||
                                  activeProfile?.discord?.username ||
                                  "guih"}
                              </p>
                              <p className="text-[10px] text-neutral-400 truncate">
                                @{activeProfile?.discord?.username || "guihzzy"}
                              </p>
                            </div>
                          </div>

                          {/* Rich Presence Activity Box */}
                          {!rpcPrefs.enabled ? (
                            <div className="rounded-xl bg-white/[0.02] p-6 border border-dashed border-white/10 text-center space-y-1.5">
                              <p className="text-xs font-semibold text-neutral-300">
                                Status de atividade desativado
                              </p>
                              <p className="text-[11px] text-neutral-500">
                                Ative a opção ao lado para exibir no seu perfil do Discord.
                              </p>
                            </div>
                          ) : (
                            <div className="rounded-xl bg-[var(--t-raised)] p-3.5 border border-white/5 space-y-2.5">
                              <div className="flex items-center justify-between">
                                <span className="text-[10px] font-black uppercase tracking-wider text-neutral-300 flex items-center gap-1.5">
                                  <span className="inline-flex items-center gap-0.5 text-[var(--t-accent)]">
                                    <span className="size-1 rounded-full bg-[var(--t-accent)] animate-bounce" />
                                    <span className="size-1 rounded-full bg-[var(--t-accent)] animate-bounce [animation-delay:0.15s]" />
                                    <span className="size-1 rounded-full bg-[var(--t-accent)] animate-bounce [animation-delay:0.3s]" />
                                  </span>
                                  ASSISTINDO WYZFLIX
                                </span>
                              </div>

                              <div className="flex items-start gap-3">
                                {/* Poster Thumbnail */}
                                <div className="relative size-14 rounded-lg overflow-hidden bg-neutral-900 shrink-0 border border-white/10 shadow-md">
                                  <img
                                    src="https://image.tmdb.org/t/p/w500/gEU2QniE6E77NI6lCU6MxlNBvIx.jpg"
                                    alt="Interestelar"
                                    className="w-full h-full object-cover"
                                  />
                                  <div className="absolute bottom-0.5 right-0.5 size-4 rounded-full bg-black/90 border border-white/20 flex items-center justify-center">
                                    <Play className="size-2 text-white fill-white" />
                                  </div>
                                </div>

                                {/* Details & Live state */}
                                <div className="min-w-0 flex-1 space-y-0.5">
                                  <p className="text-xs font-bold text-white truncate">
                                    Interestelar (2014)
                                  </p>
                                  <p className="text-[11px] text-neutral-300 font-medium truncate">
                                    Assistindo Filme • Ficção Científica
                                  </p>
                                  {rpcPrefs.showTime && (
                                    <div className="space-y-1 pt-1">
                                      <div className="flex items-center justify-between text-[9.5px] text-neutral-400 font-mono">
                                        <span>01:02:00</span>
                                        <span>02:49:00</span>
                                      </div>
                                      <div className="h-1 w-full bg-white/10 rounded-full overflow-hidden">
                                        <div className="h-full bg-[var(--t-accent)] rounded-full w-[37%]" />
                                      </div>
                                    </div>
                                  )}
                                </div>
                              </div>

                              {/* Action button preview */}
                              {rpcPrefs.showButtons && (
                                <div className="pt-1">
                                  <div className="w-full py-1.5 px-3 rounded-lg bg-[var(--t-raised)] text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-default transition-colors">
                                    <span>Assistir no WyzFlix</span>
                                    <ExternalLink className="size-3 text-neutral-400" />
                                  </div>
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Servidores Grid List */}
                  <div className="space-y-3 pt-2">
                    <div>
                      <h3 className="text-lg font-black text-white tracking-tight">
                        Servidores (
                        {discordGuilds.length > 0 ? discordGuilds.length : 0})
                      </h3>
                      <p className="text-xs text-neutral-400 mt-0.5">
                        Clica num server pra abrir a tela de configuração (canal
                        de transmissão, anúncio, permissões e sessão).
                      </p>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 pt-1">
                      {discordGuilds.map((guild: any) => (
                        <div
                          key={guild.id}
                          onClick={() => handleSelectGuild(guild)}
                          className="p-3.5 rounded-2xl bg-neutral-950/60 hover:bg-neutral-900/80 border border-white/10 hover:border-white/20 transition-all flex items-center justify-between group cursor-pointer shadow-sm"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            {guild.icon ? (
                              <img
                                src={guild.icon}
                                alt={guild.name}
                                className="size-11 rounded-xl object-cover shrink-0 border border-white/10 shadow-sm"
                              />
                            ) : (
                              <div className="size-11 rounded-xl bg-gradient-to-br from-[var(--t-accent)] to-[var(--t-secondary)] border border-white/10 flex items-center justify-center text-white font-black text-base shrink-0 shadow-inner">
                                {guild.name.charAt(0).toUpperCase()}
                              </div>
                            )}
                            <div className="min-w-0">
                              <p className="text-sm font-bold text-white truncate group-hover:text-white transition-colors">
                                {guild.name}
                              </p>
                              <span className="text-[10px] font-extrabold uppercase tracking-wider text-neutral-500">
                                {guild.role ||
                                  (guild.owner ? "OWNER" : "ADMIN")}
                              </span>
                            </div>
                          </div>
                          <ChevronRight className="size-4 text-neutral-500 group-hover:text-white group-hover:translate-x-0.5 transition-all shrink-0 ml-2" />
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              ) : (
                /* ═════════ UNCONNECTED STATE (REFERENCE PRINT 2) ═════════ */
                <div className="space-y-6">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-1">
                    <div>
                      <div className="flex items-center gap-2 text-[10px] font-extrabold uppercase tracking-[0.25em] text-neutral-500 mb-1">
                        <span>CONTA</span>
                        <span>·</span>
                        <span className="text-[var(--t-accent)]">DISCORD</span>
                      </div>
                      <div className="flex items-center gap-3">
                        <h1 className="text-xl sm:text-2xl font-semibold text-white tracking-tight">
                          Integração Discord
                        </h1>
                        <span className="px-2.5 py-0.5 rounded-full bg-white/5 border border-white/10 text-[10px] font-extrabold uppercase tracking-widest text-neutral-400">
                          {activeProfile?.name
                            ? `PERFIL ${activeProfile.name}`
                            : "PERFIL 1"}
                        </span>
                      </div>
                      <p className="text-xs sm:text-sm text-neutral-400 mt-1 max-w-2xl leading-relaxed">
                        Conecte sua conta Discord pra usar o bot de transmissão
                        dentro da Wyz. Cada perfil tem a sua própria conta
                        vinculada.
                      </p>
                    </div>
                  </div>

                  <div className="settings-card border border-white/[0.08] rounded-2xl p-8 sm:p-14 shadow-xl flex flex-col items-center justify-center text-center">
                    {/* Official Discord Logo Squircle Box */}
                    <div className="size-20 rounded-[20px] bg-[var(--t-accent)] flex items-center justify-center text-white mb-5 shadow-[0_10px_35px_color-mix(in_srgb,_var(--t-accent)_45%,_transparent)]">
                      <svg className="size-10 fill-white" viewBox="0 0 24 24">
                        <path d="M20.317 4.37a19.791 19.791 0 0 0-4.885-1.515.074.074 0 0 0-.079.037c-.21.375-.444.864-.608 1.25a18.27 18.27 0 0 0-5.487 0 12.64 12.64 0 0 0-.617-1.25.077.077 0 0 0-.079-.037A19.736 19.736 0 0 0 3.677 4.37a.07.07 0 0 0-.032.027C.533 9.046-.32 13.58.099 18.057a.082.082 0 0 0 .031.057 19.9 19.9 0 0 0 5.993 3.03.078.078 0 0 0 .084-.028c.462-.63.874-1.295 1.226-1.994.021-.041.001-.09-.041-.106a13.107 13.107 0 0 1-1.872-.892.077.077 0 0 1-.008-.128 10.2 10.2 0 0 0 .372-.292.074.074 0 0 1 .077-.01c3.929 1.793 8.18 1.793 12.061 0a.074.074 0 0 1 .078.01c.12.098.246.198.373.292a.077.077 0 0 1-.006.127 12.299 12.299 0 0 1-1.873.893.077.077 0 0 0-.041.107c.36.698.772 1.362 1.225 1.993a.076.076 0 0 0 .084.028 19.839 19.839 0 0 0 6.002-3.03.077.077 0 0 0 .032-.054c.5-5.177-.838-9.674-3.549-13.66a.061.061 0 0 0-.031-.028zM8.02 15.33c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.956-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.956 2.418-2.157 2.418zm7.975 0c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.955-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.946 2.418-2.157 2.418z" />
                      </svg>
                    </div>
                    <h2 className="text-xl font-bold text-white mb-2 tracking-tight">
                      Conectar conta Discord
                    </h2>
                    <p className="text-xs sm:text-sm text-neutral-400 max-w-md mx-auto mb-6 leading-relaxed">
                      Você será redirecionado pro Discord pra autorizar o
                      WyzFlix a ler seu perfil, e-mail, lista de servidores e
                      adicionar você em servidores quando você pedir.
                    </p>
                    <button
                      onClick={() => {
                        window.location.href = "/api/auth/discord/login";
                      }}
                      className="h-11 px-7 rounded-full bg-[var(--t-accent)] hover:bg-[var(--t-accent)] text-white font-semibold text-sm transition-all flex items-center gap-2.5 shadow-lg shadow-[var(--t-accent)]/25 cursor-pointer hover:scale-[1.02] active:scale-[0.98]"
                    >
                      <svg className="size-4 fill-white" viewBox="0 0 24 24">
                        <path d="M20.317 4.37a19.791 19.791 0 0 0-4.885-1.515.074.074 0 0 0-.079.037c-.21.375-.444.864-.608 1.25a18.27 18.27 0 0 0-5.487 0 12.64 12.64 0 0 0-.617-1.25.077.077 0 0 0-.079-.037A19.736 19.736 0 0 0 3.677 4.37a.07.07 0 0 0-.032.027C.533 9.046-.32 13.58.099 18.057a.082.082 0 0 0 .031.057 19.9 19.9 0 0 0 5.993 3.03.078.078 0 0 0 .084-.028c.462-.63.874-1.295 1.226-1.994.021-.041.001-.09-.041-.106a13.107 13.107 0 0 1-1.872-.892.077.077 0 0 1-.008-.128 10.2 10.2 0 0 0 .372-.292.074.074 0 0 1 .077-.01c3.929 1.793 8.18 1.793 12.061 0a.074.074 0 0 1 .078.01c.12.098.246.198.373.292a.077.077 0 0 1-.006.127 12.299 12.299 0 0 1-1.873.893.077.077 0 0 0-.041.107c.36.698.772 1.362 1.225 1.993a.076.076 0 0 0 .084.028 19.839 19.839 0 0 0 6.002-3.03.077.077 0 0 0 .032-.054c.5-5.177-.838-9.674-3.549-13.66a.061.061 0 0 0-.031-.028zM8.02 15.33c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.956-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.956 2.418-2.157 2.418zm7.975 0c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.955-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.946 2.418-2.157 2.418z" />
                      </svg>
                      <span>Conectar com Discord</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
          </motion.div>
        </main>
      </div>
      </div>

      {/* Extension Installation Modal */}
      <ExtensionInstallModal
        open={extensionModalOpen}
        onOpenChange={setExtensionModalOpen}
      />
    </div>
  );
}
