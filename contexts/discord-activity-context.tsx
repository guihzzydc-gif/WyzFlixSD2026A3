"use client";

import React, { createContext, useContext, useEffect, useState, useCallback, useRef } from "react";
import { isDiscordActivityEnvironment, getDiscordClientId } from "@/lib/discord-activity";

export interface DiscordActivityUser {
  id: string;
  username: string;
  globalName?: string | null | undefined;
  discriminator?: string | null | undefined;
  avatar?: string | null | undefined;
  bot?: boolean | undefined;
}

export interface DiscordParticipant {
  id: string;
  username: string;
  globalName?: string | null | undefined;
  avatarUrl?: string | null | undefined;
  bot?: boolean | undefined;
}

export interface DiscordActivityContextType {
  isDiscordActivity: boolean;
  isReady: boolean;
  isLoading: boolean;
  error: string | null;
  discordSdk: any | null;
  discordUser: DiscordActivityUser | null;
  channelId: string | null;
  guildId: string | null;
  instanceId: string | null;
  participants: DiscordParticipant[];
  wyzToken: string | null;
  clearSession: () => void;
  openExternalLink: (url: string) => Promise<void>;
  setActivityPip: (enabled: boolean) => Promise<void>;
}

const DiscordActivityContext = createContext<DiscordActivityContextType>({
  isDiscordActivity: false,
  isReady: false,
  isLoading: false,
  error: null,
  discordSdk: null,
  discordUser: null,
  channelId: null,
  guildId: null,
  instanceId: null,
  participants: [],
  wyzToken: null,
  clearSession: () => {},
  openExternalLink: async () => {},
  setActivityPip: async () => {},
});

