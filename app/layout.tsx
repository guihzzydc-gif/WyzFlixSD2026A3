import { createRequire } from 'module';
if (typeof globalThis.require === 'undefined') {
  (globalThis as any).require = createRequire(import.meta.url);
}

import type { Metadata, Viewport } from 'next';
import { Suspense } from 'react';
import { Providers } from './providers';
import './globals.css';
import { themeBootstrap } from '@/lib/themes';
import { Toaster } from "@/components/ui/sonner";
import { Sidebar } from "@/components/sidebar";
import { AutoUpdaterModal } from "@/components/auto-updater-modal";
import { NavigationPresenceSync } from "@/components/navigation-presence-sync";
import "@/lib/discord-stream";




export const viewport: Viewport = {
  themeColor: '#b41844',
  width: 'device-width',
  initialScale: 1,
};

export const metadata: Metadata = {
  metadataBase: new URL('https://wyzflix.lat'),
  title: {
    default: 'WyzFlix',
    template: '%s | WyzFlix',
  },
  description: 'WyzFlix — filmes, séries e animes em HD. Catálogo completo, sem anúncios, ativação na hora via PIX.',
  keywords: [
    'WyzFlix',
    'streaming',
    'filmes',
    'séries',
    'animes',
    'filmes online',
    'assistir animes',
    'sem anúncios',
    'ativação pix',
    '4k',
    'hd',
  ],
  authors: [{ name: 'WyzFlix' }],
  applicationName: 'WyzFlix',
  icons: {
    icon: '/icon.svg',
    shortcut: '/icon.svg',
    apple: '/icon.svg',
  },
  openGraph: {
    type: 'website',
    url: 'https://wyzflix.lat',
    title: 'WyzFlix',
    siteName: 'WyzFlix',
    description: 'WyzFlix — filmes, séries e animes em HD. Catálogo completo, sem anúncios, ativação na hora via PIX.',
    locale: 'pt_BR',
    images: [
      {
        url: '/opengraph-image.png',
        width: 1280,
        height: 720,
        alt: 'WyzFlix — Filmes, Séries e Animes em HD',
        type: 'image/png',
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'WyzFlix',
    description: 'WyzFlix — filmes, séries e animes em HD. Catálogo completo, sem anúncios, ativação na hora via PIX.',
    images: ['/opengraph-image.png'],
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="pt-BR" data-theme="original" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeBootstrap }} />
        <script
          dangerouslySetInnerHTML={{
            __html: `
              function handleOutdatedChunk(msg) {
                if (!msg) return;
                var str = String(msg);
                if (
                  str.indexOf('ChunkLoadError') !== -1 ||
                  str.indexOf('Loading chunk') !== -1 ||
                  str.indexOf('Refused to apply style') !== -1 ||
                  str.indexOf('Refused to execute script') !== -1 ||
                  str.indexOf('MIME type') !== -1
                ) {
                  var lastReload = Number(window.sessionStorage.getItem('last_chunk_reload') || 0);
                  if (Date.now() - lastReload > 5000) {
                    window.sessionStorage.setItem('last_chunk_reload', String(Date.now()));
                    window.location.reload();
                  }
                }
              }

              window.addEventListener('error', function(event) {
                var target = event.target;
                if (target && (target.tagName === 'LINK' || target.tagName === 'SCRIPT')) {
                  var src = target.src || target.href || '';
                  if (src.indexOf('/_next/static/') !== -1) {
                    handleOutdatedChunk('ChunkLoadError: ' + src);
                    return;
                  }
                }
                var msg = (event && event.message) ? event.message : '';
                handleOutdatedChunk(msg);
              }, true);

              window.addEventListener('unhandledrejection', function(event) {
                var reason = event && event.reason;
                var reasonStr = (reason && (reason.stack || reason.message || String(reason))) || '';
                handleOutdatedChunk(reasonStr);
              });

              // Desabilita menu de contexto ao segurar/clicar com botão direito fora de inputs
              window.addEventListener('contextmenu', function(e) {
                var target = e.target;
                if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) {
                  return;
                }
                e.preventDefault();
              }, false);
            `,
          }}
        />
      </head>
      <body className="font-sans">
        <Providers>
          <Suspense fallback={null}>
            <NavigationPresenceSync />
          </Suspense>
          <AutoUpdaterModal />
          <Sidebar />
          {children}
          <Toaster />
        </Providers>
      </body>
    </html>
  );
}

