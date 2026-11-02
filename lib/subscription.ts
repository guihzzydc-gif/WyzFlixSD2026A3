export interface UserSubscription {
  planId: string;
  planName: string;
  status: "active" | "inactive" | "expired" | "canceled";
  screens: number;
  price?: number;
  expiresAt?: string | Date | null;
  updatedAt?: string | Date | null;
  paymentId?: string | number | null;
  isLifetime?: boolean;
}

/**
 * Verifica se um usuário possui status de Desenvolvedor / Administrador
 * Verificando se o ID do Discord conectado (na conta ou em algum perfil)
 * coincide com a variável de ambiente DISCORD_ID_USERS_DEV ou se o cargo é admin/dev.
 */
export function isUserDev(userDoc: any): boolean {
  if (!userDoc) return false;

  if (userDoc.role === "admin" || userDoc.role === "dev") {
    return true;
  }

  const rawDevIds = process.env["DISCORD_ID_USERS_DEV"] || "";
  const devDiscordIds = rawDevIds
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);

  if (devDiscordIds.length === 0) {
    return false;
  }

  // 1. Checa Discord no nível principal do usuário
  if (userDoc.discord?.id && devDiscordIds.includes(String(userDoc.discord.id))) {
    return true;
  }

  // 2. Checa Discord dentro dos perfis do usuário
  if (Array.isArray(userDoc.profiles)) {
    for (const profile of userDoc.profiles) {
      if (profile.discord?.id && devDiscordIds.includes(String(profile.discord.id))) {
        return true;
      }
    }
  }

  return false;
}

/**
 * Valida se o usuário tem permissão para assistir a vídeos.
 * Retorna true se for DEV ou se possuir uma assinatura ativa e não expirada.
 */
export function hasActiveSubscription(userDoc: any): boolean {
  if (!userDoc) return false;

  // Desenvolvedores têm acesso VIP vitalício
  if (isUserDev(userDoc)) {
    return true;
  }

  const sub = userDoc.subscription as UserSubscription | undefined;
  if (!sub) return false;

  if (sub.status !== "active") return false;

  if (sub.isLifetime || sub.planId === "vitalicio" || sub.planId === "dev") {
    return true;
  }

  if (sub.expiresAt) {
    const expDate = new Date(sub.expiresAt).getTime();
    if (isNaN(expDate) || expDate < Date.now()) {
      return false; // Assinatura expirou
    }
  }

  return true;
}

/**
 * Retorna os detalhes normalizados da assinatura para exibição na interface
 */
export function getSubscriptionInfo(userDoc: any) {
  const isDev = isUserDev(userDoc);
  const active = hasActiveSubscription(userDoc);
  const sub = (userDoc?.subscription || null) as UserSubscription | null;

  if (isDev) {
    return {
      isDev: true,
      hasActiveSubscription: true,
      planId: "vitalicio_dev",
      planName: "Acesso Desenvolvedor (Vitalício)",
      screens: 999,
      price: 0,
      status: "active",
      isLifetime: true,
      expiresAt: null,
      daysRemaining: Infinity,
    };
  }

  if (!sub || sub.status !== "active" || !active) {
    return {
      isDev: false,
      hasActiveSubscription: false,
      planId: sub?.planId || null,
      planName: sub?.planName || "Nenhum plano ativo",
      screens: sub?.screens || 0,
      price: sub?.price || 0,
      status: sub ? (active ? "active" : "expired") : "inactive",
      isLifetime: false,
      expiresAt: sub?.expiresAt || null,
      daysRemaining: 0,
    };
  }

  let daysRemaining = 30;
  if (sub.expiresAt) {
    const diffTime = new Date(sub.expiresAt).getTime() - Date.now();
    daysRemaining = Math.max(0, Math.ceil(diffTime / (1000 * 60 * 60 * 24)));
  }

  return {
    isDev: false,
    hasActiveSubscription: true,
    planId: sub.planId,
    planName: sub.planName,
    screens: sub.screens || 1,
    price: sub.price || 0,
    status: sub.status,
    isLifetime: Boolean(sub.isLifetime),
    expiresAt: sub.expiresAt,
    daysRemaining,
  };
}
