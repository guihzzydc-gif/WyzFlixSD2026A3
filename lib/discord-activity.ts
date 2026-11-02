/**
 * Utilitários para detecção e gerenciamento da Discord Activity (Embedded App SDK)
 */

export function isDiscordActivityEnvironment(): boolean {
  if (typeof window === "undefined") return false;

  // 1. Verifica parâmetros de URL injetados pelo Discord no iframe
  const urlParams = new URLSearchParams(window.location.search);
  if (
    urlParams.has("frame_id") ||
    urlParams.has("instance_id") ||
    urlParams.has("channel_id") ||
    urlParams.has("guild_id")
  ) {
    return true;
  }

  // 2. Verifica se o hostname ou referrer é do proxy do Discord
  const hostname = window.location.hostname;
  if (hostname.endsWith("discordsays.com") || hostname.includes("discord")) {
    return true;
  }

  // 3. Verifica se está rodando em iframe do Discord
  try {
    if (window.self !== window.top) {
      if (document.referrer && (document.referrer.includes("discord.com") || document.referrer.includes("discordsays.com"))) {
        return true;
      }
    }
  } catch (e) {
    // Cross-origin iframe restriction - comum no Discord
    return true;
  }

  return false;
}

export function getDiscordClientId(): string {
  return (
    process.env["NEXT_PUBLIC_DISCORD_CLIENT_ID"] ||
    process.env["DISCORD_CLIENT_ID"] ||
    "1510901395346292736"
  );
}
