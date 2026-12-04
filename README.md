# WyzFlix — Arquitetura Completa em Express.js (Projeto A3)

Plataforma de streaming e catálogo de entretenimento multiplataforma (**Web**, **Smart TV** e **Discord Activity**) totalmente migrada para **Express.js** (backend + servidor de arquivos estáticos) com frontend **React 19 + Vite + React Router** — **sem nenhuma dependência do Next.js**.

---

## Sumário

1. [Visão Geral e Experiência do Usuário](#1-visão-geral-e-experiência-do-usuário)
2. [Fluxos de Uso (Filmes, Séries, KingPlus, Watch Party, Pix, TV e Discord)](#2-fluxos-de-uso)
3. [Arquitetura Técnica e Diretórios](#3-arquitetura-técnica-e-diretórios)
4. [Middlewares, Segurança e Autenticação (JWT + OAuth2)](#4-middlewares-segurança-e-autenticação)
5. [Banco de Dados e Coleções (MongoDB + Supabase)](#5-banco-de-dados-e-coleções)
6. [Referência Completa das 71 Rotas da API REST](#6-referência-completa-das-71-rotas-da-api-rest)
7. [Integrações Externas](#7-integrações-externas)
8. [Variáveis de Ambiente e Configuração](#8-variáveis-de-ambiente-e-configuração)
9. [Instalação, Execução, Testes e Deploy](#9-instalação-execução-testes-e-deploy)

---

## 1. Visão Geral e Experiência do Usuário

O **WyzFlix** permite que usuários criem contas, gerenciem múltiplos perfis (com opção de PIN), assinem planos via **Pix**, assistam a filmes, séries e animes em alta definição, acompanhem seu histórico de reprodução ("Continuar Assistindo"), assistam em grupo via **Watch Party** (WebSocket em tempo real) e pareiem **Smart TVs** ou utilizem a plataforma dentro do **Discord**.

### Fluxo Inicial no Site
1. **Cadastro e Verificação (`/auth` → `/auth/confirm-email`):**
   - O usuário informa nome, e-mail e senha (`POST /api/auth/signup`).
   - O sistema gera um código de 6 dígitos e envia por e-mail; o usuário confirma em `/auth/confirm-email` (`POST /api/auth/confirm-email`), criando sua conta em `users` e recebendo o JWT de sessão.
   - Também é possível conectar/entrar via **Discord OAuth2** (`/api/auth/discord/login`).
2. **Perfis e PIN (`/profiles`):**
   - Ao entrar, o usuário seleciona um perfil (`POST /api/auth/select-profile`) ou cria/edita/exclui perfis (`/api/auth/add-profile`, `update-profile`, `delete-profile`). Perfis protegidos exigem desbloqueio por PIN (`POST /api/profiles/unlock`).
3. **Planos e Pagamento Pix (`/planos`):**
   - `Plano Básico` (**R$ 9,90** / 30 dias — 1 tela, 1 perfil, Full HD 1080p)
   - `Plano Padrão` (**R$ 16,90** / 30 dias — 2 telas, até 3 perfis, Full HD & 4K HDR)
   - `Plano Família VIP` (**R$ 24,90** / 30 dias — 5 telas, até 5 perfis, Ultra HD 4K Max + Dolby)
   - O pagamento gera QR Code Pix (`POST /api/payments/create-pix`), é acompanhado em `GET /api/payments/status/:id` e confirmado automaticamente via `POST /api/payments/webhook`.

---

## 2. Fluxos de Uso

### Como funciona o Catálogo e a Busca de Filmes no KingPlus
- O catálogo não exige cadastro manual filme a filme: o servidor sincroniza automaticamente filmes, séries e categorias da API **KingPlus (Xtream Codes)** (`lib/kingplus.ts` + `lib/catalog.ts`).
- Ao acessar a Home, Filmes, Séries, Animes ou Buscar (`/buscar`), o frontend consulta `GET /api/catalog`, `GET /api/kingplus/vod` ou `GET /api/kingplus/series`.
- Os dados ficam em cache de duas camadas (memória + MongoDB em `lib/cache.ts`) por **15 minutos** (`0.25h`) com trava de concorrência (`getOrFetchWithLock`), atualizando automaticamente com novos títulos do provedor.

> **Sobre solicitações no sistema:** O site sincroniza o catálogo diretamente do provedor KingPlus (não há formulário de pedido manual de novos filmes por usuários finais). O fluxo de solicitação existente para usuários é a **solicitação de acesso/configuração no Discord** (`POST /api/discord/request-access`).

### Como o Usuário Assiste a um Filme
1. Na página do título (`/titulo/movie/:id`), o usuário clica em **Assistir**.
2. O frontend verifica assinatura/entitlement e registra o início da sessão em `POST /api/playback/start` (controlando o limite de telas simultâneas do plano).
3. É gerado um **Playback Ticket** assinado (`POST /api/playback/ticket`) e o player (`hls.js`) consome o vídeo via proxy seguro (`GET /api/video/ticket?token=...` ou `GET /api/video/stream/:sessionId`).
4. Durante a reprodução, o player envia batimentos de sessão (`POST /api/playback/heartbeat`) e salva o minuto exato em `POST /api/progress` (coleção `watch_progress`). Ao sair, chama `POST /api/playback/stop`.

### Como Funciona a Reprodução de Séries, Temporadas e Episódios
1. Ao abrir `/titulo/tv/:id`, o frontend consulta os detalhes e temporadas da série (`GET /api/tv/details/:id` e `GET /api/kingplus/series`).
2. Ao selecionar uma temporada, busca os episódios (`GET /api/tv/episodes/:id`).
3. Cada episódio possui seu próprio `streamId`, permitindo salvar o progresso individual (`watch_progress`) e avançar entre episódios mantendo o histórico por perfil.

### Outros Recursos Disponíveis
- **Watch Party (`/party/:partyId`):** Usuário cria uma sala (`POST /api/party/create`), compartilha o link e sincroniza play/pause/seek em tempo real via **WebSocket** (`lib/party/party-server.ts`) + `POST /api/party/:partyId/command` e `heartbeat`.
- **Smart TV (`/tv`):** A TV gera um código de pareamento (`POST /api/tv/device`), o usuário autoriza na conta (`POST /api/tv/device/authorize`) e a TV obtém um *Device Access Token* (`POST /api/tv/device/token`, RFC 8628).
- **Discord Activity & Stream (`/discord-activity`, `/configuracoes`):** Permite sincronizar presença, listar servidores/canais (`GET /api/discord/guilds`, `/channels`) e transmitir conteúdo pelo bot (`POST /api/discord/stream`).
- **Painel Admin (`/admin`):** Estatísticas (`GET /api/admin/stats`), financeiro (`GET /api/admin/finance`), gestão de usuários (`GET/POST /api/admin/users`, `PATCH/DELETE /api/admin/users/:id`, `/plan`, `/suspend`) e limpeza de cache (`POST /api/admin/cache`).

---

## 3. Arquitetura Técnica e Diretórios

```text
WyzFlix-A3-Express/
├── index.html                  # Entrada HTML da SPA (Vite)
├── vite.config.ts              # Configuração do Vite (build para dist/client + proxy /api)
├── tsconfig.json               # Configuração TypeScript (backend + frontend)
├── package.json                # Dependências (Express, React, MongoDB, Jose, etc. — sem Next.js)
├── src/
│   ├── main.tsx                # Bootstrap React 19
│   ├── App.tsx                 # Roteamento SPA (react-router-dom) para todas as 17 páginas
│   └── next-compat/            # Adaptadores leves (navigation, link, image, dynamic) sem Next.js
├── app/                        # Páginas React e CSS global (consumidas pelo src/App.tsx)
├── components/                 # Componentes de UI, Player HLS, Sidebar, Header, Modais
├── contexts/ & hooks/          # Contextos React (useAuth, DiscordActivityProvider)
├── server/
│   ├── index.ts                # Entrypoint Express (porta 6060/4000) + boot Bots Discord e WS
│   ├── app.ts                  # Criação da app Express, middlewares, 71 rotas e static SPA
│   ├── middleware/
│   │   ├── request-context.ts  # AsyncLocalStorage para cookies() e headers() no Express
│   │   ├── security.ts         # Headers CSP/XSS, Cache-Control no-store e proteção CSRF Origin
│   │   └── auth.ts             # Helpers JWT (issueSessionJwt, requireAuth, requireAdmin)
│   ├── lib/
│   │   ├── http-response.ts    # AppResponse (substituto puro de NextResponse sem Next.js)
│   │   └── express-adapter.ts  # Adaptador Request/Response Web -> Express (inclui streaming)
│   ├── handlers/               # Lógica de negócio das 71 rotas organizadas por domínio
│   └── routes/                 # 14 Express Routers modulares montados em /api/*
├── lib/                        # Serviços compartilhados (MongoDB, JWT, KingPlus, TMDB, Pix, WS)
├── integrations/supabase/      # Cliente oficial @supabase/supabase-js
└── tests/express-api.test.mjs  # Suíte automatizada de testes da API Express
```

---

## 4. Middlewares, Segurança e Autenticação

1. **Headers de Segurança (`securityHeadersMiddleware`):** desativa `X-Powered-By`, define `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Permissions-Policy` e `Content-Security-Policy` (permitindo `frame-ancestors` apenas para `self` e domínios oficiais do Discord).
2. **Proteção Anti-CSRF e Cache (`apiSecurityMiddleware` em `/api/*`):**
   - Força `Cache-Control: private, no-store` em respostas da API.
   - Bloqueia mutações (`POST`, `PUT`, `PATCH`, `DELETE`) com `403 Forbidden origin` se a origem (`Origin`/`Referer`/`Sec-Fetch-Site`) não for confiável (exceto `/api/payments/webhook` e chamadas `Bearer`-only).
   - Limite de corpo JSON de `3 MB` no `express.json()`, preservando `rawBody` para validação de assinatura do webhook de pagamentos.
3. **Autenticação Híbrida (`getApiAuth` em `lib/api-auth.ts`):**
   - Aceita **Cookie `wyz_session`** (`httpOnly`, `sameSite`, `secure` em produção) na Web **ou** `Authorization: Bearer <token>` em TVs/Apps (suportando JWT de sessão e *Device Access Token* RFC 8628).
4. **JWT (`lib/auth.ts` + `lib/jwt-key.ts`):**
   - Assinado com `jose` (**HS256**), `JWT_SECRET` ≥ 32 caracteres (*fail-closed*), `jti` único, `sv` (`sessionVersion`) e expiração de 30 dias.
   - Logout e troca de senha gravam o `jti` na coleção `revoked_sessions` (índice TTL), invalidando o token imediatamente.
5. **Permissão Administrativa (`isUserDev`):** rotas `/api/admin/*` verificam se o usuário autenticado possui privilégio de admin/dev (`403` caso contrário).

---

## 5. Banco de Dados e Coleções

- **MongoDB (`lib/db.ts`):** conectado via `MONGODB_URI` e `MONGODB_DB`, com pool de até **10 conexões** (`maxPoolSize: 10`), `serverSelectionTimeoutMS: 5000` e `socketTimeoutMS: 45000`.
  - `users`: contas, senhas (`bcryptjs`), cargo (`role`), assinatura/plano, `profiles[]` (com hash de PIN opcional), `sessionVersion`, `discordId` e `appearance`.
  - `signup_verifications`: desafios temporários de cadastro (código HMAC-SHA256, tentativas, TTL 15 min).
  - `revoked_sessions`: `jti` de JWTs invalidados com índice TTL em `expiresAt`.
  - `watch_progress`: histórico de filmes/episódios assistidos por `{ userId, profileId, streamId }` (`currentTime`, `duration`, `completed`).
  - `devices`: aparelhos pareados (TV/App) com `refreshTokenHash` e `revokedAt`.
  - `watch_parties`, `invoices` / pagamentos, `cache` e sessões de playback.
- **Supabase (`integrations/supabase/client.ts`):** cliente `@supabase/supabase-js` configurado por `NEXT_PUBLIC_SUPABASE_URL` e `NEXT_PUBLIC_SUPABASE_ANON_KEY`.

---

## 6. Referência Completa das 71 Rotas da API REST

Todas as rotas rodam em **Express.js** (`server/routes/*.ts` → `server/handlers/*/handler.ts`), totalizando **71 endpoints** organizados por domínio:

### A) Saúde (`server/app.ts`)
- `GET /api/health` — Pública. Retorna status do serviço Express e `routesMigrated: 71`.

### B) Autenticação, Cadastro e Perfis (`server/routes/auth.ts` — 16 rotas)
| Método | Endpoint | Auth | Descrição |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/auth/signup` | Pública | Valida dados (`zod`), cria desafio em `signup_verifications` e envia código por e-mail |
| `GET` | `/api/auth/confirm-email` | Cookie `wyz_signup` | Retorna o e-mail do desafio pendente |
| `POST` | `/api/auth/confirm-email` | Cookie `wyz_signup` | Valida código de 6 dígitos (ou reenvia), cria usuário em `users` e emite JWT |
| `POST` | `/api/auth/login` | Pública | Valida e-mail/senha (`bcryptjs`), checa suspensão e emite JWT |
| `POST` | `/api/auth/logout` | Cookie / Bearer | Revoga `jti` em `revoked_sessions` e limpa cookies |
| `GET` | `/api/auth/me` | Opcional | Retorna usuário autenticado e perfil ativo (ou `user: null` se deslogado) |
| `POST` | `/api/auth/refresh` | Sessão | Renova cookie/token da sessão |
| `POST` | `/api/auth/change-password` | Sessão | Altera senha atual, incrementa `sessionVersion` e atualiza `passwordChangedAt` |
| `POST` | `/api/auth/forgot-password/send-code` | Pública | Envia código de recuperação de senha por e-mail |
| `POST` | `/api/auth/forgot-password/verify-and-reset` | Pública | Valida código e redefine senha |
| `POST` | `/api/auth/add-profile` | Sessão | Adiciona perfil ao array `profiles` em `users` |
| `POST` | `/api/auth/update-profile` | Sessão | Atualiza nome, avatar ou PIN de perfil |
| `POST` | `/api/auth/delete-profile` | Sessão | Remove perfil de `users.profiles` |
| `POST` | `/api/auth/select-profile` | Sessão | Define perfil ativo no cookie |
| `GET` | `/api/auth/discord/login` | Sessão + Perfil | Inicia fluxo OAuth2 com cookie anti-CSRF `discord_oauth_state` |
| `GET` | `/api/auth/discord/callback` | `state` OAuth2 | Troca `code` por token no Discord e vincula conta |
| `POST` | `/api/auth/discord/disconnect` | Sessão | Desvincula conta Discord |

### C) Perfis e Segurança (`server/routes/profiles.ts` — 2 rotas)
| Método | Endpoint | Auth | Descrição |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/profiles` | `getApiAuth` | Lista perfis do usuário e indica `hasPin` |
| `POST` | `/api/profiles/unlock` | `getApiAuth` | Valida PIN do perfil e gera prova de desbloqueio |

### D) Progresso e Dispositivos (`server/routes/progress.ts` & `devices.ts` — 3 rotas)
| Método | Endpoint | Auth | Descrição |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/progress` | `getApiAuth` | Lista histórico em `watch_progress` por usuário/perfil |
| `POST` | `/api/progress` | `getApiAuth` | Salva/atualiza minuto assistido (`watch_progress`) |
| `DELETE` | `/api/progress` | `getApiAuth` | Remove título do histórico |
| `GET` | `/api/devices` | `getApiAuth` | Lista aparelhos pareados em `devices` |
| `DELETE` | `/api/devices/:deviceId` | `getApiAuth` | Revoga dispositivo (`revokedAt`) |

### E) Catálogo, Planos e KingPlus (`server/routes/catalog.ts` & `kingplus.ts` — 4 rotas + `/plans`)
| Método | Endpoint | Auth | Descrição |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/plans` | Pública | Retorna planos e preços (`AVAILABLE_PLANS`) |
| `GET` | `/api/catalog` | `getApiAuth` + Perfil | Catálogo completo (`type=movies\|series\|anime\|all`) com cache 15 min |
| `GET` | `/api/kingplus/vod` | `getApiAuth` + Perfil | Lista paginada/filtrada de filmes VOD |
| `GET` | `/api/kingplus/series` | `getApiAuth` + Perfil | Lista/detalhes de séries KingPlus |
| `GET` | `/api/kingplus/stream` | `getApiAuth` + Perfil | Resolve URL de stream no provedor |

### F) Playback e Streaming de Vídeo (`server/routes/playback.ts` & `video.ts` — 7 rotas)
| Método | Endpoint | Auth | Descrição |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/playback/start` | `getApiAuth` | Inicia sessão de reprodução respeitando limite de telas |
| `POST` | `/api/playback/heartbeat` | `getApiAuth` | Mantém sessão de reprodução ativa |
| `POST` | `/api/playback/stop` | `getApiAuth` | Encerra sessão de reprodução |
| `POST` | `/api/playback/ticket` | `getApiAuth` | Gera *Playback Ticket* JWT assinado |
| `GET` | `/api/video/ticket` | Ticket JWT (`?token=`) | Proxy de stream HLS validado por ticket |
| `GET` | `/api/video/stream/:sessionId` | Sessão / Segment Token | Proxy de segmentos de vídeo por sessão |
| `GET` | `/api/video/:id` | `getApiAuth` | Obtém dados/stream do vídeo por ID |

### G) Watch Party (`server/routes/party.ts` — 5 rotas)
| Método | Endpoint | Auth | Descrição |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/party/active` | `getApiAuth` | Lista sala ativa do usuário |
| `POST` | `/api/party/create` | `getApiAuth` | Cria nova sala de Watch Party |
| `GET` | `/api/party/:partyId` | `getApiAuth` | Consulta estado da sala |
| `DELETE` | `/api/party/:partyId` | `getApiAuth` | Encerra sala |
| `POST` | `/api/party/:partyId/command` | `getApiAuth` | Envia comando sincronizado (play/pause/seek) |
| `POST` | `/api/party/:partyId/heartbeat` | `getApiAuth` | Atualiza presença na sala |

### H) Pagamentos Pix e Faturas (`server/routes/payments.ts` — 5 rotas)
| Método | Endpoint | Auth | Descrição |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/payments/create-pix` | `getApiAuth` | Gera cobrança Pix (PurinCash) |
| `POST` | `/api/payments/create-preference` | `getApiAuth` | Cria preferência de pagamento |
| `GET` | `/api/payments/invoices` | `getApiAuth` | Lista faturas/pagamentos do usuário |
| `GET` | `/api/payments/status/:id` | `getApiAuth` | Consulta status de pagamento |
| `POST` | `/api/payments/webhook` | Assinatura Webhook | Recebe confirmação de pagamento e ativa plano |

### I) Smart TV (`server/routes/tv.ts` — 7 rotas)
| Método | Endpoint | Auth | Descrição |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/tv/device` | Pública (TV) | Gera código de pareamento de dispositivo |
| `GET` / `POST` | `/api/tv/device/authorize` | Sessão Web | Consulta/autoriza código da TV na conta |
| `POST` | `/api/tv/device/token` | Polling TV | Troca código autorizado por Device Token |
| `GET` | `/api/tv/home` | `getApiAuth` | Home otimizada para Smart TV |
| `GET` | `/api/tv/search` | `getApiAuth` | Busca de títulos para TV |
| `GET` | `/api/tv/details/:id` | `getApiAuth` | Detalhes do filme/série para TV |
| `GET` | `/api/tv/episodes/:id` | `getApiAuth` | Episódios da temporada para TV |

### J) Discord Bot & Activity (`server/routes/discord.ts` — 10 rotas)
| Método | Endpoint | Auth | Descrição |
| :--- | :--- | :--- | :--- |
| `GET` / `POST` | `/api/discord/activity/sync` | `getApiAuth` | Sincroniza estado da Discord Activity |
| `POST` | `/api/discord/activity/token` | SDK Discord | Troca código da Discord Activity por token |
| `GET` | `/api/discord/guilds` | `getApiAuth` | Lista servidores Discord vinculados |
| `GET` | `/api/discord/channels` | `getApiAuth` | Lista canais de voz/texto do servidor |
| `GET` | `/api/discord/guild-status` | `getApiAuth` | Verifica status do bot no servidor |
| `POST` | `/api/discord/guild-config` | `getApiAuth` | Configura servidor Discord |
| `GET` / `POST` | `/api/discord/preferences` | `getApiAuth` | Lê/salva preferências de transmissão Discord |
| `GET` / `POST` / `DELETE` | `/api/discord/progress` | `getApiAuth` | Sincroniza progresso na Discord Activity |
| `POST` | `/api/discord/request-access` | `getApiAuth` | Solicita acesso/configuração no Discord |
| `GET` / `POST` | `/api/discord/stream` | `getApiAuth` | Controla transmissão no canal Discord |

### K) Administração (`server/routes/admin.ts` — 7 rotas)
Todas exigem usuário autenticado com permissão **Admin/Dev** (`403` caso contrário):
- `GET /api/admin/stats` — Métricas gerais do sistema
- `GET /api/admin/finance` — Relatório financeiro de assinaturas
- `POST /api/admin/cache` — Limpa/revalida caches do catálogo
- `GET /api/admin/users` & `POST /api/admin/users` — Lista e cria usuários
- `PATCH /api/admin/users/:id` & `DELETE /api/admin/users/:id` — Edita/exclui usuário
- `POST /api/admin/users/:id/plan` — Atribui/altera plano manualmente
- `POST /api/admin/users/:id/suspend` — Suspende/reativa conta

### L) Mídia, Aparência e Auxiliares (`server/routes/media.ts` — 5 rotas)
- `GET /api/artwork/:mediaType/:id` — Arte/pôster de títulos
- `GET /api/image-proxy` — Proxy seguro de imagens externas (`safe-fetch`)
- `GET /api/trailer` — Busca trailer (TMDB/YouTube)
- `GET /api/download/extension` — Download da extensão auxiliar
- `GET` / `PUT /api/user/appearance` — Lê/salva tema e efeitos visuais do usuário

---

## 7. Integrações Externas

- **KingPlus (Xtream Codes):** `lib/kingplus.ts` e `lib/kingplus.functions.ts` — fornece catálogo VOD, séries, categorias e URLs de stream.
- **TMDB:** `lib/tmdb.service.ts` — metadados enriquecidos, banners e trailers.
- **Discord (OAuth2, Bot Oficial, Selfbot Stream e Embedded App SDK):** `lib/discord-controller.ts`, `lib/discord-stream.ts`, `lib/discord-activity.ts`.
- **PurinCash (Pix):** `lib/purincash.ts` e `lib/payments.ts` — geração de QR Code Pix e validação de webhook.
- **Nodemailer (SMTP):** `lib/email.ts` — envio de códigos de confirmação de cadastro e redefinição de senha.

---

## 8. Variáveis de Ambiente e Configuração

Configure no arquivo `.env.local` (baseado em `.env.example`):
- **Banco e Sessão:** `MONGODB_URI`, `MONGODB_DB`, `JWT_SECRET` (mínimo 32 caracteres)
- **Aplicação:** `EXPRESS_PORT` (ou `PORT`, padrão `6060`), `NEXT_PUBLIC_APP_URL`, `TRUSTED_APP_ORIGINS`
- **Supabase:** `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`
- **Provedores de Mídia:** credenciais KingPlus e chave TMDB
- **Discord:** `DISCORD_CLIENT_ID`, `DISCORD_CLIENT_SECRET`, `DISCORD_BOT_TOKEN`, `DISCORD_USER_TOKEN`
- **Pagamentos & E-mail:** chaves PurinCash e credenciais SMTP

---

## 9. Instalação, Execução, Testes e Deploy

```bash
# 1. Instalar dependências
npm install

# 2. Verificar tipagem TypeScript (backend Express + frontend React)
npm run typecheck

# 3. Gerar build de produção do frontend (Vite -> dist/client)
npm run build

# 4. Iniciar servidor completo Express (API + SPA) em modo desenvolvimento
npm run dev

# 5. Iniciar em produção (porta 6060 ou EXPRESS_PORT)
npm run start

# 6. Rodar testes automatizados da API Express
npm run test:express
```

> Para desenvolvimento simultâneo com HMR no Vite: rode `npm run dev` (Express na porta `6060`) e `npm run dev:client` (Vite na porta `5173` com proxy automático de `/api` para `127.0.0.1:6060`).
