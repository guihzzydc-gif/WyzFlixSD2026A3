export function isValidAvatarUrl(value: unknown): value is string {
  if (typeof value !== "string" || value.length > 2 * 1024 * 1024) return false;
  if (/^\/(?!\/)[^\s\\]*$/.test(value)) return true;
  if (/^data:image\/(png|jpeg|webp|gif|avif);base64,[A-Za-z0-9+/]+=*$/.test(value)) return true;
  try {
    const url = new URL(value);
    return ["http:", "https:"].includes(url.protocol) && !url.username && !url.password;
  } catch { return false; }
}
