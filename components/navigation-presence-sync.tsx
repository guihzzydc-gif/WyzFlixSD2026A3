"use client";

import { useEffect } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { setNavPresence, setSearchPresence } from "@/lib/discord-rpc-client";

export function NavigationPresenceSync() {
  const pathname = usePathname();
  const searchParams = useSearchParams();

  useEffect(() => {
    if (!pathname) return;

    // Se estiver em busca
    if (pathname.startsWith("/buscar")) {
      const q = searchParams.get("q");
      if (q) {
        setSearchPresence(q);
      } else {
        setNavPresence("Buscando no Catálogo", "Pesquisando filmes e séries");
      }
      return;
    }

    // Rotas de detalhes são tratadas pela própria página de título
    if (pathname.startsWith("/titulo/")) {
      return;
    }

    if (pathname === "/") {
      setNavPresence("Explorando Catálogo", "Navegando nos Destaques");
    } else if (pathname.startsWith("/filmes")) {
      setNavPresence("Explorando Filmes", "Navegando no Catálogo de Filmes");
    } else if (pathname.startsWith("/series")) {
      setNavPresence("Explorando Séries", "Navegando no Catálogo de Séries");
    } else if (pathname.startsWith("/animes")) {
      setNavPresence("Explorando Animes", "Navegando no Catálogo de Animes");
    } else if (pathname.startsWith("/configuracoes")) {
      setNavPresence("Configurações", "Ajustando Perfil e Integrações");
    } else if (pathname.startsWith("/planos")) {
      setNavPresence("Explorando Planos", "Visualizando Assinaturas WyzFlix");
    } else if (pathname.startsWith("/profiles")) {
      setNavPresence("Selecionando Perfil", "Quem está assistindo?");
    } else {
      setNavPresence("Navegando no WyzFlix", "Explorando o Catálogo");
    }
  }, [pathname, searchParams]);

  return null;
}
