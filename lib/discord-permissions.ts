import { isUserDev } from "@/lib/subscription";

export function isDiscordId(value: unknown): value is string {
  return typeof value === "string" && /^\d{17,20}$/.test(value);
}

export async function canManageDiscordGuild(user: any, profileId: string | null, guildId: string): Promise<boolean> {
  if (!user || user.isSuspended || !isDiscordId(guildId) || !profileId) return false;
  const profile = user.profiles?.find((item: any) => item.id === profileId);
  if (!profile) return false;
  if (isUserDev(user)) return true;
  const token = (profile.discord || user.discord)?.accessToken;
  if (typeof token !== "string" || !token) return false;
  // Stored guild lists are display data, not current authorization. Fail closed on Discord errors.
  try {
    const response = await fetch("https://discord.com/api/v10/users/@me/guilds?limit=200", {
      headers: { Authorization: `Bearer ${token}` }, cache: "no-store",
      redirect: "error", signal: AbortSignal.timeout(5000),
    });
    if (!response.ok) return false;
    const guilds = await response.json();
    if (!Array.isArray(guilds)) return false;
    const guild = guilds.find(item => item.id === guildId);
    if (!guild) return false;
    const permissions = BigInt(guild.permissions || "0");
    return guild.owner === true || (permissions & BigInt(8 | 32)) !== BigInt(0);
  } catch { return false; }
}
