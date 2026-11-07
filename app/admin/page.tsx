"use client";

import { useState, useEffect, useCallback } from "react";
import { useAuth } from "@/hooks/use-auth";
import { useRouter } from "next/navigation";
import { SiteHeader } from "@/components/site-header";
import { 
  Users, 
  ShieldCheck, 
  UserPlus, 
  Search, 
  Sparkles, 
  CreditCard, 
  Trash2, 
  Edit3, 
  Ban, 
  CheckCircle2, 
  AlertCircle, 
  Loader2, 
  RefreshCw, 
  DollarSign, 
  UserX, 
  Sliders, 
  Clock, 
  Lock, 
  KeyRound, 
  Check, 
  X,
  ChevronRight,
  ExternalLink,
  Wallet
} from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { toast } from "@/components/ui/sonner";
import { cn } from "@/lib/utils";
import { AVAILABLE_PLANS } from "@/lib/plans";
import { CustomSelect } from "@/components/ui/custom-select";

interface AdminUser {
  id: string;
  name: string;
  email: string;
  role: string;
  isDev: boolean;
  isSuspended: boolean;
  createdAt: string | null;
  profilesCount: number;
  discord?: {
    id: string;
    username: string;
    globalName?: string;
    avatar?: string;
  } | null;
  subscription: {
    isDev?: boolean;
    hasActiveSubscription: boolean;
    planId: string | null;
    planName: string;
    screens: number;
    status: string;
    isLifetime?: boolean;
    expiresAt: string | null;
    daysRemaining: number;
  };
}

interface StatsData {
  totalUsers: number;
  activeSubscriptions: number;
  suspendedUsers: number;
  devUsers: number;
  estimatedRevenue: number;
}

interface FinanceCharge {
  id: string;
  description: string | null;
  status: string;
  amountCents: number;
  createdAt: string | null;
}

interface FinanceWallet {
  balanceCents?: number;
  balance?: number;
  availableCents?: number;
  [key: string]: unknown;
}

interface AdminFinance {
  wallet: FinanceWallet | null;
  recentCharges: FinanceCharge[];
}

function formatBrl(cents: unknown): string {
  const value = Number(cents);
  if (!Number.isFinite(value)) return "—";
  return `R$ ${(value / 100).toFixed(2).replace(".", ",")}`;
}

function chargeStatusColor(status: string): string {
  if (status === "paid") return "bg-emerald-500/20 text-emerald-400 border-emerald-500/30";
  if (status === "pending") return "bg-amber-500/20 text-amber-400 border-amber-500/30";
  return "bg-rose-500/20 text-rose-400 border-rose-500/30";
}

