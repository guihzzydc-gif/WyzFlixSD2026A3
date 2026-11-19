"use client";

export interface DiscordRpcPreferences {
  enabled: boolean;
  showButtons: boolean;
  showTime: boolean;
}

export interface DiscordRpcStatus {
  connected: boolean;
  user: {
    id: string;
    username: string;
    global_name?: string;
    avatar?: string;
    discriminator?: string;
  } | null;
  enabled: boolean;
  hasActivity: boolean;
}

export interface WatchingPresenceData {
  title: string;
  seriesTitle?: string | undefined;
  mediaType?: "movie" | "tv" | undefined;
  seasonNumber?: number | undefined;
  episodeNumber?: number | undefined;
  episodeName?: string | undefined;
  posterUrl?: string | null | undefined;
  backdropUrl?: string | null | undefined;
  currentTime?: number | undefined;
  duration?: number | undefined;
  isPlaying?: boolean | undefined;
  url?: string | undefined;
}

const STORAGE_KEYS = {
  ENABLED: "wyz_discord_rpc_enabled",
  SHOW_BUTTONS: "wyz_discord_rpc_show_buttons",
  SHOW_TIME: "wyz_discord_rpc_show_time",
};

export function getDiscordRpcPreferences(): DiscordRpcPreferences {
  if (typeof window === "undefined") {
    return { enabled: true, showButtons: true, showTime: true };
  }

  try {
    const enabledVal = localStorage.getItem(STORAGE_KEYS.ENABLED);
    const buttonsVal = localStorage.getItem(STORAGE_KEYS.SHOW_BUTTONS);
    const timeVal = localStorage.getItem(STORAGE_KEYS.SHOW_TIME);

    return {
      enabled: enabledVal !== null ? enabledVal === "true" : true,
      showButtons: buttonsVal !== null ? buttonsVal === "true" : true,
      showTime: timeVal !== null ? timeVal === "true" : true,
    };
  } catch {
    return { enabled: true, showButtons: true, showTime: true };
  }
}

export function setDiscordRpcPreferences(
  prefs: Partial<DiscordRpcPreferences>,
): DiscordRpcPreferences {
  if (typeof window === "undefined") {
    return { enabled: true, showButtons: true, showTime: true };
  }

  const current = getDiscordRpcPreferences();
  const updated = { ...current, ...prefs };

  try {
    localStorage.setItem(STORAGE_KEYS.ENABLED, String(updated.enabled));
    localStorage.setItem(
      STORAGE_KEYS.SHOW_BUTTONS,
      String(updated.showButtons),
    );
    localStorage.setItem(STORAGE_KEYS.SHOW_TIME, String(updated.showTime));

    if (window.electronAPI?.setDiscordRpcEnabled) {
      window.electronAPI.setDiscordRpcEnabled(updated.enabled);
    }

    if (!updated.enabled) {
      if (window.electronAPI?.clearDiscordActivity) {
        window.electronAPI.clearDiscordActivity();
      }
      clearWatchingPresence();
    }

    window.dispatchEvent(
      new CustomEvent("wyz-discord-rpc-prefs-changed", { detail: updated }),
    );
  } catch (err) {
    console.warn("[DiscordRPC] Erro ao salvar preferências:", err);
  }

  return updated;
}

export function isDiscordRpcSupported(): boolean {
  return (
    typeof window !== "undefined" && Boolean(window.electronAPI?.isElectron)
  );
}

export const DISCORD_APP_ID = "1510901395346292736";
export const DISCORD_APP_ICON =
  "https://cdn.discordapp.com/app-icons/1510901395346292736/dcdcdfca18bb8aa07d6568131727c4ec.png";
export const WYZ_DEFAULT_BANNER = "https://wyzflix.lat/og-banner.png";
export const WYZ_LOGO = "https://wyzflix.lat/favicon.ico";

let isVideoPlayingActive = false;
let lastPagePresencePayload: any = null;

function formatDurationHms(secs: number): string {
  if (isNaN(secs) || secs < 0) return "0:00";
  const h = Math.floor(secs / 3600);
  const m = Math.floor((secs % 3600) / 60);
  const s = Math.floor(secs % 60);
  if (h > 0) {
    return `${h}:${m < 10 ? "0" : ""}${m}:${s < 10 ? "0" : ""}${s}`;
  }
  return `${m}:${s < 10 ? "0" : ""}${s}`;
}

