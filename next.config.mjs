/** @type {import('next').NextConfig} */
const config = {
  poweredByHeader: false,
  distDir: process.env.WYZ_THEME_TEST === "1" ? ".next-theme-test" : process.env.NODE_ENV === "development" && process.env.WYZ_LOCAL_DEV === "1" ? ".next-development" : ".next",
  ...(process.env.WYZ_THEME_TEST === "1" ? { experimental: { cpus: 2 } } : {}),
  outputFileTracingExcludes: { "*": ["./.audit/**/*", "./.npm-cache/**/*", "./tests/**/*", "./.audit-logs/**/*"] },
  serverExternalPackages: ["mongodb", "ws", "discord.js", "discord.js-selfbot-v13", "@dank074/discord-video-stream"],
  images: { unoptimized: true },
  async headers() {
    return [{ source: "/:path*", headers: [
      { key: "X-Content-Type-Options", value: "nosniff" },
      { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
      { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
      { key: "Content-Security-Policy", value: "object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'self' https://discord.com https://*.discord.com https://*.discordsays.com" },
    ] }];
  },
};
export default config;