export default function AdminPage() {
  const { user, loading: authLoading } = useAuth();
  const router = useRouter();

  const [users, setUsers] = useState<AdminUser[]>([]);
  const [stats, setStats] = useState<StatsData | null>(null);
  const [finance, setFinance] = useState<AdminFinance | null>(null);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [planFilter, setPlanFilter] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<string>("all");

  // Modals state
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [editModalOpen, setEditModalOpen] = useState(false);
  const [planModalOpen, setPlanModalOpen] = useState(false);
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);

  const [selectedUser, setSelectedUser] = useState<AdminUser | null>(null);

  // Form states
  const [createForm, setCreateForm] = useState({
    name: "",
    email: "",
    password: "",
    role: "user",
    planId: "",
  });
  const [createLoading, setCreateLoading] = useState(false);

  const [editForm, setEditForm] = useState({
    name: "",
    email: "",
    password: "",
    role: "user",
  });
  const [editLoading, setEditLoading] = useState(false);

  const [planForm, setPlanForm] = useState({
    planId: "plano_2_telas",
    durationDays: "30",
    isLifetime: false,
    screens: 2,
    customName: "",
  });
  const [planLoading, setPlanLoading] = useState(false);

  const [deleteLoading, setDeleteLoading] = useState(false);
  const [actionLoadingId, setActionLoadingId] = useState<string | null>(null);

  // Check DEV authentication
  useEffect(() => {
    if (!authLoading) {
      if (!user) {
        router.push("/auth");
      } else if (!user.isDev && user.role !== "admin") {
        toast.error("Acesso restrito apenas para desenvolvedores autorizados");
        router.push("/");
      }
    }
  }, [user, authLoading, router]);

  const loadData = useCallback(async (showSpinner = true) => {
    if (showSpinner) setLoading(true);
    try {
      const [usersRes, statsRes] = await Promise.all([
        fetch(`/api/admin/users?q=${encodeURIComponent(searchQuery)}`),
        fetch("/api/admin/stats"),
      ]);

      if (usersRes.ok) {
        const usersData = await usersRes.json();
        setUsers(usersData.users || []);
      }
      if (statsRes.ok) {
        const statsData = await statsRes.json();
        setStats(statsData.stats || null);
      }
    } catch (err) {
      toast.error("Erro ao carregar dados do painel administrativo.");
    } finally {
      if (showSpinner) setLoading(false);
    }
  }, [searchQuery]);

  useEffect(() => {
    if (user?.isDev || user?.role === "admin") {
      loadData(true);
    }
  }, [user, loadData]);

  // Handle Search Debounce
  useEffect(() => {
    const timer = setTimeout(() => {
      if (user?.isDev || user?.role === "admin") {
        loadData(false);
      }
    }, 350);
    return () => clearTimeout(timer);
  }, [searchQuery, loadData, user]);

  // Carteira PurinCash (financeiro exclusivo de devs)
  const loadFinance = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/finance");
      if (res.ok) {
        setFinance(await res.json());
      }
    } catch {
      // silencioso — a carteira é informativa
    }
  }, []);

  useEffect(() => {
    if (user?.isDev || user?.role === "admin") {
      loadFinance();
    }
  }, [user, loadFinance]);

  // Create User
  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!createForm.email || !createForm.password) {
      toast.error("E-mail e senha são obrigatórios.");
      return;
    }
    setCreateLoading(true);
    try {
      const res = await fetch("/api/admin/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(createForm),
      });
      const data = await res.json();

      if (res.ok && data.success) {
        toast.success("Usuário criado com sucesso!");
        setCreateModalOpen(false);
        setCreateForm({ name: "", email: "", password: "", role: "user", planId: "" });
        await loadData(false);
      } else {
        toast.error(data.error || "Erro ao criar usuário.");
      }
    } catch {
      toast.error("Erro de conexão ao criar usuário.");
    } finally {
      setCreateLoading(false);
    }
  };

  // Edit User
  const handleOpenEdit = (u: AdminUser) => {
    setSelectedUser(u);
    setEditForm({
      name: u.name || "",
      email: u.email || "",
      password: "",
      role: u.role || "user",
    });
    setEditModalOpen(true);
  };

  const handleUpdateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedUser) return;
    setEditLoading(true);
    try {
      const res = await fetch(`/api/admin/users/${selectedUser.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(editForm),
      });
      const data = await res.json();

      if (res.ok && data.success) {
        toast.success("Dados do usuário atualizados com sucesso!");
        setEditModalOpen(false);
        await loadData(false);
      } else {
        toast.error(data.error || "Erro ao atualizar usuário.");
      }
    } catch {
      toast.error("Erro interno ao atualizar usuário.");
    } finally {
      setEditLoading(false);
    }
  };

  // Grant / Modify Plan
  const handleOpenPlan = (u: AdminUser) => {
    setSelectedUser(u);
    setPlanForm({
      planId: u.subscription.planId || "plano_2_telas",
      durationDays: "30",
      isLifetime: Boolean(u.subscription.isLifetime),
      screens: u.subscription.screens || 2,
      customName: "",
    });
    setPlanModalOpen(true);
  };

  const handleGrantPlan = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedUser) return;
    setPlanLoading(true);
    try {
      const res = await fetch(`/api/admin/users/${selectedUser.id}/plan`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(planForm),
      });
      const data = await res.json();

      if (res.ok && data.success) {
        toast.success(data.message || "Plano atualizado com sucesso!");
        setPlanModalOpen(false);
        await loadData(false);
      } else {
        toast.error(data.error || "Erro ao alterar plano.");
      }
    } catch {
      toast.error("Erro interno ao alterar plano.");
    } finally {
      setPlanLoading(false);
    }
  };

  // Suspend Toggle
  const handleToggleSuspend = async (u: AdminUser) => {
    setActionLoadingId(u.id);
    try {
      const res = await fetch(`/api/admin/users/${u.id}/suspend`, {
        method: "POST",
      });
      const data = await res.json();

      if (res.ok && data.success) {
        toast.success(data.message);
        await loadData(false);
      } else {
        toast.error(data.error || "Erro ao alterar suspensão.");
      }
    } catch {
      toast.error("Erro ao suspender usuário.");
    } finally {
      setActionLoadingId(null);
    }
  };

  // Delete User
  const handleOpenDelete = (u: AdminUser) => {
    setSelectedUser(u);
    setDeleteModalOpen(true);
  };

  const handleDeleteUser = async () => {
    if (!selectedUser) return;
    setDeleteLoading(true);
    try {
      const res = await fetch(`/api/admin/users/${selectedUser.id}`, {
        method: "DELETE",
      });
      const data = await res.json();

      if (res.ok && data.success) {
        toast.success("Usuário excluído permanentemente!");
        setDeleteModalOpen(false);
        await loadData(false);
      } else {
        toast.error(data.error || "Erro ao deletar usuário.");
      }
    } catch {
      toast.error("Erro ao excluir usuário.");
    } finally {
      setDeleteLoading(false);
    }
  };

  if (authLoading || (!user?.isDev && user?.role !== "admin")) {
    return (
      <div className="wyz-page min-h-screen bg-[var(--t-bg)] flex items-center justify-center text-white">
        <Loader2 className="animate-spin size-8 text-[var(--t-accent)]" />
      </div>
    );
  }

  // Filter users list on client-side
  const filteredUsers = users.filter((u) => {
    if (statusFilter === "suspended" && !u.isSuspended) return false;
    if (statusFilter === "active" && u.isSuspended) return false;

    if (planFilter !== "all") {
      if (planFilter === "none" && (u.subscription.hasActiveSubscription || u.isDev)) return false;
      if (planFilter === "dev" && !u.isDev) return false;
      if (planFilter !== "none" && planFilter !== "dev" && u.subscription.planId !== planFilter) return false;
    }

    return true;
  });

  return (
    <div className="wyz-page min-h-screen bg-[var(--t-bg)] text-white font-sans selection:bg-[var(--t-accent)] selection:text-white pb-24 md:pl-[72px] relative overflow-hidden">
      <SiteHeader />

      {/* Ambient background glows */}
      <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[1100px] h-[500px] bg-gradient-to-b from-[var(--t-accent)]/25 via-rose-950/15 to-transparent blur-[160px] pointer-events-none -z-0" />

      <main className="max-w-[1700px] mx-auto px-4 sm:px-6 lg:px-10 pt-32 relative z-10">
        
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6 pb-8 border-b border-white/10 mb-8">
          <div>
            <div className="flex items-center gap-2 text-[10px] font-black uppercase tracking-[0.25em] text-neutral-400 mb-1.5">
              <Sliders size={12} className="text-[var(--t-accent)]" />
              <span>PAINEL DE DESENVOLVEDOR</span>
              <span>·</span>
              <span className="text-[var(--t-accent)]">WYZFLIX ADMIN</span>
            </div>
            <h1 className="text-3xl sm:text-4xl font-black text-white tracking-tight flex items-center gap-3">
              <span>Administração de Contas</span>
              <span className="text-xs px-2.5 py-1 rounded-full bg-[var(--t-accent)] text-white font-black uppercase tracking-wider shadow-lg shadow-[var(--t-accent)]/50">
                DEV PASS
              </span>
            </h1>
            <p className="text-xs sm:text-sm text-neutral-400 mt-1 max-w-2xl font-medium">
              Gerenciamento completo da base de usuários: concessão de planos, suspensões, atualizações cadastrais e relatórios de acesso.
            </p>
          </div>

          <div className="flex items-center gap-3 flex-wrap">
            <button
              onClick={() => { loadData(true); loadFinance(); }}
              className="h-11 px-4 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-white font-bold text-xs uppercase tracking-wider transition-all flex items-center gap-2 cursor-pointer"
            >
              <RefreshCw size={14} className={cn(loading && "animate-spin")} />
              <span>Atualizar</span>
            </button>

            <button
              onClick={() => setCreateModalOpen(true)}
              className="h-11 px-6 rounded-xl bg-gradient-to-r from-[var(--t-accent)] via-[var(--t-accent)] to-[var(--t-accent)] hover:from-[var(--t-accent)] hover:to-[var(--t-accent)] text-white font-black text-xs uppercase tracking-wider shadow-lg shadow-[var(--t-accent)]/30 hover:scale-[1.01] active:scale-[0.99] transition-all flex items-center gap-2 cursor-pointer"
            >
              <UserPlus size={16} />
              <span>Adicionar Conta</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4 mb-8">
          <div className="p-5 rounded-2xl bg-neutral-950/70 border border-white/10 backdrop-blur-xl">
            <div className="flex items-center justify-between text-neutral-400 mb-2">
              <span className="text-[10px] font-black uppercase tracking-widest">Total Usuários</span>
              <Users size={16} className="text-neutral-400" />
            </div>
            <p className="text-2xl font-black text-white">{stats?.totalUsers ?? users.length}</p>
          </div>

          <div className="p-5 rounded-2xl bg-neutral-950/70 border border-white/10 backdrop-blur-xl">
            <div className="flex items-center justify-between text-emerald-400 mb-2">
              <span className="text-[10px] font-black uppercase tracking-widest">Assinaturas Ativas</span>
              <CheckCircle2 size={16} />
            </div>
            <p className="text-2xl font-black text-white">{stats?.activeSubscriptions ?? 0}</p>
          </div>

          <div className="p-5 rounded-2xl bg-neutral-950/70 border border-white/10 backdrop-blur-xl">
            <div className="flex items-center justify-between text-amber-400 mb-2">
              <span className="text-[10px] font-black uppercase tracking-widest">Contas Suspensas</span>
              <UserX size={16} />
            </div>
            <p className="text-2xl font-black text-white">{stats?.suspendedUsers ?? 0}</p>
          </div>

          <div className="p-5 rounded-2xl bg-neutral-950/70 border border-white/10 backdrop-blur-xl">
            <div className="flex items-center justify-between text-[var(--t-accent)] mb-2">
              <span className="text-[10px] font-black uppercase tracking-widest">Desenvolvedores</span>
              <ShieldCheck size={16} />
            </div>
            <p className="text-2xl font-black text-white">{stats?.devUsers ?? 1}</p>
          </div>

          <div className="p-5 rounded-2xl bg-neutral-950/70 border border-white/10 backdrop-blur-xl">
            <div className="flex items-center justify-between text-emerald-400 mb-2">
              <span className="text-[10px] font-black uppercase tracking-widest">Receita Mensal Est.</span>
              <DollarSign size={16} />
            </div>
            <p className="text-2xl font-black text-white">
              R$ {stats?.estimatedRevenue ? stats.estimatedRevenue.toFixed(2) : "0,00"}
            </p>
          </div>
        </div>

        {/* Carteira PurinCash (financeiro do gateway — apenas dev) */}
        <div className="mb-8">
          <div className="flex items-center gap-2.5 mb-4">
            <Wallet size={18} className="text-[var(--t-accent)]" />
            <h2 className="text-sm font-black uppercase tracking-widest text-white">Carteira</h2>
            <span className="text-[10px] font-black uppercase tracking-wider text-neutral-400 px-2 py-0.5 rounded-full bg-white/5 border border-white/10">Somente PIX</span>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <div className="p-5 rounded-2xl bg-neutral-950/70 border border-white/10 backdrop-blur-xl">
              <div className="flex items-center justify-between text-[var(--t-accent)] mb-2">
                <span className="text-[10px] font-black uppercase tracking-widest">Saldo Disponível</span>
                <DollarSign size={16} />
              </div>
              <p className="text-2xl font-black text-white">
                {finance?.wallet ? formatBrl(
                  finance.wallet.balanceCents ?? finance.wallet.balance ?? finance.wallet.availableCents
                ) : "—"}
              </p>
            </div>

            <div className="lg:col-span-2 p-5 rounded-2xl bg-neutral-950/70 border border-white/10 backdrop-blur-xl">
              <div className="flex items-center justify-between text-emerald-400 mb-3">
                <span className="text-[10px] font-black uppercase tracking-widest">Últimos Recebimentos (PIX)</span>
                <CheckCircle2 size={16} />
              </div>
              {finance && finance.recentCharges.length > 0 ? (
                <ul className="divide-y divide-white/[0.06]">
                  {finance.recentCharges.map((c, idx) => (
                    <li key={c.id || idx} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                      <div className="min-w-0">
                        <p className="text-white font-semibold truncate">{c.description || c.id || "#"}</p>
                        <p className="text-neutral-500 text-[10px]">
                          {c.createdAt ? new Date(c.createdAt).toLocaleString("pt-BR") : "—"}
                        </p>
                      </div>
                      <div className="flex items-center gap-3 shrink-0">
                        <span className={cn(
                          "px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider border",
                          chargeStatusColor(c.status)
                        )}>
                          {c.status}
                        </span>
                        <span className="text-white font-black whitespace-nowrap">{formatBrl(c.amountCents)}</span>
                      </div>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-neutral-500 text-xs font-medium py-6 text-center">
                  {finance ? "Nenhuma cobrança recente." : "Carregando carteira..."}
                </p>
              )}
            </div>
          </div>
        </div>

        <div className="relative z-30 flex flex-col md:flex-row items-stretch md:items-center justify-between gap-4 p-4 rounded-2xl bg-neutral-950/80 border border-white/10 backdrop-blur-xl mb-6">
          {/* Search Input */}
          <div className="relative flex-1">
            <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-neutral-500" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Buscar por nome, e-mail, discord username ou ID..."
              className="w-full h-11 pl-10 pr-4 rounded-xl bg-neutral-900 border border-white/10 text-xs text-white placeholder:text-neutral-500 focus:outline-none focus:border-[var(--t-accent)] font-medium"
            />
          </div>

          {/* Filter Selects */}
          <div className="flex items-center gap-3 flex-wrap">
            <div className="w-full sm:w-52">
              <CustomSelect
                value={planFilter}
                onChange={setPlanFilter}
                options={[
                  { value: "all", label: "Todos os Planos" },
                  { value: "none", label: "Sem Assinatura", badge: "Inativo", badgeColor: "bg-neutral-800 text-neutral-400" },
                  { value: "plano_1_tela", label: "Plano 1 Tela", badge: "1 Tela" },
                  { value: "plano_2_telas", label: "Plano 2 Telas", badge: "Popular" },
                  { value: "plano_5_telas", label: "Plano 5 Telas", badge: "VIP" },
                  { value: "vitalicio", label: "Vitalício VIP", badge: "VIP" },
                  { value: "dev", label: "Acesso DEV", badge: "DEV", badgeColor: "bg-[var(--t-accent)] text-white" },
                ]}
              />
            </div>

            <div className="w-full sm:w-48">
              <CustomSelect
                value={statusFilter}
                onChange={setStatusFilter}
                options={[
                  { value: "all", label: "Todos os Status" },
                  { value: "active", label: "Apenas Ativos", badge: "Ativo", badgeColor: "bg-emerald-500/20 text-emerald-400 border border-emerald-500/30" },
                  { value: "suspended", label: "Apenas Suspensos", badge: "Suspenso", badgeColor: "bg-rose-500/20 text-rose-400 border border-rose-500/30" },
                ]}
              />
            </div>
          </div>
        </div>

        <div className="relative z-10 rounded-2xl bg-neutral-950/80 border border-white/10 overflow-hidden shadow-2xl backdrop-blur-xl">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-white/10 bg-neutral-900/60 text-[10px] font-black uppercase tracking-wider text-neutral-400">
                  <th className="py-4 px-5">Usuário</th>
                  <th className="py-4 px-5">Discord Vinculado</th>
                  <th className="py-4 px-5">Plano & Validade</th>
                  <th className="py-4 px-5">Status</th>
                  <th className="py-4 px-5 text-right">Ações Administrativas</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.06] text-xs">
                {loading ? (
                  <tr>
                    <td colSpan={5} className="py-16 text-center text-neutral-400">
                      <div className="flex flex-col items-center justify-center gap-3">
                        <Loader2 className="animate-spin size-7 text-[var(--t-accent)]" />
                        <span className="font-semibold text-xs">Carregando usuários do sistema...</span>
                      </div>
                    </td>
                  </tr>
                ) : filteredUsers.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-16 text-center text-neutral-400 font-medium">
                      Nenhum usuário encontrado com os filtros selecionados.
                    </td>
                  </tr>
                ) : (
                  filteredUsers.map((u) => {
                    const isSelf = user?.id === u.id;

                    return (
                      <tr key={u.id} className="hover:bg-white/[0.02] transition-colors group">
                        {/* User Column */}
                        <td className="py-4 px-5">
                          <div className="flex items-center gap-3">
                            <div className="size-9 rounded-full bg-neutral-900 border border-white/10 flex items-center justify-center font-bold text-sm text-white shrink-0">
                              {u.name && u.name.length > 0 ? u.name.charAt(0).toUpperCase() : "U"}
                            </div>
                            <div className="min-w-0">
                              <div className="flex items-center gap-2">
                                <span className="font-bold text-white truncate">{u.name || "Sem Nome"}</span>
                                {u.isDev && (
                                  <span className="px-1.5 py-0.5 rounded bg-[var(--t-accent)] text-white text-[9px] font-black uppercase tracking-wider">
                                    DEV
                                  </span>
                                )}
                                {u.role === "admin" && !u.isDev && (
                                  <span className="px-1.5 py-0.5 rounded bg-purple-500/20 text-purple-300 border border-purple-500/40 text-[9px] font-bold">
                                    ADMIN
                                  </span>
                                )}
                              </div>
                              <p className="text-[11px] text-neutral-400 font-medium truncate">{u.email}</p>
                            </div>
                          </div>
                        </td>

                        {/* Discord Column */}
                        <td className="py-4 px-5">
                          {u.discord ? (
                            <div className="flex items-center gap-2">
                              {u.discord.avatar && (
                                <img
                                  src={u.discord.avatar}
                                  alt="Discord"
                                  className="size-5 rounded-full object-cover"
                                />
                              )}
                              <div>
                                <span className="font-bold text-indigo-400">@{u.discord.username}</span>
                                <span className="text-[10px] text-neutral-500 block font-mono">
                                  ID: {u.discord.id}
                                </span>
                              </div>
                            </div>
                          ) : (
                            <span className="text-neutral-500 text-[11px] italic">Não conectado</span>
                          )}
                        </td>

                        {/* Plan Column */}
                        <td className="py-4 px-5">
                          <div>
                            <div className="flex items-center gap-2">
                              <span className={cn(
                                "px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wide",
                                u.isDev
                                  ? "bg-[var(--t-accent)]/20 text-[var(--t-accent)] border border-[var(--t-accent)]/40"
                                  : u.subscription.hasActiveSubscription
                                  ? "bg-emerald-500/10 text-emerald-400 border border-emerald-500/30"
                                  : "bg-neutral-800 text-neutral-400 border border-white/10"
                              )}>
                                {u.isDev ? "Vitalício DEV" : u.subscription.planName}
                              </span>
                              <span className="text-[10px] text-neutral-500">
                                {u.isDev ? "∞ telas" : `${u.subscription.screens} tela(s)`}
                              </span>
                            </div>
                            <p className="text-[10px] text-neutral-400 mt-1">
                              {u.isDev
                                ? "Sem expiração"
                                : u.subscription.expiresAt
                                ? `Expira em: ${new Date(u.subscription.expiresAt).toLocaleDateString("pt-BR")} (${u.subscription.daysRemaining}d)`
                                : "Nenhum plano ativo"}
                            </p>
                          </div>
                        </td>

                        {/* Status Column */}
                        <td className="py-4 px-5">
                          {u.isSuspended ? (
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-rose-500/10 border border-rose-500/30 text-rose-400 text-[10px] font-bold uppercase tracking-wider">
                              <Ban size={11} />
                              <span>Suspenso</span>
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 text-[10px] font-bold uppercase tracking-wider">
                              <CheckCircle2 size={11} />
                              <span>Ativo</span>
                            </span>
                          )}
                        </td>

                        {/* Actions Column */}
                        <td className="py-4 px-5 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            {/* Grant Plan Button */}
                            <button
                              onClick={() => handleOpenPlan(u)}
                              title="Dar / Alterar Plano"
                              className="p-2 rounded-lg bg-white/5 hover:bg-[var(--t-accent)]/20 border border-white/10 hover:border-[var(--t-accent)]/40 text-neutral-300 hover:text-white transition-all cursor-pointer"
                            >
                              <Sparkles size={14} className="text-[var(--t-accent)]" />
                            </button>

                            {/* Edit Button */}
                            <button
                              onClick={() => handleOpenEdit(u)}
                              title="Editar Conta"
                              className="p-2 rounded-lg bg-white/5 hover:bg-white/15 border border-white/10 text-neutral-300 hover:text-white transition-all cursor-pointer"
                            >
                              <Edit3 size={14} />
                            </button>

                            {/* Suspend / Unsuspend Button */}
                            {!isSelf && (
                              <button
                                onClick={() => handleToggleSuspend(u)}
                                disabled={actionLoadingId === u.id}
                                title={u.isSuspended ? "Reativar Conta" : "Suspender Conta"}
                                className={cn(
                                  "p-2 rounded-lg border transition-all cursor-pointer",
                                  u.isSuspended
                                    ? "bg-emerald-500/10 hover:bg-emerald-500/20 border-emerald-500/30 text-emerald-400"
                                    : "bg-amber-500/10 hover:bg-amber-500/20 border-amber-500/30 text-amber-400"
                                )}
                              >
                                {actionLoadingId === u.id ? (
                                  <Loader2 size={14} className="animate-spin" />
                                ) : (
                                  <Ban size={14} />
                                )}
                              </button>
                            )}

                            {/* Delete Button */}
                            {!isSelf && (
                              <button
                                onClick={() => handleOpenDelete(u)}
                                title="Deletar Conta"
                                className="p-2 rounded-lg bg-rose-500/10 hover:bg-rose-500/25 border border-rose-500/30 text-rose-400 hover:text-rose-300 transition-all cursor-pointer"
                              >
                                <Trash2 size={14} />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      </main>

      <AnimatePresence>
        {createModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-xl">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="w-full max-w-md rounded-3xl bg-neutral-950 border border-white/15 p-6 shadow-2xl relative"
            >
              <div className="flex items-center justify-between pb-4 border-b border-white/10 mb-5">
                <div className="flex items-center gap-2.5">
                  <div className="size-8 rounded-xl bg-[var(--t-accent)]/20 border border-[var(--t-accent)]/40 flex items-center justify-center text-[var(--t-accent)]">
                    <UserPlus size={16} />
                  </div>
                  <h3 className="text-base font-black text-white">Criar Nova Conta</h3>
                </div>
                <button
                  onClick={() => setCreateModalOpen(false)}
                  className="text-neutral-400 hover:text-white p-1 rounded-lg"
                >
                  <X size={18} />
                </button>
              </div>

              <form onSubmit={handleCreateUser} className="space-y-4">
                <div>
                  <label className="text-[10px] font-extrabold uppercase tracking-widest text-neutral-400 block mb-1">
                    Nome Completo
                  </label>
                  <input
                    type="text"
                    required
                    value={createForm.name}
                    onChange={(e) => setCreateForm({ ...createForm, name: e.target.value })}
                    placeholder="Ex: Carlos Silva"
                    className="w-full h-11 px-3.5 rounded-xl bg-neutral-900 border border-white/10 text-xs text-white focus:outline-none focus:border-[var(--t-accent)]"
                  />
                </div>

                <div>
                  <label className="text-[10px] font-extrabold uppercase tracking-widest text-neutral-400 block mb-1">
                    E-mail
                  </label>
                  <input
                    type="email"
                    required
                    value={createForm.email}
                    onChange={(e) => setCreateForm({ ...createForm, email: e.target.value })}
                    placeholder="exemplo@email.com"
                    className="w-full h-11 px-3.5 rounded-xl bg-neutral-900 border border-white/10 text-xs text-white focus:outline-none focus:border-[var(--t-accent)]"
                  />
                </div>

                <div>
                  <label className="text-[10px] font-extrabold uppercase tracking-widest text-neutral-400 block mb-1">
                    Senha de Acesso
                  </label>
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={createForm.password}
                    onChange={(e) => setCreateForm({ ...createForm, password: e.target.value })}
                    placeholder="Mínimo 6 caracteres"
                    className="w-full h-11 px-3.5 rounded-xl bg-neutral-900 border border-white/10 text-xs text-white focus:outline-none focus:border-[var(--t-accent)]"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-[10px] font-extrabold uppercase tracking-widest text-neutral-400 block mb-1">
                      Cargo / Permissão
                    </label>
                    <CustomSelect
                      value={createForm.role}
                      onChange={(val) => setCreateForm({ ...createForm, role: val })}
                      options={[
                        { value: "user", label: "Usuário Padrão" },
                        { value: "admin", label: "Administrador", badge: "ADMIN", badgeColor: "bg-purple-500/20 text-purple-300 border border-purple-500/40" },
                      ]}
                    />
                  </div>

                  <div>
                    <label className="text-[10px] font-extrabold uppercase tracking-widest text-neutral-400 block mb-1">
                      Plano Inicial
                    </label>
                    <CustomSelect
                      value={createForm.planId}
                      onChange={(val) => setCreateForm({ ...createForm, planId: val })}
                      options={[
                        { value: "", label: "Sem Plano" },
                        { value: "plano_1_tela", label: "Plano 1 Tela", badge: "R$ 9,90" },
                        { value: "plano_2_telas", label: "Plano 2 Telas", badge: "R$ 16,90" },
                        { value: "plano_5_telas", label: "Plano 5 Telas", badge: "R$ 24,90" },
                        { value: "vitalicio", label: "Vitalício VIP", badge: "VIP" },
                      ]}
                    />
                  </div>
                </div>

                <div className="pt-3 flex gap-2 justify-end">
                  <button
                    type="button"
                    onClick={() => setCreateModalOpen(false)}
                    className="px-4 py-2 rounded-xl text-xs font-bold text-neutral-400 hover:text-white transition-colors"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    disabled={createLoading}
                    className="px-5 py-2.5 rounded-xl bg-[var(--t-accent)] hover:bg-[var(--t-accent)] text-white font-bold text-xs uppercase tracking-wider flex items-center gap-2 shadow-lg shadow-[var(--t-accent)]/30 disabled:opacity-50"
                  >
                    {createLoading ? <Loader2 className="size-4 animate-spin" /> : "Salvar Conta"}
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {editModalOpen && selectedUser && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-xl">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="w-full max-w-md rounded-3xl bg-neutral-950 border border-white/15 p-6 shadow-2xl relative"
            >
              <div className="flex items-center justify-between pb-4 border-b border-white/10 mb-5">
                <div className="flex items-center gap-2.5">
                  <div className="size-8 rounded-xl bg-neutral-800 flex items-center justify-center text-white">
                    <Edit3 size={16} />
                  </div>
                  <h3 className="text-base font-black text-white">Editar Usuário</h3>
                </div>
                <button onClick={() => setEditModalOpen(false)} className="text-neutral-400 hover:text-white p-1">
                  <X size={18} />
                </button>
              </div>

              <form onSubmit={handleUpdateUser} className="space-y-4">
                <div>
                  <label className="text-[10px] font-extrabold uppercase tracking-widest text-neutral-400 block mb-1">
                    Nome
                  </label>
                  <input
                    type="text"
                    required
                    value={editForm.name}
                    onChange={(e) => setEditForm({ ...editForm, name: e.target.value })}
                    className="w-full h-11 px-3.5 rounded-xl bg-neutral-900 border border-white/10 text-xs text-white focus:outline-none focus:border-[var(--t-accent)]"
                  />
                </div>

                <div>
                  <label className="text-[10px] font-extrabold uppercase tracking-widest text-neutral-400 block mb-1">
                    E-mail
                  </label>
                  <input
                    type="email"
                    required
                    value={editForm.email}
                    onChange={(e) => setEditForm({ ...editForm, email: e.target.value })}
                    className="w-full h-11 px-3.5 rounded-xl bg-neutral-900 border border-white/10 text-xs text-white focus:outline-none focus:border-[var(--t-accent)]"
                  />
                </div>

                <div>
                  <label className="text-[10px] font-extrabold uppercase tracking-widest text-neutral-400 block mb-1">
                    Redefinir Senha (opcional)
                  </label>
                  <input
                    type="password"
                    placeholder="Deixe em branco para manter a mesma"
                    value={editForm.password}
                    onChange={(e) => setEditForm({ ...editForm, password: e.target.value })}
                    className="w-full h-11 px-3.5 rounded-xl bg-neutral-900 border border-white/10 text-xs text-white focus:outline-none focus:border-[var(--t-accent)]"
                  />
                </div>

                <div>
                  <label className="text-[10px] font-extrabold uppercase tracking-widest text-neutral-400 block mb-1">
                    Cargo / Função
                  </label>
                  <CustomSelect
                    value={editForm.role}
                    onChange={(val) => setEditForm({ ...editForm, role: val })}
                    options={[
                      { value: "user", label: "Usuário Padrão" },
                      { value: "admin", label: "Administrador", badge: "ADMIN", badgeColor: "bg-purple-500/20 text-purple-300 border border-purple-500/40" },
                    ]}
                  />
                </div>

                <div className="pt-3 flex gap-2 justify-end">
                  <button
                    type="button"
                    onClick={() => setEditModalOpen(false)}
                    className="px-4 py-2 rounded-xl text-xs font-bold text-neutral-400 hover:text-white"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    disabled={editLoading}
                    className="px-5 py-2.5 rounded-xl bg-white text-black font-bold text-xs uppercase tracking-wider flex items-center gap-2 disabled:opacity-50 cursor-pointer"
                  >
                    {editLoading ? <Loader2 className="size-4 animate-spin" /> : "Salvar Alterações"}
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {planModalOpen && selectedUser && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-xl">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="w-full max-w-md rounded-3xl bg-neutral-950 border border-white/15 p-6 shadow-2xl relative"
            >
              <div className="flex items-center justify-between pb-4 border-b border-white/10 mb-5">
                <div className="flex items-center gap-2.5">
                  <div className="size-8 rounded-xl bg-[var(--t-accent)]/20 border border-[var(--t-accent)]/40 flex items-center justify-center text-[var(--t-accent)]">
                    <Sparkles size={16} />
                  </div>
                  <div>
                    <h3 className="text-base font-black text-white">Gerenciar Assinatura</h3>
                    <p className="text-[11px] text-neutral-400">{selectedUser.email}</p>
                  </div>
                </div>
                <button onClick={() => setPlanModalOpen(false)} className="text-neutral-400 hover:text-white p-1">
                  <X size={18} />
                </button>
              </div>

              <form onSubmit={handleGrantPlan} className="space-y-4">
                <div>
                  <label className="text-[10px] font-extrabold uppercase tracking-widest text-neutral-400 block mb-1">
                    Selecionar Plano
                  </label>
                  <CustomSelect
                    value={planForm.planId}
                    onChange={(val) => {
                      const standard = AVAILABLE_PLANS.find((p) => p.id === val);
                      setPlanForm({
                        ...planForm,
                        planId: val,
                        screens: standard?.screens || (val === "vitalicio" ? 5 : 2),
                        isLifetime: val === "vitalicio",
                      });
                    }}
                    options={[
                      { value: "plano_1_tela", label: "Plano Básico (1 Tela)", badge: "R$ 9,90", description: "1 tela simultânea · Full HD 1080p" },
                      { value: "plano_2_telas", label: "Plano Padrão (2 Telas)", badge: "R$ 16,90", description: "2 telas simultâneas · Full HD & 4K" },
                      { value: "plano_5_telas", label: "Plano Família VIP (5 Telas)", badge: "R$ 24,90", description: "5 telas simultâneas · Ultra HD 4K Max" },
                      { value: "vitalicio", label: "Acesso Vitalício VIP", badge: "VIP", badgeColor: "bg-[var(--t-accent)] text-white", description: "Sem expiração · Acesso vitalício" },
                      { value: "remove", label: "Remover Assinatura", badge: "Bloquear", badgeColor: "bg-rose-500/20 text-rose-400 border border-rose-500/30", description: "Desativa o plano do usuário" },
                    ]}
                  />
                </div>

                {planForm.planId !== "remove" && !planForm.isLifetime && (
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="text-[10px] font-extrabold uppercase tracking-widest text-neutral-400 block mb-1">
                        Duração
                      </label>
                      <CustomSelect
                        value={planForm.durationDays}
                        onChange={(val) => setPlanForm({ ...planForm, durationDays: val })}
                        options={[
                          { value: "7", label: "7 Dias", badge: "Teste" },
                          { value: "30", label: "30 Dias", badge: "1 Mês" },
                          { value: "90", label: "90 Dias", badge: "3 Meses" },
                          { value: "180", label: "180 Dias", badge: "6 Meses" },
                          { value: "365", label: "365 Dias", badge: "1 Ano" },
                        ]}
                      />
                    </div>

                    <div>
                      <label className="text-[10px] font-extrabold uppercase tracking-widest text-neutral-400 block mb-1">
                        Telas Simultâneas
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={10}
                        value={planForm.screens}
                        onChange={(e) => setPlanForm({ ...planForm, screens: Number(e.target.value) })}
                        className="w-full h-11 px-3.5 rounded-xl bg-neutral-900 border border-white/10 text-xs text-white focus:outline-none focus:border-[var(--t-accent)]"
                      />
                    </div>
                  </div>
                )}

                <div className="pt-3 flex gap-2 justify-end">
                  <button
                    type="button"
                    onClick={() => setPlanModalOpen(false)}
                    className="px-4 py-2 rounded-xl text-xs font-bold text-neutral-400 hover:text-white"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    disabled={planLoading}
                    className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-[var(--t-accent)] via-[var(--t-accent)] to-[var(--t-accent)] hover:from-[var(--t-accent)] text-white font-bold text-xs uppercase tracking-wider flex items-center gap-2 shadow-lg shadow-[var(--t-accent)]/30 disabled:opacity-50 cursor-pointer"
                  >
                    {planLoading ? <Loader2 className="size-4 animate-spin" /> : "Aplicar Plano"}
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {deleteModalOpen && selectedUser && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-xl">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="w-full max-w-sm rounded-3xl bg-neutral-950 border border-rose-500/30 p-6 shadow-2xl text-center space-y-4"
            >
              <div className="size-14 rounded-2xl bg-rose-500/20 border border-rose-500/40 flex items-center justify-center text-rose-400 mx-auto">
                <Trash2 size={26} />
              </div>

              <div>
                <h3 className="text-base font-black text-white">Excluir Conta?</h3>
                <p className="text-xs text-neutral-400 mt-1">
                  Tem certeza de que deseja remover permanentemente a conta de <strong className="text-white">{selectedUser.email}</strong>? Esta ação não pode ser desfeita.
                </p>
              </div>

              <div className="flex gap-2 justify-center pt-2">
                <button
                  type="button"
                  onClick={() => setDeleteModalOpen(false)}
                  className="px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-bold text-white transition-colors"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={handleDeleteUser}
                  disabled={deleteLoading}
                  className="px-5 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs uppercase tracking-wider flex items-center gap-2 shadow-lg shadow-rose-600/30 disabled:opacity-50 cursor-pointer"
                >
                  {deleteLoading ? <Loader2 className="size-4 animate-spin" /> : "Sim, Excluir"}
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