function sendRpcActivity(activity: any, rawData?: any) {
  // 1. Electron Native IPC
  if (typeof window !== "undefined" && window.electronAPI?.setDiscordActivity) {
    try {
      window.electronAPI.setDiscordActivity(activity);
    } catch (err) {
      console.warn("[DiscordRPC] Erro no Electron:", err);
    }
  }

  // 2. Browser Extension / PreMiD Bridge Event Dispatch
  if (typeof window !== "undefined") {
    try {
      window.postMessage(
        {
          source: "wyzflix-web",
          type: "WYZFLIX_DISCORD_RPC_SET",
          activity,
          data: rawData,
        },
        "*",
      );
      document.dispatchEvent(
        new CustomEvent("wyzflix-discord-rpc-activity", {
          detail: { activity, data: rawData },
        }),
      );
    } catch {}
  }
}

export function setWatchingPresence(data: WatchingPresenceData) {
  const prefs = getDiscordRpcPreferences();
  if (!prefs.enabled) {
    return;
  }

  isVideoPlayingActive = true;

  const isSeries = data.mediaType === "tv" || Boolean(data.seriesTitle);
  const mainTitle =
    isSeries && data.seriesTitle ? data.seriesTitle : data.title;

  let details = mainTitle;
  let state = "Assistindo Filme";
  let epPrefix = "";

  if (isSeries) {
    const sNum = data.seasonNumber ? `T${data.seasonNumber}` : "";
    const eNum = data.episodeNumber
      ? `E${String(data.episodeNumber).padStart(2, "0")}`
      : "";
    epPrefix = [sNum, eNum].filter(Boolean).join(" ");

    if (data.episodeName && data.episodeName !== mainTitle) {
      state = epPrefix ? `${epPrefix}: ${data.episodeName}` : data.episodeName;
    } else if (epPrefix) {
      state = `Assistindo ${epPrefix}`;
    } else {
      state = "Assistindo Série";
    }
  } else {
    state = "Assistindo Filme";
  }


  const curTime = Math.floor(Math.max(0, data.currentTime || 0));
  const totalDuration = Math.floor(Math.max(0, data.duration || 0));
  const isPlaying = data.isPlaying !== false;

  if (!isPlaying) {
    if (isSeries) {
      state = epPrefix ? `Pausado • ${epPrefix}` : "Pausado • Série";
    } else {
      state = "Pausado • Filme";
    }
  }



  // Timestamps dinâmicos
  let timestamps: { start?: number; end?: number } | undefined = undefined;
  if (prefs.showTime && isPlaying) {
    const nowSec = Math.floor(Date.now() / 1000);
    const startTime = nowSec - curTime;

    if (totalDuration > curTime + 5) {
      const remaining = totalDuration - curTime;
      timestamps = {
        start: startTime,
        end: nowSec + remaining,
      };
    } else {
      timestamps = {
        start: startTime,
      };
    }
  }

  // Image assets com a logo oficial do application ID
  let imageUrl = data.posterUrl || data.backdropUrl || WYZ_DEFAULT_BANNER;
  if (imageUrl.startsWith("/")) {
    imageUrl = imageUrl.startsWith("/t/p")
      ? `https://image.tmdb.org${imageUrl}`
      : `https://wyzflix.lat${imageUrl}`;
  }

  const assets: Record<string, string> = {
    large_image: imageUrl,
    large_text: `WyzFlix • ${mainTitle}`,
    small_image: DISCORD_APP_ICON,
    small_text: isPlaying ? "Assistindo no WyzFlix" : "Pausado • WyzFlix",
  };

  // Botões de Ação
  const buttons: Array<{ label: string; url: string }> = [];
  if (prefs.showButtons) {
    const targetUrl = data.url || "https://wyzflix.lat";
    buttons.push({
      label: "Assistir no WyzFlix",
      url: targetUrl.startsWith("http")
        ? targetUrl
        : `https://wyzflix.lat${targetUrl}`,
    });
  }

  const activity = {
    type: 3, // 3 = WATCHING
    details: details.substring(0, 128),
    state: state.substring(0, 128),
    timestamps,
    assets,
    buttons: buttons.length > 0 ? buttons : undefined,
  };

  sendRpcActivity(activity, data);
}

/**
 * Define o status ao navegar por páginas e catálogos
 */
export function setNavPresence(
  details: string,
  state: string,
  largeImage?: string,
) {
  const prefs = getDiscordRpcPreferences();
  if (!prefs.enabled || isVideoPlayingActive) return;

  lastPagePresencePayload = { details, state, largeImage };

  const buttons: Array<{ label: string; url: string }> = [];
  if (prefs.showButtons) {
    buttons.push({
      label: "Acessar WyzFlix",
      url: "https://wyzflix.lat",
    });
  }

  const activity = {
    type: 0, // PLAYING / NAVEGANDO
    details: details.substring(0, 128),
    state: state.substring(0, 128),
    timestamps: prefs.showTime
      ? {
          start: Math.floor(Date.now() / 1000),
        }
      : undefined,
    assets: {
      large_image: largeImage || DISCORD_APP_ICON,
      large_text: "WyzFlix Streaming",
    },
    buttons: buttons.length > 0 ? buttons : undefined,
  };

  sendRpcActivity(activity);
}