export function DiscordActivityProvider({ children }: { children: React.ReactNode }) {
  const [isDiscordActivity, setIsDiscordActivity] = useState(false);
  const [isReady, setIsReady] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [discordSdk, setDiscordSdk] = useState<any | null>(null);
  const [discordUser, setDiscordUser] = useState<DiscordActivityUser | null>(null);
  const [channelId, setChannelId] = useState<string | null>(null);
  const [guildId, setGuildId] = useState<string | null>(null);
  const [instanceId, setInstanceId] = useState<string | null>(null);
  const [participants, setParticipants] = useState<DiscordParticipant[]>([]);
  const [wyzToken, setWyzToken] = useState<string | null>(null);

  const initAttempted = useRef(false);

  // Inicialização do SDK do Discord
  useEffect(() => {
    if (typeof window === "undefined" || initAttempted.current) return;
    initAttempted.current = true;
    // Remove credentials persisted by older releases; Activity tokens stay in memory only.
    try { localStorage.removeItem("wyz_token"); } catch {}

    const inDiscord = isDiscordActivityEnvironment();
    setIsDiscordActivity(inDiscord);

    if (!inDiscord) {
      return;
    }

    let isMounted = true;

    const setupDiscordSdk = async () => {
      setIsLoading(true);
      setError(null);

      try {
        const { DiscordSDK } = await import("@discord/embedded-app-sdk");
        const clientId = getDiscordClientId();

        const sdk = new DiscordSDK(clientId);
        setDiscordSdk(sdk);

        // 1. Aguarda o handshake RPC com o cliente Discord
        await sdk.ready();

        if (!isMounted) return;

        setChannelId(sdk.channelId || null);
        setGuildId(sdk.guildId || null);
        setInstanceId(sdk.instanceId || null);

        // 2. Autorização com o Discord Client (Obter código OAuth2)
        const { code } = await sdk.commands.authorize({
          client_id: clientId,
          response_type: "code",
          state: "",
          prompt: "none",
          scope: ["identify", "guilds", "rpc.activities.write"],
        });

        // 3. Trocar o código por token no Backend WyzFlix
        const res = await fetch("/api/discord/activity/token", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ code }),
        });

        if (!res.ok) {
          const errData = await res.json().catch(() => ({}));
          throw new Error(errData.error || `Erro de autenticação na Activity (${res.status})`);
        }

        const data = await res.json();
        const accessToken = data.access_token;
        const generatedWyzToken = data.wyzToken;

        if (generatedWyzToken) {
          setWyzToken(generatedWyzToken);
        }

        // 4. Finalizar autenticação no SDK do Discord
        const auth = await sdk.commands.authenticate({
          access_token: accessToken,
        });

        if (!isMounted) return;

        if (auth && auth.user) {
          const userObj = auth.user as any;
          setDiscordUser({
            id: userObj.id,
            username: userObj.username,
            globalName: userObj.global_name || userObj.username,
            discriminator: userObj.discriminator,
            avatar: userObj.avatar,
            bot: userObj.bot,
          });

          const currentParticipant: DiscordParticipant = {
            id: userObj.id,
            username: userObj.username,
            globalName: userObj.global_name || userObj.username,
            avatarUrl: userObj.avatar
              ? `https://cdn.discordapp.com/avatars/${userObj.id}/${userObj.avatar}.png`
              : "https://cdn.discordapp.com/embed/avatars/0.png",
            bot: userObj.bot,
          };
          setParticipants([currentParticipant]);
        }

        // 5. Escutar atualizações de participantes no canal de voz / instância
        try {
          sdk.subscribe("ACTIVITY_INSTANCE_PARTICIPANTS_UPDATE", (event: any) => {
            if (event && Array.isArray(event.participants)) {
              const mapped = event.participants.map((p: any) => ({
                id: p.id,
                username: p.username,
                globalName: p.global_name || p.username,
                avatarUrl: p.avatar
                  ? `https://cdn.discordapp.com/avatars/${p.id}/${p.avatar}.png`
                  : "https://cdn.discordapp.com/embed/avatars/0.png",
                bot: (p as any).bot,
              }));
              setParticipants(mapped);
            }
          });
        } catch (subErr) {
          console.warn("[Discord Activity] Aviso ao assinar participantes:", subErr);
        }

        setIsReady(true);
      } catch (err: any) {
        console.error("[Discord Activity Setup Error]", err);
        if (isMounted) {
          setError(err.message || "Erro ao inicializar Discord Activity");
        }
      } finally {
        if (isMounted) {
          setIsLoading(false);
        }
      }
    };

    setupDiscordSdk();

    return () => {
      isMounted = false;
    };
  }, []);

  const openExternalLink = useCallback(
    async (url: string) => {
      if (discordSdk && isDiscordActivity) {
        try {
          await discordSdk.commands.openExternalLink({ url });
          return;
        } catch (e) {
          console.warn("openExternalLink via SDK failed, fallback to window.open", e);
        }
      }
      window.open(url, "_blank", "noopener,noreferrer");
    },
    [discordSdk, isDiscordActivity]
  );

  const setActivityPip = useCallback(
    async (enabled: boolean) => {
      if (discordSdk && isDiscordActivity) {
        try {
          if (typeof discordSdk.commands.setActivityPip === "function") {
            await discordSdk.commands.setActivityPip({ enabled });
          }
        } catch (e) {
          console.warn("setActivityPip error", e);
        }
      }
    },
    [discordSdk, isDiscordActivity]
  );

  const clearSession = useCallback(() => {
    setWyzToken(null);
    try { localStorage.removeItem("wyz_token"); } catch {}
  }, []);

  const value = {
    isDiscordActivity,
    isReady,
    isLoading,
    error,
    discordSdk,
    discordUser,
    channelId,
    guildId,
    instanceId,
    participants,
    wyzToken,
    clearSession,
    openExternalLink,
    setActivityPip,
  };

  return (
    <DiscordActivityContext.Provider value={value}>
      {children}
    </DiscordActivityContext.Provider>
  );
}

export function useDiscordActivity() {
  return useContext(DiscordActivityContext);
}
