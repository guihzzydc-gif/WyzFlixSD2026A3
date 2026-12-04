import { Suspense } from "react";
import { BrowserRouter, Route, Routes } from "react-router-dom";
import { Providers } from "@/app/providers";
import { Toaster } from "@/components/ui/sonner";
import { Sidebar } from "@/components/sidebar";
import { AutoUpdaterModal } from "@/components/auto-updater-modal";
import { NavigationPresenceSync } from "@/components/navigation-presence-sync";

import HomePage from "@/app/page";
import AdminPage from "@/app/admin/page";
import AnimesPage from "@/app/animes/page";
import AuthPage from "@/app/auth/page";
import ConfirmEmailPage from "@/app/auth/confirm-email/page";
import BuscarPage from "@/app/buscar/page";
import ConfiguracoesPage from "@/app/configuracoes/page";
import DiscordActivityPage from "@/app/discord-activity/page";
import FilmesPage from "@/app/filmes/page";
import GenerosPage from "@/app/generos/page";
import MinhaListaPage from "@/app/minha-lista/page";
import PartyPage from "@/app/party/[partyId]/page";
import PlanosPage from "@/app/planos/page";
import ProfilesPage from "@/app/profiles/page";
import SeriesPage from "@/app/series/page";
import TitlePage from "@/app/titulo/[mediaType]/[id]/page";
import TvPage from "@/app/tv/page";

export function App() {
  return (
    <BrowserRouter>
      <Providers>
        <Suspense fallback={null}>
          <NavigationPresenceSync />
        </Suspense>
        <AutoUpdaterModal />
        <Sidebar />
        <Suspense fallback={null}>
          <Routes>
            <Route path="/" element={<HomePage />} />
            <Route path="/admin" element={<AdminPage />} />
            <Route path="/animes" element={<AnimesPage />} />
            <Route path="/auth" element={<AuthPage />} />
            <Route path="/auth/confirm-email" element={<ConfirmEmailPage />} />
            <Route path="/buscar" element={<BuscarPage />} />
            <Route path="/configuracoes" element={<ConfiguracoesPage />} />
            <Route path="/discord-activity" element={<DiscordActivityPage />} />
            <Route path="/filmes" element={<FilmesPage />} />
            <Route path="/generos" element={<GenerosPage />} />
            <Route path="/minha-lista" element={<MinhaListaPage />} />
            <Route path="/party/:partyId" element={<PartyPage />} />
            <Route path="/planos" element={<PlanosPage />} />
            <Route path="/profiles" element={<ProfilesPage />} />
            <Route path="/series" element={<SeriesPage />} />
            <Route path="/titulo/:mediaType/:id" element={<TitlePage />} />
            <Route path="/tv" element={<TvPage />} />
            <Route path="*" element={<HomePage />} />
          </Routes>
        </Suspense>
        <Toaster />
      </Providers>
    </BrowserRouter>
  );
}

