"use client";

import Link from "next/link";
import Image from "next/image";
import { useRouter, usePathname } from "next/navigation";
import { useEffect, useState, useRef } from "react";
import { 
  Search, 
  User, 
  ShieldCheck, 
  Heart, 
  LogOut, 
  Download, 
  ChevronDown, 
  CreditCard, 
  Sliders,
  Home,
  Film,
  Tv,
  Sparkles,
  Layers,
  MoreHorizontal,
  X
} from "lucide-react";
import logoWyzFlix from "@/assets/logowyzflixsemfundo.png";
import { useAuth } from "@/hooks/use-auth";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { motion, AnimatePresence } from "framer-motion";

const baseNavLinks = [
  { label: "Início", href: "/" },
  { label: "Filmes", href: "/filmes" },
  { label: "Séries", href: "/series" },
  { label: "Animes", href: "/animes" },
  { label: "Gêneros", href: "/generos" },
  { label: "Minha Lista", href: "/minha-lista" },
  { label: "Planos", href: "/planos" },
];

const mobilePrimaryTabs = [
  { label: "Início", href: "/", icon: Home },
  { label: "Filmes", href: "/filmes", icon: Film },
  { label: "Séries", href: "/series", icon: Tv },
  { label: "Animes", href: "/animes", icon: Sparkles },
  { label: "Buscar", href: "/buscar", icon: Search },
];

