"use client";

import { useState, useRef, useEffect } from "react";
import Link from "next/link";
import Image from "next/image";
import { usePathname, useRouter } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import { 
  Home, 
  Film, 
  Tv, 
  Sparkles, 
  Layers, 
  User, 
  ShieldCheck, 
  LogOut, 
  Settings,
  Heart,
  CreditCard,
  Sliders,
  Users,
  ArrowRight,
  ClipboardPaste
} from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { toast } from "sonner";
import logoWyzFlix from "@/assets/logowyzflixsemfundo.png";
import { useAuth } from "@/hooks/use-auth";
import { useDiscordActivity } from "@/contexts/discord-activity-context";
import { cn } from "@/lib/utils";

const BASE_NAV_ITEMS = [
  { label: "Início", href: "/", icon: Home },
  { label: "Filmes", href: "/filmes", icon: Film },
  { label: "Séries", href: "/series", icon: Tv },
  { label: "Animes", href: "/animes", icon: Sparkles },
  { label: "Gêneros", href: "/generos", icon: Layers },
  { label: "Minha Lista", href: "/minha-lista", icon: Heart },
  { label: "Watch Party", href: "/party", icon: Users, isWatchParty: true },
  { label: "Planos", href: "/planos", icon: CreditCard },
];

export function Sidebar() {
  const pathname = usePathname();
  const router = useRouter();
  const { user, logout, activeProfile } = useAuth();
  const { isDiscordActivity } = useDiscordActivity();
  
  const [isExpanded, setIsExpanded] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const [partyModalOpen, setPartyModalOpen] = useState(false);
  const [partyCodeInput, setPartyCodeInput] = useState("");
  
  const sidebarRef = useRef<HTMLElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  // Close sidebar and profile menu when clicking outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (sidebarRef.current && !sidebarRef.current.contains(event.target as Node)) {
        setIsExpanded(false);
        setProfileMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  if (isDiscordActivity || pathname === "/auth" || pathname?.startsWith("/auth/") || pathname === "/profiles" || pathname?.startsWith("/discord-activity")) {
    return null;
  }

  const handleLogout = async () => {
    if (logout) await logout();
  };

  const handleJoinParty = (e: React.FormEvent) => {
    e.preventDefault();
    const raw = partyCodeInput.trim();
    if (!raw) {
      toast.error("Por favor, digite o código ou o link da Watch Party.");
      return;
    }

    let partyId = raw;
    if (raw.includes("/party/")) {
      const parts = raw.split("/party/");
      const extracted = parts[1];
      if (extracted) {
        const withoutQuery = extracted.split("?")[0] || "";
        const withoutHash = withoutQuery.split("#")[0] || "";
        partyId = withoutHash.replace(/\/$/, "");
      }
    } else if (raw.startsWith("http://") || raw.startsWith("https://")) {
      try {
        const urlObj = new URL(raw);
        const segments = urlObj.pathname.split("/").filter(Boolean);
        partyId = segments[segments.length - 1] || raw;
      } catch (err) {
        partyId = raw;
      }
    }

    partyId = partyId.trim();

    if (!partyId) {
      toast.error("Código ou link inválido.");
      return;
    }

    setPartyModalOpen(false);
    setPartyCodeInput("");
    router.push(`/party/${partyId}`);
  };

  const handlePasteFromClipboard = async () => {
    try {
      if (typeof navigator !== "undefined" && navigator.clipboard) {
        const text = await navigator.clipboard.readText();
        if (text) {
          setPartyCodeInput(text.trim());
          toast.success("Link colado da área de transferência!");
        }
      }
    } catch (err) {
      toast.error("Não foi possível ler a área de transferência.");
    }
  };

  return (
    <>
      <aside 
        ref={sidebarRef}
        className="fixed left-0 top-0 bottom-0 h-screen z-40 hidden md:flex"
      >
        <motion.div
          animate={{ width: isExpanded ? 220 : 72 }}
          transition={{ type: "spring", stiffness: 350, damping: 32 }}
          className="wyz-navigation-rail backdrop-blur-3xl border-r border-white/[0.07] p-3 flex flex-col justify-between h-full relative overflow-visible select-none transition-colors"
        >
          {/* Top Logo - Click to Toggle Expansion */}
          <div className="flex items-center gap-3 px-2 py-4 border-b border-white/10 mb-3 overflow-hidden">
            <button 
              onClick={() => setIsExpanded((prev) => !prev)}
              className="flex items-center gap-2.5 group shrink-0 cursor-pointer text-left focus:outline-none"
            >
              <div className="w-9 h-9 rounded-xl flex items-center justify-center bg-transparent shrink-0">
                <Image
                  src={logoWyzFlix}
                  alt="WyzFlix Logo"
                  width={36}
                  height={36}
                  className="w-8 h-8 object-contain drop-shadow-[0_0_12px_color-mix(in_srgb,_var(--t-accent)_70%,_transparent)] group-hover:scale-110 transition-transform"
                />
              </div>
              <AnimatePresence>
                {isExpanded && (
                  <motion.div
                    initial={{ opacity: 0, x: -10 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: -10 }}
                    transition={{ duration: 0.2 }}
                    className="whitespace-nowrap"
                  >
                    <span className="text-sm font-black tracking-[0.18em] text-white">
                      WYZ<span className="text-[var(--t-accent)]">FLIX</span>
                    </span>
                  </motion.div>
                )}
              </AnimatePresence>
            </button>
          </div>

          {/* Center Navigation Icons */}
          <nav className="flex-1 flex flex-col gap-1.5 w-full overflow-y-visible py-2 scrollbar-none">
            {(() => {
              const navItems = [
                ...BASE_NAV_ITEMS,
                ...(user?.isDev || user?.role === "admin"
                  ? [{ label: "Painel Admin", href: "/admin", icon: Sliders, isDev: true }]
                  : []),
              ];

              return navItems.map((item: any) => {
                const Icon = item.icon;
                const isActive = item.isWatchParty
                  ? pathname.startsWith("/party")
                  : pathname === item.href || (item.href !== "/" && pathname.startsWith(item.href));
                const isDevItem = item.isDev;

                return (
                  <div key={item.label} className="relative group/navitem w-full">
                    {item.isWatchParty ? (
                      <button
                        type="button"
                        onClick={() => {
                          setIsExpanded(false);
                          setPartyModalOpen(true);
                        }}
                        className={cn(
                          "w-full flex items-center gap-3.5 px-3 py-3 rounded-2xl text-xs font-bold transition-all relative group cursor-pointer text-left",
                          isActive
                            ? "bg-gradient-to-r from-[var(--t-accent)] to-[var(--t-accent)] text-white font-extrabold shadow-lg shadow-[var(--t-accent)]/40"
                            : "text-white/60 hover:text-white hover:bg-white/10"
                        )}
                      >
                        <Icon className={cn("size-5 shrink-0 transition-transform group-hover:scale-110", isActive && "text-white")} />
                        
                        <AnimatePresence>
                          {isExpanded && (
                            <motion.span
                              initial={{ opacity: 0, x: -10 }}
                              animate={{ opacity: 1, x: 0 }}
                              exit={{ opacity: 0, x: -10 }}
                              transition={{ duration: 0.2 }}
                              className="whitespace-nowrap truncate tracking-wide text-sm flex items-center gap-1.5"
                            >
                              <span>{item.label}</span>
                            </motion.span>
                          )}
                        </AnimatePresence>

                        {isActive && !isExpanded && (
                          <span className="absolute right-2 w-1.5 h-1.5 rounded-full bg-[var(--t-accent)] shadow-[0_0_6px_var(--t-accent)]" />
                        )}
                      </button>
                    ) : (
                      <Link
                        href={item.href}
                        onClick={() => setIsExpanded(false)}
                        className={cn(
                          "flex items-center gap-3.5 px-3 py-3 rounded-2xl text-xs font-bold transition-all relative group",
                          isActive
                            ? isDevItem
                              ? "bg-gradient-to-r from-[var(--t-accent)] to-[var(--t-accent)] text-white font-extrabold shadow-lg shadow-[var(--t-accent)]/40"
                              : "bg-white text-black font-extrabold shadow-md shadow-white/10"
                            : isDevItem
                              ? "text-[var(--t-accent)] hover:text-white hover:bg-[var(--t-accent)]/20 border border-[var(--t-accent)]/30"
                              : "text-white/60 hover:text-white hover:bg-white/10"
                        )}
                      >
                        <Icon className={cn("size-5 shrink-0 transition-transform group-hover:scale-110", isActive && !isDevItem && "text-black")} />
                        
                        <AnimatePresence>
                          {isExpanded && (
                            <motion.span
                              initial={{ opacity: 0, x: -10 }}
                              animate={{ opacity: 1, x: 0 }}
                              exit={{ opacity: 0, x: -10 }}
                              transition={{ duration: 0.2 }}
                              className="whitespace-nowrap truncate tracking-wide text-sm flex items-center gap-1.5"
                            >
                              <span>{item.label}</span>
                              {isDevItem && (
                                <span className="text-[9px] px-1.5 py-0.5 rounded bg-white text-black font-black uppercase">
                                  DEV
                                </span>
                              )}
                            </motion.span>
                          )}
                        </AnimatePresence>

                        {/* Active indicator dot when collapsed */}
                        {isActive && !isExpanded && (
                          <span className="absolute right-2 w-1.5 h-1.5 rounded-full bg-[var(--t-accent)] shadow-[0_0_6px_var(--t-accent)]" />
                        )}
                      </Link>
                    )}

                    {/* Sleek Custom Floating Tooltip */}
                    {!isExpanded && (
                      <div className="absolute left-full top-1/2 -translate-y-1/2 ml-3 px-3 py-1.5 rounded-xl bg-neutral-950/95 backdrop-blur-xl border border-white/15 text-white text-xs font-bold tracking-wide shadow-[0_10px_25px_rgba(0,0,0,0.9)] opacity-0 pointer-events-none group-hover/navitem:opacity-100 -translate-x-1 group-hover/navitem:translate-x-0 transition-all duration-150 z-50 whitespace-nowrap hidden md:block">
                        {item.label} {isDevItem && "(DEV)"}
                      </div>
                    )}
                  </div>
                );
              });
            })()}
          </nav>

        {/* Bottom Profile Section (Requirement 14) */}
        <div ref={menuRef} className="relative w-full pt-3 border-t border-white/10 mt-auto">
          <button
            onClick={() => setProfileMenuOpen(!profileMenuOpen)}
            className={cn(
              "w-full flex items-center gap-3 p-2 rounded-2xl transition-all text-left cursor-pointer group hover:bg-white/10",
              profileMenuOpen && "bg-white/10"
            )}
          >
            {activeProfile?.avatarUrl ? (
              <img
                src={activeProfile.avatarUrl}
                alt={activeProfile.name}
                className="w-9 h-9 rounded-full object-cover border border-white/20 shrink-0 group-hover:border-white transition-colors shadow-md"
              />
            ) : (
              <div className="w-9 h-9 rounded-full bg-white/10 border border-white/15 flex items-center justify-center text-white shrink-0 group-hover:bg-white/20">
                <User size={16} />
              </div>
            )}

            <AnimatePresence>
              {isExpanded && (
                <motion.div
                  initial={{ opacity: 0, x: -10 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: -10 }}
                  transition={{ duration: 0.2 }}
                  className="flex-1 min-w-0"
                >
                  <p className="text-xs font-bold text-white truncate capitalize">
                    {activeProfile?.name || "Minha Conta"}
                  </p>
                  <p className="text-[9px] text-white/40 font-semibold tracking-wider uppercase">
                    Perfil
                  </p>
                </motion.div>
              )}
            </AnimatePresence>

            {/* Sleek Custom Floating Tooltip */}
            {!isExpanded && !profileMenuOpen && (
              <div className="absolute left-full top-1/2 -translate-y-1/2 ml-3 px-3 py-1.5 rounded-xl bg-neutral-950/95 backdrop-blur-xl border border-white/15 text-white text-xs font-bold tracking-wide shadow-[0_10px_25px_rgba(0,0,0,0.9)] opacity-0 pointer-events-none group-hover:opacity-100 -translate-x-1 group-hover:translate-x-0 transition-all duration-150 z-50 whitespace-nowrap hidden md:block">
                {activeProfile?.name || "Meu Perfil"}
              </div>
            )}
          </button>

          {/* Floating Profile Popover Menu (Requirement 14) */}
          <AnimatePresence>
            {profileMenuOpen && (
              <motion.div
                initial={{ opacity: 0, scale: 0.95, x: 10, y: -20 }}
                animate={{ opacity: 1, scale: 1, x: 0, y: -20 }}
                exit={{ opacity: 0, scale: 0.95, x: 10, y: -20 }}
                transition={{ duration: 0.15 }}
                className="absolute left-full bottom-2 ml-3 w-52 bg-neutral-950/95 backdrop-blur-2xl border border-white/15 rounded-2xl p-2 shadow-[0_20px_50px_rgba(0,0,0,0.95)] z-50 flex flex-col gap-0.5"
              >
                <div className="px-3 py-2.5 border-b border-white/10 mb-1">
                  <p className="text-xs font-black text-white truncate capitalize">
                    {activeProfile?.name || user?.name || "Usuário"}
                  </p>
                  <p className="text-[10px] text-white/40 truncate">
                    {user?.email || "WyzFlix Member"}
                  </p>
                </div>

                <button
                  onClick={() => {
                    setProfileMenuOpen(false);
                    router.push("/profiles");
                  }}
                  className="w-full text-left px-3 py-2 text-xs font-bold text-white/80 hover:text-white hover:bg-white/10 rounded-xl transition-colors flex items-center gap-2.5 cursor-pointer"
                >
                  <User size={14} className="text-white/60" />
                  Trocar de perfil
                </button>

                <button
                  onClick={() => {
                    setProfileMenuOpen(false);
                    router.push("/configuracoes?tab=conta");
                  }}
                  className="w-full text-left px-3 py-2 text-xs font-bold text-white/80 hover:text-white hover:bg-white/10 rounded-xl transition-colors flex items-center gap-2.5 cursor-pointer"
                >
                  <Settings size={14} className="text-white/60" />
                  Meu perfil
                </button>

                <button
                  onClick={() => {
                    setProfileMenuOpen(false);
                    router.push("/planos");
                  }}
                  className="w-full text-left px-3 py-2 text-xs font-bold text-white/80 hover:text-white hover:bg-white/10 rounded-xl transition-colors flex items-center gap-2.5 cursor-pointer"
                >
                  <CreditCard size={14} className="text-[var(--t-accent)]" />
                  <span>Planos & Assinatura</span>
                </button>

                {(user?.isDev || user?.role === "admin") && (
                  <button
                    onClick={() => {
                      setProfileMenuOpen(false);
                      router.push("/admin");
                    }}
                    className="w-full text-left px-3 py-2 text-xs font-bold text-[var(--t-accent)] hover:text-white hover:bg-[var(--t-accent)]/20 rounded-xl transition-colors flex items-center justify-between cursor-pointer border border-[var(--t-accent)]/30"
                  >
                    <div className="flex items-center gap-2.5">
                      <Sliders size={14} />
                      <span>Painel Admin</span>
                    </div>
                    <span className="text-[9px] font-black px-1.5 py-0.5 rounded bg-[var(--t-accent)] text-white">
                      DEV
                    </span>
                  </button>
                )}

                <button
                  onClick={() => {
                    setProfileMenuOpen(false);
                    router.push("/configuracoes");
                  }}
                  className="w-full text-left px-3 py-2 text-xs font-bold text-white/80 hover:text-white hover:bg-white/10 rounded-xl transition-colors flex items-center gap-2.5 cursor-pointer"
                >
                  <ShieldCheck size={14} className="text-white/60" />
                  Configurações
                </button>

                <div className="h-px bg-white/10 my-1" />

                <button
                  onClick={() => {
                    setProfileMenuOpen(false);
                    handleLogout();
                  }}
                  className="w-full text-left px-3 py-2 text-xs font-bold text-rose-400 hover:text-rose-300 hover:bg-rose-500/10 rounded-xl transition-colors flex items-center gap-2.5 cursor-pointer"
                >
                  <LogOut size={14} />
                  Sair da conta
                </button>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </motion.div>
    </aside>

    {/* Watch Party Join Modal */}
    <Dialog open={partyModalOpen} onOpenChange={setPartyModalOpen}>
      <DialogContent className="max-w-md bg-[var(--t-surface)]/95 border-white/10 backdrop-blur-2xl text-white p-6 rounded-3xl shadow-2xl overflow-hidden">
        <DialogHeader className="flex flex-col items-center text-center space-y-2">
          <div className="size-12 rounded-2xl bg-gradient-to-tr from-[var(--t-accent)] to-[var(--t-accent)] flex items-center justify-center shadow-lg shadow-[var(--t-accent)]/30">
            <Users className="size-6 text-white" />
          </div>
          <DialogTitle className="text-xl font-bold tracking-tight text-white flex items-center gap-2">
            Entrar em uma Watch Party
            <Sparkles size={16} className="text-[var(--t-accent)] animate-pulse" />
          </DialogTitle>
          <DialogDescription className="text-xs text-white/60 max-w-xs text-center">
            Insira o código da sala ou cole o link completo compartilhado com você para assistir sincronizado.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleJoinParty} className="mt-4 space-y-4">
          <div className="space-y-1.5">
            <label className="text-[11px] font-semibold text-white/70 flex items-center justify-between">
              <span>Código ou Link da Sala</span>
              {typeof navigator !== "undefined" && navigator.clipboard && (
                <button
                  type="button"
                  onClick={handlePasteFromClipboard}
                  className="text-[10px] text-[var(--t-accent)] hover:underline flex items-center gap-1 font-medium cursor-pointer"
                >
                  <ClipboardPaste size={11} />
                  Colar
                </button>
              )}
            </label>
            <div className="relative">
              <input
                type="text"
                value={partyCodeInput}
                onChange={(e) => setPartyCodeInput(e.target.value)}
                placeholder="Ex: wp_123456 ou https://wyzflix.lat/party/wp_123456"
                className="w-full h-11 px-3.5 pr-10 rounded-xl bg-black/60 border border-white/15 focus:border-[var(--t-accent)] focus:outline-none text-xs text-white placeholder:text-white/30 transition-all"
                autoFocus
              />
              {partyCodeInput && (
                <button
                  type="button"
                  onClick={() => setPartyCodeInput("")}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-white/40 hover:text-white text-xs cursor-pointer"
                >
                  ✕
                </button>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2 pt-2">
            <button
              type="button"
              onClick={() => setPartyModalOpen(false)}
              className="flex-1 h-10 rounded-xl bg-white/10 hover:bg-white/15 text-white text-xs font-semibold transition-all cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={!partyCodeInput.trim()}
              className="flex-1 h-10 rounded-xl bg-gradient-to-r from-[var(--t-accent)] to-[var(--t-accent)] hover:brightness-110 active:scale-98 text-white text-xs font-bold transition-all flex items-center justify-center gap-1.5 shadow-lg shadow-[var(--t-accent)]/25 cursor-pointer disabled:opacity-50"
            >
              <span>Entrar na Sala</span>
              <ArrowRight size={14} />
            </button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  </>
);
}