/**
 * Status quando o usuário pesquisa algo no catálogo
 */
export function setSearchPresence(query: string) {
  if (!query || !query.trim()) {
    setNavPresence("Buscando no Catálogo", "Explorando filmes e séries", DISCORD_APP_ICON);
    return;
  }
  setNavPresence(
    "Pesquisando no WyzFlix",
    `Buscando: "${query.trim().substring(0, 32)}"`,
    DISCORD_APP_ICON,
  );
}

/**
 * Status ao visualizar detalhes de um filme ou série
 */
export function setDetailsPresence(
  title: string,
  mediaType?: "movie" | "tv",
  posterUrl?: string | null,
  pageUrl?: string,
) {
  const prefs = getDiscordRpcPreferences();
  if (!prefs.enabled || isVideoPlayingActive) return;

  const typeLabel = mediaType === "tv" ? "Série" : "Filme";
  const state = `Vendo detalhes • ${typeLabel}`;

  let imageUrl = posterUrl || DISCORD_APP_ICON;
  if (imageUrl.startsWith("/")) {
    imageUrl = imageUrl.startsWith("/t/p")
      ? `https://image.tmdb.org${imageUrl}`
      : `https://wyzflix.lat${imageUrl}`;
  }

  const buttons: Array<{ label: string; url: string }> = [];
  if (prefs.showButtons) {
    const targetUrl = pageUrl || "https://wyzflix.lat";
    buttons.push({
      label: "Ver no WyzFlix",
      url: targetUrl.startsWith("http")
        ? targetUrl
        : `https://wyzflix.lat${targetUrl}`,
    });
  }

  const activity = {
    type: 0,
    details: `Visualizando ${title}`.substring(0, 128),
    state: state.substring(0, 128),
    timestamps: prefs.showTime
      ? {
          start: Math.floor(Date.now() / 1000),
        }
      : undefined,
    assets: {
      large_image: imageUrl,
      large_text: `WyzFlix • ${title}`,
      small_image: DISCORD_APP_ICON,
      small_text: "WyzFlix",
    },
    buttons: buttons.length > 0 ? buttons : undefined,
  };

  lastPagePresencePayload = {
    details: `Visualizando ${title}`,
    state,
    largeImage: imageUrl,
  };
  sendRpcActivity(activity);
}

/**
 * Status ao assistir um trailer / prévia
 */
export function setTrailerPresence(title: string, posterUrl?: string) {
  const prefs = getDiscordRpcPreferences();
  if (!prefs.enabled) return;

  isVideoPlayingActive = true;

  let imageUrl = posterUrl || DISCORD_APP_ICON;
  if (imageUrl.startsWith("/")) {
    imageUrl = imageUrl.startsWith("/t/p")
      ? `https://image.tmdb.org${imageUrl}`
      : `https://wyzflix.lat${imageUrl}`;
  }

  const activity = {
    type: 3, // WATCHING
    details: "Assistindo Trailer",
    state: `Prévia de ${title}`.substring(0, 128),
    timestamps: prefs.showTime
      ? {
          start: Math.floor(Date.now() / 1000),
        }
      : undefined,
    assets: {
      large_image: imageUrl,
      large_text: `WyzFlix • Trailer de ${title}`,
      small_image: DISCORD_APP_ICON,
      small_text: "Assistindo Trailer",
    },
    buttons: prefs.showButtons
      ? [{ label: "Assistir no WyzFlix", url: "https://wyzflix.lat" }]
      : undefined,
  };

  sendRpcActivity(activity);
}

export function setIdlePresence() {
  setNavPresence("Navegando no Catálogo", "Explorando filmes e séries", DISCORD_APP_ICON);
}


export function clearWatchingPresence() {
  isVideoPlayingActive = false;

  // Restaurar status da página se houver
  if (lastPagePresencePayload) {
    setNavPresence(
      lastPagePresencePayload.details,
      lastPagePresencePayload.state,
      lastPagePresencePayload.largeImage,
    );
    return;
  }

  if (
    typeof window !== "undefined" &&
    window.electronAPI?.clearDiscordActivity
  ) {
    try {
      window.electronAPI.clearDiscordActivity();
    } catch (err) {
      console.warn("[DiscordRPC] Erro ao limpar atividade no Electron:", err);
    }
  }

  if (typeof window !== "undefined") {
    try {
      window.postMessage(
        {
          source: "wyzflix-web",
          type: "WYZFLIX_DISCORD_RPC_CLEAR",
        },
        "*",
      );
      document.dispatchEvent(new CustomEvent("wyzflix-discord-rpc-clear"));
    } catch {}
  }
}