export function SiteHeader() {
  const [scrolled, setScrolled] = useState(false);
  const [term, setTerm] = useState("");
  const [profileOpen, setProfileOpen] = useState(false);
  const [appMenuOpen, setAppMenuOpen] = useState(false);
  const [mobileMoreOpen, setMobileMoreOpen] = useState(false);
  const [hoveredNavHref, setHoveredNavHref] = useState<string | null>(null);
  const profileRef = useRef<HTMLDivElement>(null);
  const appRef = useRef<HTMLDivElement>(null);
  const mobileProfileRef = useRef<HTMLDivElement>(null);
  
  const router = useRouter();
  const pathname = usePathname();
  const { user, logout, activeProfile } = useAuth();

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 20);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  // Close dropdowns when clicking outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (profileRef.current && !profileRef.current.contains(event.target as Node)) {
        setProfileOpen(false);
      }
      if (mobileProfileRef.current && !mobileProfileRef.current.contains(event.target as Node)) {
        setProfileOpen(false);
      }
      if (appRef.current && !appRef.current.contains(event.target as Node)) {
        setAppMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  // Close mobile more drawer on route change
  useEffect(() => {
    setMobileMoreOpen(false);
    setProfileOpen(false);
  }, [pathname]);

  const submitSearch = (event: React.FormEvent) => {
    event.preventDefault();
    if (term.trim()) {
      router.push(`/buscar?q=${encodeURIComponent(term.trim())}&type=all`);
    } else {
      router.push("/buscar");
    }
  };

  const handleLogout = async () => {
    if (logout) await logout();
  };

  return (
    <>
      <header className="flex md:hidden fixed top-0 inset-x-0 h-14 bg-black/90 backdrop-blur-2xl border-b border-white/10 px-4 items-center justify-between z-40 select-none">
        <Link href="/" className="flex items-center gap-2">
          <Image
            src={logoWyzFlix}
            alt="WyzFlix Logo"
            width={28}
            height={28}
            className="w-7 h-7 object-contain drop-shadow-[0_0_10px_color-mix(in_srgb,_var(--t-accent)_70%,_transparent)]"
          />
          <span className="text-sm font-black tracking-[0.16em] text-white">
            WYZ<span className="text-[var(--t-accent)]">FLIX</span>
          </span>
        </Link>

        <div className="flex items-center gap-2">
          {/* Quick Search Button */}
          <Link
            href="/buscar"
            className="p-2 text-white/70 hover:text-white rounded-full hover:bg-white/10 transition-colors min-w-[40px] min-h-[40px] flex items-center justify-center"
            aria-label="Buscar"
          >
            <Search size={19} />
          </Link>

          {/* User Profile Button */}
          {user ? (
            <div ref={mobileProfileRef} className="relative">
              <button
                onClick={() => setProfileOpen((prev) => !prev)}
                className="flex items-center rounded-full p-0.5 border border-white/20 hover:border-white/50 transition-all cursor-pointer min-w-[36px] min-h-[36px] justify-center"
                aria-label="Menu de perfil"
              >
                {activeProfile?.avatarUrl ? (
                  <img 
                    src={activeProfile.avatarUrl} 
                    alt={activeProfile.name}
                    className="w-7 h-7 rounded-full object-cover shadow-sm"
                  />
                ) : (
                  <div className="w-7 h-7 flex items-center justify-center rounded-full bg-white/10 text-white">
                    <User size={14} />
                  </div>
                )}
              </button>

              {/* Mobile Profile Dropdown */}
              <AnimatePresence>
                {profileOpen && (
                  <motion.div 
                    initial={{ opacity: 0, scale: 0.95, y: 8 }}
                    animate={{ opacity: 1, scale: 1, y: 8 }}
                    exit={{ opacity: 0, scale: 0.95, y: 8 }}
                    transition={{ duration: 0.15 }}
                    className="absolute top-full right-0 mt-2 w-56 bg-neutral-950/98 backdrop-blur-2xl border border-white/15 rounded-2xl shadow-[0_20px_50px_rgba(0,0,0,0.95)] overflow-hidden p-2 flex flex-col gap-1 z-50 select-none text-white"
                  >
                    <div className="px-3 py-2 border-b border-white/10 mb-1">
                      <p className="text-xs font-black text-white truncate capitalize">
                        {activeProfile?.name || user?.name || "Usuário"}
                      </p>
                      <p className="text-[10px] text-white/40 truncate">
                        {user?.email || "WyzFlix Member"}
                      </p>
                    </div>

                    <button 
                      onClick={() => {
                        setProfileOpen(false);
                        router.push("/profiles");
                      }}
                      className="w-full text-left px-3 py-2.5 text-xs font-bold text-white/80 hover:text-white hover:bg-white/10 rounded-xl transition-colors flex items-center gap-2.5 cursor-pointer min-h-[40px]"
                    >
                      <User size={15} className="text-white/60" />
                      Trocar Perfil
                    </button>

                    <button 
                      onClick={() => {
                        setProfileOpen(false);
                        router.push("/minha-lista");
                      }}
                      className="w-full text-left px-3 py-2.5 text-xs font-bold text-white/80 hover:text-white hover:bg-white/10 rounded-xl transition-colors flex items-center gap-2.5 cursor-pointer min-h-[40px]"
                    >
                      <Heart size={15} className="text-white/60" />
                      Minha Lista
                    </button>

                    <button 
                      onClick={() => {
                        setProfileOpen(false);
                        router.push("/planos");
                      }}
                      className="w-full text-left px-3 py-2.5 text-xs font-bold text-white/80 hover:text-white hover:bg-white/10 rounded-xl transition-colors flex items-center gap-2.5 cursor-pointer min-h-[40px]"
                    >
                      <CreditCard size={15} className="text-[var(--t-accent)]" />
                      <span>Planos & Assinatura</span>
                    </button>

                    {(user?.isDev || user?.role === "admin") && (
                      <button 
                        onClick={() => {
                          setProfileOpen(false);
                          router.push("/admin");
                        }}
                        className="w-full text-left px-3 py-2.5 text-xs font-bold text-[var(--t-accent)] hover:text-white hover:bg-[var(--t-accent)]/20 rounded-xl transition-colors flex items-center justify-between cursor-pointer border border-[var(--t-accent)]/30 min-h-[40px]"
                      >
                        <div className="flex items-center gap-2.5">
                          <Sliders size={15} />
                          <span>Painel Admin</span>
                        </div>
                        <span className="text-[9px] font-black px-1.5 py-0.5 rounded bg-[var(--t-accent)] text-white">
                          DEV
                        </span>
                      </button>
                    )}

                    <button 
                      onClick={() => {
                        setProfileOpen(false);
                        router.push("/configuracoes");
                      }}
                      className="w-full text-left px-3 py-2.5 text-xs font-bold text-white/80 hover:text-white hover:bg-white/10 rounded-xl transition-colors flex items-center gap-2.5 cursor-pointer min-h-[40px]"
                    >
                      <ShieldCheck size={15} className="text-white/60" />
                      Configurações
                    </button>

                    <div className="h-px bg-white/10 my-1" />

                    <button 
                      onClick={() => {
                        setProfileOpen(false);
                        handleLogout();
                      }}
                      className="w-full text-left px-3 py-2.5 text-xs font-bold text-rose-400 hover:text-rose-300 hover:bg-rose-500/10 rounded-xl transition-colors flex items-center gap-2.5 cursor-pointer min-h-[40px]"
                    >
                      <LogOut size={15} />
                      Sair da Conta
                    </button>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          ) : (
            <Button
              onClick={() => router.push("/auth")}
              className="bg-[var(--t-accent)] text-white hover:bg-[var(--t-accent)] shadow-md border border-[var(--t-accent)]/40 h-8 px-3 rounded-full text-xs font-bold shrink-0"
            >
              Entrar
            </Button>
          )}
        </div>
      </header>

      <header className="hidden md:flex fixed top-4 left-0 md:left-[72px] right-0 z-30 items-center justify-center gap-2.5 md:gap-3.5 pointer-events-none px-4">
        
        <motion.nav
          initial={{ y: -30, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          transition={{ type: "spring", stiffness: 280, damping: 28 }}
          className={cn(
            "pointer-events-auto rounded-full flex items-center border border-white/10 transition-all duration-300 shadow-2xl p-1.5 gap-1 shrink-0",
            scrolled 
              ? "bg-neutral-950/90 backdrop-blur-2xl border-white/15 shadow-[0_10px_35px_rgba(0,0,0,0.85)]" 
              : "bg-neutral-950/65 hover:bg-neutral-950/80 backdrop-blur-xl border-white/10"
          )}
        >
          {(() => {
            const links = [
              ...baseNavLinks,
              ...(user?.isDev || user?.role === "admin"
                ? [{ label: "Admin", href: "/admin", isDev: true }]
                : []),
            ];

            const activeTab = links.find((link) => 
              pathname === link.href || (link.href !== "/" && pathname.startsWith(link.href))
            )?.href ?? "/";

            const highlightedTab = hoveredNavHref ?? activeTab;

            return (
              <div 
                className="flex items-center gap-1 relative"
                onMouseLeave={() => setHoveredNavHref(null)}
              >
                {links.map((link: any) => {
                  const isSelected = highlightedTab === link.href;
                  const isDev = link.isDev;

                  return (
                    <Link
                      key={link.label}
                      href={link.href}
                      onMouseEnter={() => setHoveredNavHref(link.href)}
                      className={cn(
                        "relative px-4 py-1.5 text-xs font-bold rounded-full transition-colors duration-150 whitespace-nowrap flex items-center gap-1.5 select-none",
                        isSelected
                          ? "text-white"
                          : isDev
                            ? "text-[var(--t-accent)] hover:text-white"
                            : "text-white/60 hover:text-white"
                      )}
                    >
                      {isSelected && (
                        <motion.div
                          layoutId="desktopNavPill"
                          transition={{
                            type: "spring",
                            stiffness: 450,
                            damping: 35,
                            mass: 0.8,
                          }}
                          className={cn(
                            "absolute inset-0 rounded-full z-0",
                            isDev
                              ? "bg-[var(--t-accent)] border border-[var(--t-accent)]/60 shadow-[0_0_15px_color-mix(in_srgb,_var(--t-accent)_40%,_transparent)]"
                              : "bg-white/[0.12] backdrop-blur-md border border-white/15 shadow-[0_2px_10px_rgba(0,0,0,0.4)]"
                          )}
                        />
                      )}

                      <span className="relative z-10">{link.label}</span>
                      {isDev && (
                        <span className="relative z-10 size-1.5 rounded-full bg-[var(--t-accent)] animate-pulse" />
                      )}
                    </Link>
                  );
                })}
              </div>
            );
          })()}
        </motion.nav>

        <motion.nav
          initial={{ y: -30, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          transition={{ type: "spring", stiffness: 280, damping: 28, delay: 0.05 }}
          className={cn(
            "pointer-events-auto rounded-full flex items-center border border-white/10 transition-all duration-300 shadow-2xl px-3 py-1.5 gap-3 shrink-0",
            scrolled 
              ? "bg-neutral-950/90 backdrop-blur-2xl border-white/15 shadow-[0_10px_35px_rgba(0,0,0,0.85)]" 
              : "bg-neutral-950/65 hover:bg-neutral-950/80 backdrop-blur-xl border-white/10"
          )}
        >
          {/* Integrated Search Input */}
          <form onSubmit={submitSearch} className="flex items-center gap-2">
            <Search className="size-4 text-white/50 shrink-0" />
            <input
              type="text"
              value={term}
              onChange={(e) => setTerm(e.target.value)}
              placeholder="Buscar filmes, séries..."
              className="w-36 sm:w-48 md:w-56 bg-transparent border-none text-xs text-white placeholder:text-white/40 focus:outline-none font-medium"
            />
          </form>

          {/* Separator */}
          <div className="w-px h-4 bg-white/15 shrink-0" />

          {/* App Download Dropdown */}
          <div ref={appRef} className="relative shrink-0">
            <button
              onClick={() => setAppMenuOpen(!appMenuOpen)}
              className="flex items-center gap-1.5 text-xs font-bold text-white/70 hover:text-white transition-colors cursor-pointer py-1 px-1.5 rounded-lg hover:bg-white/5"
            >
              <Download size={13} className="text-white/60" />
              <span>App</span>
              <ChevronDown size={11} className={cn("text-white/40 transition-transform", appMenuOpen && "rotate-180")} />
            </button>

            <AnimatePresence>
              {appMenuOpen && (
                <motion.div
                  initial={{ opacity: 0, scale: 0.95, y: 8 }}
                  animate={{ opacity: 1, scale: 1, y: 8 }}
                  exit={{ opacity: 0, scale: 0.95, y: 8 }}
                  transition={{ duration: 0.15 }}
                  className="absolute top-full right-0 mt-1 w-48 bg-neutral-950/95 backdrop-blur-2xl border border-white/15 rounded-2xl shadow-[0_20px_50px_rgba(0,0,0,0.95)] p-2 z-50 flex flex-col gap-1"
                >
                  <p className="px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-wider text-white/40">
                    WyzFlix Apps
                  </p>
                  <a
                    href="/download/windows"
                    onClick={(e) => { e.preventDefault(); setAppMenuOpen(false); }}
                    className="px-2.5 py-2 text-xs font-semibold text-white/80 hover:text-white hover:bg-white/10 rounded-xl transition-colors flex items-center justify-between"
                  >
                    <span>Windows PC</span>
                    <span className="text-[10px] bg-white/10 px-1.5 py-0.5 rounded text-white/60">Desktop</span>
                  </a>
                  <a
                    href="/download/android"
                    onClick={(e) => { e.preventDefault(); setAppMenuOpen(false); }}
                    className="px-2.5 py-2 text-xs font-semibold text-white/80 hover:text-white hover:bg-white/10 rounded-xl transition-colors flex items-center justify-between"
                  >
                    <span>Android TV / APK</span>
                    <span className="text-[10px] bg-white/10 px-1.5 py-0.5 rounded text-white/60">TV</span>
                  </a>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {/* Desktop User Profile Button */}
          {user ? (
            <div ref={profileRef} className="relative shrink-0">
              <button
                onClick={() => setProfileOpen((prev) => !prev)}
                className={cn(
                  "flex items-center rounded-full p-0.5 border border-white/15 hover:border-white/40 transition-all cursor-pointer group",
                  profileOpen && "border-white/50 ring-2 ring-white/10"
                )}
              >
                {activeProfile?.avatarUrl ? (
                  <img 
                    src={activeProfile.avatarUrl} 
                    alt={activeProfile.name}
                    className="w-7 h-7 rounded-full object-cover shadow-sm group-hover:scale-105 transition-transform"
                  />
                ) : (
                  <div className="w-7 h-7 flex items-center justify-center rounded-full bg-white/10 text-white group-hover:bg-white/20">
                    <User size={14} />
                  </div>
                )}
              </button>
              
              {/* Profile Dropdown Popover */}
              <AnimatePresence>
                {profileOpen && (
                  <motion.div 
                    initial={{ opacity: 0, scale: 0.95, y: 8 }}
                    animate={{ opacity: 1, scale: 1, y: 8 }}
                    exit={{ opacity: 0, scale: 0.95, y: 8 }}
                    transition={{ duration: 0.15 }}
                    className="absolute top-full right-0 mt-1 w-52 bg-neutral-950/95 backdrop-blur-2xl border border-white/15 rounded-2xl shadow-[0_20px_50px_rgba(0,0,0,0.95)] overflow-hidden p-1.5 flex flex-col gap-0.5 z-50 select-none"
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
                        setProfileOpen(false);
                        router.push("/profiles");
                      }}
                      className="w-full text-left px-3 py-2 text-xs font-bold text-white/80 hover:text-white hover:bg-white/10 rounded-xl transition-colors flex items-center gap-2.5 cursor-pointer"
                    >
                      <User size={14} className="text-white/60" />
                      Trocar Perfil
                    </button>

                    <button 
                      onClick={() => {
                        setProfileOpen(false);
                        router.push("/minha-lista");
                      }}
                      className="w-full text-left px-3 py-2 text-xs font-bold text-white/80 hover:text-white hover:bg-white/10 rounded-xl transition-colors flex items-center gap-2.5 cursor-pointer"
                    >
                      <Heart size={14} className="text-white/60" />
                      Minha Lista
                    </button>

                    <button 
                      onClick={() => {
                        setProfileOpen(false);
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
                          setProfileOpen(false);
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
                        setProfileOpen(false);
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
                        setProfileOpen(false);
                        handleLogout();
                      }}
                      className="w-full text-left px-3 py-2 text-xs font-bold text-rose-400 hover:text-rose-300 hover:bg-rose-500/10 rounded-xl transition-colors flex items-center gap-2.5 cursor-pointer"
                    >
                      <LogOut size={14} />
                      Sair da Conta
                    </button>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          ) : (
            <Button
              onClick={() => router.push("/auth")}
              className="bg-[var(--t-accent)] text-white hover:bg-[var(--t-accent)] shadow-lg shadow-[var(--t-accent)]/25 border border-[var(--t-accent)]/40 h-7 px-3.5 rounded-full transition-all hover:scale-105 uppercase tracking-widest text-[10px] font-bold shrink-0"
            >
              Entrar
            </Button>
          )}
        </motion.nav>
      </header>

      <nav className="flex md:hidden fixed bottom-0 inset-x-0 z-40 bg-neutral-950/95 backdrop-blur-2xl border-t border-white/10 py-1.5 px-2 items-center justify-around shadow-[0_-10px_35px_rgba(0,0,0,0.9)] pb-[max(0.375rem,env(safe-area-inset-bottom))] select-none">
        {mobilePrimaryTabs.map((tab) => {
          const Icon = tab.icon;
          const isActive = pathname === tab.href || (tab.href !== "/" && pathname.startsWith(tab.href));

          return (
            <Link
              key={tab.label}
              href={tab.href}
              className={cn(
                "flex flex-col items-center justify-center gap-1 py-1 px-2.5 rounded-2xl transition-all min-w-[56px] min-h-[44px] touch-manipulation",
                isActive
                  ? "text-[var(--t-accent)] font-black"
                  : "text-white/50 hover:text-white font-medium"
              )}
            >
              <Icon size={20} className={cn(isActive && "stroke-[2.5]")} />
              <span className="text-[10px] tracking-tight">{tab.label}</span>
            </Link>
          );
        })}

        {/* More Tabs Button (Mangás, Gêneros, Minha Lista, Planos) */}
        <button
          onClick={() => setMobileMoreOpen((prev) => !prev)}
          className={cn(
            "flex flex-col items-center justify-center gap-1 py-1 px-2.5 rounded-2xl transition-all min-w-[56px] min-h-[44px] cursor-pointer touch-manipulation",
            mobileMoreOpen ? "text-[var(--t-accent)] font-black" : "text-white/50 hover:text-white font-medium"
          )}
          aria-label="Mais seções"
        >
          <MoreHorizontal size={20} />
          <span className="text-[10px] tracking-tight">Mais</span>
        </button>
      </nav>

      <AnimatePresence>
        {mobileMoreOpen && (
          <>
            {/* Backdrop */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setMobileMoreOpen(false)}
              className="md:hidden fixed inset-0 bg-black/80 backdrop-blur-sm z-50"
            />

            {/* Bottom Sheet */}
            <motion.div
              initial={{ y: "100%" }}
              animate={{ y: 0 }}
              exit={{ y: "100%" }}
              transition={{ type: "spring", stiffness: 350, damping: 32 }}
              className="md:hidden fixed bottom-0 inset-x-0 bg-[var(--t-surface)] border-t border-white/15 rounded-t-3xl p-5 z-50 pb-[max(1.5rem,env(safe-area-inset-bottom))] shadow-2xl text-white select-none space-y-4"
            >
              <div className="flex items-center justify-between pb-3 border-b border-white/10">
                <div className="flex items-center gap-2">
                  <div className="w-1.5 h-4 rounded-full bg-[var(--t-accent)]" />
                  <span className="text-xs font-black uppercase tracking-widest text-white">
                    Todas as Seções
                  </span>
                </div>
                <button
                  onClick={() => setMobileMoreOpen(false)}
                  className="p-1 text-white/50 hover:text-white rounded-full bg-white/5 hover:bg-white/10"
                >
                  <X size={18} />
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <Link
                  href="/generos"
                  onClick={() => setMobileMoreOpen(false)}
                  className="flex items-center gap-3 p-3.5 rounded-2xl bg-white/[0.04] hover:bg-white/[0.08] border border-white/10 text-white font-bold text-xs transition-colors min-h-[48px]"
                >
                  <Layers size={18} className="text-indigo-400" />
                  <span>Gêneros</span>
                </Link>

                <Link
                  href="/minha-lista"
                  onClick={() => setMobileMoreOpen(false)}
                  className="flex items-center gap-3 p-3.5 rounded-2xl bg-white/[0.04] hover:bg-white/[0.08] border border-white/10 text-white font-bold text-xs transition-colors min-h-[48px]"
                >
                  <Heart size={18} className="text-rose-400" />
                  <span>Minha Lista</span>
                </Link>

                <Link
                  href="/planos"
                  onClick={() => setMobileMoreOpen(false)}
                  className="flex items-center gap-3 p-3.5 rounded-2xl bg-white/[0.04] hover:bg-white/[0.08] border border-white/10 text-white font-bold text-xs transition-colors min-h-[48px]"
                >
                  <CreditCard size={18} className="text-amber-400" />
                  <span>Planos</span>
                </Link>

                {(user?.isDev || user?.role === "admin") && (
                  <Link
                    href="/admin"
                    onClick={() => setMobileMoreOpen(false)}
                    className="col-span-2 flex items-center justify-between p-3.5 rounded-2xl bg-[var(--t-accent)]/20 border border-[var(--t-accent)]/50 text-white font-bold text-xs transition-colors min-h-[48px]"
                  >
                    <div className="flex items-center gap-3">
                      <Sliders size={18} className="text-[var(--t-accent)]" />
                      <span>Painel Admin</span>
                    </div>
                    <span className="text-[9px] font-black px-2 py-0.5 rounded bg-[var(--t-accent)] text-white">
                      DEV
                    </span>
                  </Link>
                )}
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </>
  );
}



