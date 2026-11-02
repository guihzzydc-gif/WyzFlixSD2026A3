// Redirect targets come from deployment configuration, never forwarded request headers.
export function getAppOrigin(request: Request): string {
  const configured = process.env["NEXT_PUBLIC_APP_URL"];
  if (configured) {
    const url = new URL(configured);
    if (!["http:", "https:"].includes(url.protocol) || url.username || url.password) throw new Error("INVALID_APP_ORIGIN");
    return url.origin;
  }
  const url = new URL(request.url);
  if (process.env["NODE_ENV"] !== "production" &&
      ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname) &&
      ["http:", "https:"].includes(url.protocol)) return url.origin;
  throw new Error("NEXT_PUBLIC_APP_URL must be configured");
}
