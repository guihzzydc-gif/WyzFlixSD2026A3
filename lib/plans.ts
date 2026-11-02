export interface Plan {
  id: string;
  name: string;
  price: number; // Em Reais (BRL)
  priceFormatted: string;
  durationDays: number;
  screens: number;
  maxProfiles: number;
  quality: string;
  description: string;
  badge?: string;
  popular?: boolean;
  features: string[];
}

export const AVAILABLE_PLANS: Plan[] = [
  {
    id: "plano_1_tela",
    name: "Plano Básico",
    price: 9.90,
    priceFormatted: "R$ 9,90",
    durationDays: 30,
    screens: 1,
    maxProfiles: 1,
    quality: "Full HD 1080p",
    description: "Ideal para uso individual em qualquer celular, TV ou computador.",
    features: [
      "1 tela simultânea",
      "Qualidade Full HD 1080p",
      "1 Perfil personalizado",
      "Acesso ilimitado a Filmes, Séries e Animes",
      "Sem anúncios e sem interrupções",
      "Suporte via Discord",
    ],
  },
  {
    id: "plano_2_telas",
    name: "Plano Padrão",
    price: 16.90,
    priceFormatted: "R$ 16,90",
    durationDays: 30,
    screens: 2,
    maxProfiles: 3,
    quality: "Full HD & 4K",
    popular: true,
    badge: "MAIS POPULAR",
    description: "Perfeito para casais e amigos assistirem ao mesmo tempo em alta resolução.",
    features: [
      "2 telas simultâneas",
      "Qualidade Full HD & 4K HDR",
      "Até 3 perfis com PIN de segurança",
      "Acesso completo a todo o catálogo",
      "Transmissão ultra-rápida sem delay",
      "Suporte rápido via Discord",
    ],
  },
  {
    id: "plano_5_telas",
    name: "Plano Família VIP",
    price: 24.90,
    priceFormatted: "R$ 24,90",
    durationDays: 30,
    screens: 5,
    maxProfiles: 5,
    quality: "Ultra HD 4K Max + Dolby",
    badge: "MELHOR VALOR",
    description: "A experiência suprema para toda a família e amigos com telas simultâneas.",
    features: [
      "5 telas simultâneas",
      "Qualidade Ultra HD 4K Max",
      "Até 5 perfis independentes com PIN",
      "Acesso antecipado a lançamentos",
      "Servidores dedicados de alta velocidade",
      "Suporte VIP prioritário 24/7",
    ],
  },
];

export function getPlanById(planId: string): Plan | undefined {
  return AVAILABLE_PLANS.find((p) => p.id === planId);
}
