"use client";

import React, { createContext, useContext, useEffect, useState, useCallback, useMemo } from "react";
import { useRouter } from "next/navigation";
import { useDiscordActivity } from "@/contexts/discord-activity-context";

export interface Profile {
  id: string;
  name: string;
  avatarUrl: string;
  pin?: string | null;
  hasPin?: boolean;
  discord?: {
    id: string;
    username: string;
    globalName?: string;
    email?: string | null;
    avatar: string;
  } | null;
}

export interface User {
  id: string;
  email: string;
  name: string;
  role?: string;
  isDev?: boolean;
  isSuspended?: boolean;
  hasActiveSubscription?: boolean;
  subscription?: {
    isDev?: boolean;
    hasActiveSubscription?: boolean;
    planId: string | null;
    planName: string;
    screens: number;
    price?: number;
    status: string;
    isLifetime?: boolean;
    expiresAt?: string | null;
    daysRemaining: number;
  } | null;
  discord?: {
    id: string;
    username: string;
    globalName?: string;
    email?: string | null;
    avatar: string;
  } | null;
  profiles?: Profile[];
  activeProfileId?: string | null;
}

interface AuthContextType {
  user: User | null;
  loading: boolean;
  logout: () => Promise<void>;
  fetchUser: (showLoading?: boolean) => Promise<void>;
  selectProfile: (profileId: string, pin?: string) => Promise<void>;
  activeProfile: Profile | null;
}

const AuthContext = createContext<AuthContextType | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const router = useRouter();
  const { isDiscordActivity, isReady: isDiscordReady, isLoading: isDiscordLoading, wyzToken, clearSession } = useDiscordActivity();

  const fetchUser = useCallback(async (showLoading = true) => {
    if (showLoading) setLoading(true);
    try {
      const headers: Record<string, string> = {};
      const token = isDiscordActivity ? wyzToken : null;
      if (token) {
        headers["Authorization"] = `Bearer ${token}`;
      }

      const res = await fetch("/api/auth/me", { headers });
      const data = await res.json();
      setUser(data.user || null);
    } catch (error) {
      setUser(null);
    } finally {
      if (showLoading) setLoading(false);
    }
  }, [wyzToken, isDiscordActivity]);

  useEffect(() => {
    // Se for ambiente do Discord e ainda estiver inicializando o SDK, mantém loading ativo
    if (isDiscordActivity && !isDiscordReady && isDiscordLoading) {
      setLoading(true);
      return;
    }
    fetchUser(true);
  }, [fetchUser, isDiscordReady, isDiscordActivity, isDiscordLoading]);

  const selectProfile = useCallback(async (profileId: string, pin?: string) => {
    const res = await fetch("/api/auth/select-profile", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ profileId, pin }),
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || "PIN incorreto");
    }
    setUser((prev) => (prev ? { ...prev, activeProfileId: profileId } : null));
  }, []);

  const logout = useCallback(async () => {
    const res = await fetch("/api/auth/logout", {
      method: "POST", headers: wyzToken ? { Authorization: `Bearer ${wyzToken}` } : {},
    });
    if (!res.ok) throw new Error("Nao foi possivel encerrar a sessao. Tente novamente.");
    clearSession();
    setUser(null);
    router.push("/auth");
  }, [router, wyzToken, clearSession]);

  const activeProfile = useMemo(() => {
    return user?.profiles?.find((p) => p.id === user.activeProfileId) || null;
  }, [user]);

  const value = useMemo(
    () => ({
      user,
      loading,
      logout,
      fetchUser,
      selectProfile,
      activeProfile,
    }),
    [user, loading, logout, fetchUser, selectProfile, activeProfile]
  );

  return React.createElement(AuthContext.Provider, { value }, children);
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    // Fallback if rendered outside AuthProvider
    return {
      user: null,
      loading: false,
      logout: async () => {},
      fetchUser: async () => {},
      selectProfile: async () => {},
      activeProfile: null,
    };
  }
  return context;
}

