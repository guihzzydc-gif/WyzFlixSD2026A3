import { hasProfilePin } from "@/lib/profile-security";

// Explicit response fields prevent OAuth credentials and PIN hashes escaping nested documents.
export function publicDiscord(value: any) {
  if (!value) return null;
  return {
    id: value.id,
    username: value.username,
    globalName: value.globalName,
    avatar: value.avatar,
    avatarUrl: value.avatarUrl,
    activityStatusEnabled: value.activityStatusEnabled !== false,
    showTime: value.showTime !== false,
    showButtons: value.showButtons !== false,
  };
}

export function publicProfile(profile: any, fallbackDiscord?: any) {
  return { id: profile.id, name: profile.name, avatarUrl: profile.avatarUrl,
    hasPin: hasProfilePin(profile), discord: publicDiscord(profile.discord || fallbackDiscord) };
}
