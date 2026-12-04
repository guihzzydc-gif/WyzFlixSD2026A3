import path from "node:path";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [react()],
  envPrefix: ["VITE_", "NEXT_PUBLIC_"],
  define: {
    "process.env": "({})",
  },
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "."),
      "next/navigation": path.resolve(__dirname, "src/next-compat/navigation.ts"),
      "next/link": path.resolve(__dirname, "src/next-compat/link.tsx"),
      "next/image": path.resolve(__dirname, "src/next-compat/image.tsx"),
      "next/dynamic": path.resolve(__dirname, "src/next-compat/dynamic.tsx"),
    },
  },
  build: {
    outDir: "dist/client",
    emptyOutDir: true,
  },
  server: {
    port: 5173,
    proxy: {
      "/api": {
        target: "http://127.0.0.1:6060",
        changeOrigin: true,
      },
    },
  },
});

