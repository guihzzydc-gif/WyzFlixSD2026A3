# Wyzosia os arquivos no caso
asoFlix — Projeto A3 (Versão Express REST)

Cópia acadêmica do **WyzFlix** adaptada para o **Projeto A3**, com **Backend REST em Express (`server/`)**, autenticação externa (**Discord OAuth2**), sessões com **JWT (`jose` HS256)**, persistência em **SGBD externo na nuvem (MongoDB + Supabase)** e rotas **CRUD** completas.

---

## 1. Requisitos do Projeto A3 Atendidos

| Requisito | Implementação no Projeto | Arquivos Principais |
| :--- | :--- | :--- |
| **Framework Express** | Servidor HTTP Express + CORS + Cookies + Routers modulares | `server/index.ts`, `server/app.ts` |
| **Autenticação externa** | **Discord OAuth2** com proteção CSRF (`state` em cookie `httpOnly`) | `server/routes/auth.ts` (`/discord/login`, `/discord/callback`) |
| **Uso de JWT** | Assinatura **HS256** (`jose`), Cookie `httpOnly` ou `Bearer Token` e revogação ativa | `server/middleware/auth.ts`, `lib/jwt-key.ts` |
| **SGBD externo na nuvem** | **MongoDB** (principal, via `MONGODB_URI`) + **Supabase** (complementar) | `lib/db.ts`, `integrations/supabase/client.ts` |
| **Rotas REST para CRUD** | `GET`, `POST`, `PATCH` e `DELETE` para Perfis, Progresso, Dispositivos e Usuários | `server/routes/profiles.ts`, `progress.ts`, `devices.ts`, `admin.ts` |
| **Divisão modular** *(opcional)* | Rotas e middlewares separados por domínio em `server/` + serviços em `lib/` | `server/routes/*.ts`, `lib/*` |

---

## 2. Onde e Como o Sistema Conecta no Banco de Dados

O cliente (navegador/TV) **nunca** acessa o banco diretamente. Toda conexão ocorre no servidor:

- **MongoDB (`lib/db.ts`):**
  - Conectado na nuvem pelas variáveis `MONGODB_URI` (ou `MONGO_URI`) e `MONGODB_DB`.
  - Utiliza `MongoClient` com pool de até **10 conexões** (`maxPoolSize: 10`), `serverSelectionTimeoutMS: 5000` e `socketTimeoutMS: 45000`, mantendo cache global (`global._mongoClientInstance`) com reconexão automática.
  - As rotas Express chamam `const db = await getDb()` para ler e gravar nas coleções.
- **Supabase (`integrations/supabase/client.ts`):**
  - Cliente oficial `@supabase/supabase-js` configurado com `NEXT_PUBLIC_SUPABASE_URL` e `NEXT_PUBLIC_SUPABASE_ANON_KEY`.

---

## 3. Rotas de Cadastro, Verificação, Login e JWT

Definidas em `server/routes/auth.ts` e protegidas por `server/middleware/auth.ts`:

1. **`POST /api/auth/signup`** — Cadastro inicial
   - Valida `name`, `email` e `password` com `zod` (`8+` caracteres, máx. `72` bytes).
   - Verifica se o e-mail já existe na coleção `users` (`409` se duplicado).
   - Gera código de 6 dígitos, faz hash `bcryptjs` da senha e hash HMAC-SHA256 do código.
   - Grava o desafio temporário na coleção `signup_verifications` (TTL de 15 minutos) e envia o código por e-mail.
2. **`POST /api/auth/confirm-email`** — Verificação de e-mail
   - Valida `challengeId` + código de 6 dígitos (até 5 tentativas).
   - Remove o registro de `signup_verifications`, cria o usuário definitivo em `users` e emite o JWT de sessão (`201`).
3. **`POST /api/auth/login`** — Login tradicional
   - Busca o usuário em `users`, valida a senha com `bcrypt.compare`, verifica `isSuspended` e retorna o **JWT** no cookie `wyz_session` (`httpOnly`) e no JSON (`{ token, user }`).
4. **`POST /api/auth/logout`** — Encerramento de sessão
   - Grava o `jti` do token na coleção `revoked_sessions` (TTL automático) e limpa os cookies.
5. **`GET /api/auth/me`** — Dados do usuário autenticado (protegida por `requireAuth`).
6. **`GET /api/auth/discord/login` e `GET /api/auth/discord/callback`** — Autenticação Externa (Discord OAuth2)
   - Gera `state` aleatório em cookie `discord_oauth_state` contra CSRF, troca o `code` pelo perfil no Discord (`users/@me`), cria/vincula o usuário em `users` e emite o JWT.

---

## 4. Onde Cada Requisição (`GET`, `POST`, `PATCH`, `DELETE`) Altera no Banco

| Método + Rota Express | Coleção MongoDB | O que lê ou altera no banco |
| :--- | :--- | :--- |
| `POST /api/auth/signup` | `signup_verifications` | Insere desafio temporário (`email`, `password` hash, `codeHash`, `expiresAt`) |
| `POST /api/auth/confirm-email` | `signup_verifications` → `users` | Remove desafio de `signup_verifications` e insere conta em `users` |
| `POST /api/auth/login` | `users` | Lê usuário, valida senha e `isSuspended`; emite JWT |
| `POST /api/auth/logout` | `revoked_sessions` | Insere `jti` do JWT com `expiresAt` para invalidar o token |
| `GET /api/profiles` | `users` | Lê o array `profiles` dentro do documento do usuário |
| `POST /api/profiles` | `users` | Adiciona novo perfil no array `profiles` (`$push`) |
| `PATCH /api/profiles/:profileId` | `users` | Atualiza `name` e/ou `avatarUrl` do perfil em `profiles` |
| `DELETE /api/profiles/:profileId` | `users` | Remove o perfil do array `profiles` (`$pull`) |
| `GET /api/progress` | `watch_progress` | Lista histórico de reprodução por `userId` e `profileId` |
| `POST /api/progress` | `watch_progress` | Faz *upsert* de `currentTime`, `duration`, `completed` e `updatedAt` |
| `DELETE /api/progress` | `watch_progress` | Remove registro de progresso por `userId`, `profileId` e `streamId` |
| `GET /api/devices` | `devices` | Lista aparelhos conectados ao `userId` |
| `DELETE /api/devices/:deviceId` | `devices` | Marca o dispositivo como revogado (`revokedAt`) |
| `GET /api/admin/users` | `users` | Lista contas (sem `password`, restrito a admin/dev) |
| `PATCH /api/admin/users/:id` | `users` | Atualiza `name`, `email`, `password` (hash `bcryptjs`) e `role` |
| `DELETE /api/admin/users/:id` | `users` | Exclui o usuário da coleção `users` |

---

## 5. Preços dos Planos e Atualização do Catálogo

- **Planos (`GET /api/plans` — `lib/plans.ts`):**
  - `plano_1_tela` (**Plano Básico**): **R$ 9,90** / 30 dias (1 tela, 1 perfil, Full HD 1080p)
  - `plano_2_telas` (**Plano Padrão**): **R$ 16,90** / 30 dias (2 telas, até 3 perfis, Full HD & 4K HDR)
  - `plano_5_telas` (**Plano Família VIP**): **R$ 24,90** / 30 dias (5 telas, até 5 perfis, Ultra HD 4K Max + Dolby)
- **Atualização do Catálogo (`GET /api/catalog` — `lib/catalog.ts`, `lib/kingplus.ts`, `lib/cache.ts`):**
  - Busca filmes, séries e categorias da API **KingPlus (Xtream Codes)**, ordena pelos mais recentes e mantém cache em duas camadas (memória + MongoDB) com TTL de **15 minutos** (`0.25` horas) e trava de concorrência (`getOrFetchWithLock`).

---

## 6. Onde Ficam Telas de Preenchimento vs. Rotas do Backend

- **Telas de preenchimento (Frontend — `app/**/page.tsx` e `components/`):** formulários que enviam `fetch("/api/...")` em `app/auth/page.tsx`, `app/auth/confirm-email/page.tsx`, `app/profiles/page.tsx`, `app/configuracoes/page.tsx` + `components/settings-content.tsx`, `app/planos/page.tsx`, `app/admin/page.tsx` e `app/tv/page.tsx`.
- **Rotas de requisição (Backend Express — `server/`):** `server/app.ts`, `server/middleware/auth.ts` e `server/routes/*.ts`.

---

## 7. Como o Servidor Valida se a Chamada do Usuário é Legítima

Toda requisição que chega ao backend Express passa por camadas de verificação antes de ler ou alterar qualquer dado no banco:

1. **Validação dos dados enviados (`zod` + `ObjectId`):**
   - As rotas validam o JSON e os parâmetros (`signupSchema`, `loginSchema`, `createProfileSchema`, `saveSchema`, `updateUserSchema` e `ObjectId.isValid(id)`).
   - Se faltar campo obrigatório, vier tipo errado ou ID inválido, a requisição é barrada na hora com **`400 Bad Request`** sem tocar no banco.
2. **Verificação de autenticidade do token (`requireAuth` em `server/middleware/auth.ts`):**
   - Lê o JWT do cookie `wyz_session` (`httpOnly`) ou do cabeçalho `Authorization: Bearer <token>`. Sem token, responde **`401 Não autorizado`**.
   - Valida a assinatura **HS256** com `jwtVerify` (`jose`) e `JWT_SECRET` (mínimo 32 caracteres em `lib/jwt-key.ts`). Token falso ou expirado é rejeitado com **`401`**.
   - Confere na coleção `revoked_sessions` se o `jti` do token não foi revogado no logout.
   - Busca o usuário em `users` e confere se `isSuspended` é falso e se a versão da sessão (`sv`) bate com `sessionVersion` no banco.
3. **Permissão e isolamento de dono (`requireAdmin` + filtro por `userId`):**
   - O `userId` usado nas buscas e alterações de `/api/profiles`, `/api/progress` e `/api/devices` vem sempre do **JWT validado** (`req.auth.userId`), nunca do corpo da requisição — impedindo que um usuário acesse ou apague dados de outra conta.
   - Rotas de `/api/admin/*` passam por `requireAdmin` (`isUserDev`), bloqueando usuários comuns com **`403 Acesso restrito a administradores`**.
4. **Proteção contra falsificação no OAuth2 (`state` CSRF):**
   - No login com Discord, `/api/auth/discord/callback` só aceita o retorno se o parâmetro `state` da URL for igual ao cookie `discord_oauth_state` (`httpOnly`) gerado no início do login.

---

## 8. Como Funciona o "Famoso Token" (JWT)

O **JWT (JSON Web Token)** funciona como um **crachá digital assinado** pelo servidor. Em vez de o usuário enviar e-mail e senha em toda requisição, ele faz login uma vez, recebe o token e passa a usá-lo para provar quem é.

1. **Como é criado (`issueSessionJwt` em `server/middleware/auth.ts`):**
   - Assinado com a biblioteca `jose` usando o algoritmo **HS256** e a chave secreta `JWT_SECRET` (mínimo de 32 caracteres em `lib/jwt-key.ts`).
   - Possui 3 partes separadas por ponto (`header.payload.signature`). Se qualquer letra do token for alterada por alguém, a assinatura quebra e o servidor rejeita com `401`.
2. **O que vai dentro do token (`payload`):**
   - `id`: ID do usuário no MongoDB
   - `email` e `name`: dados básicos da conta
   - `typ`: `"session"`
   - `sv`: `sessionVersion` (versão da sessão para invalidar tokens antigos)
   - `jti`: identificador único (`randomUUID()`) usado para revogação individual
   - `iat` e `exp`: data de emissão e expiração (**30 dias**)
3. **Como o cliente envia o token:**
   - **Navegador Web:** salvo automaticamente no cookie `wyz_session` com `httpOnly: true` (protegido contra leitura por scripts XSS).
   - **Apps / Smart TV / Insomnia / Postman:** enviado no cabeçalho HTTP `Authorization: Bearer <seu_token_jwt>`.
4. **Como o servidor confere e invalida (`requireAuth` e `revokeSessionJwt`):**
   - Em toda rota protegida, `requireAuth` valida a assinatura com `jwtKey`, checa a validade (`exp`), consulta a coleção `revoked_sessions` pelo `jti` e confirma no MongoDB se `isSuspended` é falso e se `sv === user.sessionVersion`.
   - Ao chamar `POST /api/auth/logout`, o `jti` do token vai para `revoked_sessions` e aquele token deixa de funcionar na hora.

---

## 9. Mapa do Código — Onde Fica Cada Caso

Se o professor perguntar **"onde está isso no código?"**, use este guia rápido:

| Caso / Funcionalidade | Arquivo no Repositório | O que tem lá dentro |
| :--- | :--- | :--- |
| **Subir o servidor Express** | `server/index.ts` | Lê `EXPRESS_PORT`/`PORT` e chama `app.listen(...)` |
| **Configurar Express e Rotas** | `server/app.ts` | `createExpressApp()`, `cors`, `express.json()`, `cookieParser()`, `/api/health` |
| **Criar, validar e revogar Token JWT** | `server/middleware/auth.ts` | `issueSessionJwt`, `requireAuth`, `requireAdmin`, `revokeSessionJwt` |
| **Chave secreta do JWT** | `lib/jwt-key.ts` | `jwtKey` (exige `JWT_SECRET` com mínimo 32 caracteres) |
| **Conexão com MongoDB** | `lib/db.ts` | `getClientPromise()` e `getDb()` (pool de 10 conexões via `MONGODB_URI`) |
| **Conexão com Supabase** | `integrations/supabase/client.ts` | `supabase` (`createClient` com variáveis `NEXT_PUBLIC_SUPABASE_*`) |
| **Cadastro, Verificação, Login e Discord** | `server/routes/auth.ts` | `/signup`, `/confirm-email`, `/login`, `/logout`, `/me`, `/discord/*` |
| **CRUD de Perfis** | `server/routes/profiles.ts` | `GET`, `POST`, `PATCH`, `DELETE` na coleção `users` (`profiles`) |
| **CRUD de Progresso de Vídeo** | `server/routes/progress.ts` e `lib/playback-progress.mongo.ts` | `GET`, `POST`, `DELETE` na coleção `watch_progress` (`saveWatchProgressMongo`) |
| **Dispositivos Conectados** | `server/routes/devices.ts` e `lib/devices.ts` | `listUserDevices` e `revokeDevice` na coleção `devices` |
| **CRUD Admin de Usuários** | `server/routes/admin.ts` | `GET /users`, `PATCH /users/:id`, `DELETE /users/:id` com `requireAdmin` |
| **Preços dos Planos** | `lib/plans.ts` e `server/routes/catalog.ts` | `AVAILABLE_PLANS` e rota `GET /api/plans` |
| **Catálogo e Cache (15 min)** | `lib/catalog.ts`, `lib/kingplus.ts`, `lib/cache.ts` | `loadCatalog()`, integração KingPlus e `getOrFetchWithLock()` |
| **Telas de Preenchimento (Frontend)** | `app/auth/page.tsx`, `app/profiles/page.tsx`, `app/admin/page.tsx`, `components/settings-content.tsx` | Formulários que disparam `fetch("/api/...")` |
| **Testes da API Express** | `tests/express-api.test.mjs` | Testes automatizados de `/api/health`, `/api/plans`, `401`, `400` e OAuth2 |

---

## 10. Como Executar e Testar

Toda requisição que chega ao backend Express passa por camadas de verificação antes de ler ou alterar qualquer dado no banco:

1. **Validação dos dados enviados (`zod` + `ObjectId`):**
   - As rotas validam o JSON e os parâmetros (`signupSchema`, `loginSchema`, `createProfileSchema`, `saveSchema`, `updateUserSchema` e `ObjectId.isValid(id)`).
   - Se faltar campo obrigatório, vier tipo errado ou ID inválido, a requisição é barrada na hora com **`400 Bad Request`** sem tocar no banco.
2. **Verificação de autenticidade do token (`requireAuth` em `server/middleware/auth.ts`):**
   - Lê o JWT do cookie `wyz_session` (`httpOnly`) ou do cabeçalho `Authorization: Bearer <token>`. Sem token, responde **`401 Não autorizado`**.
   - Valida a assinatura **HS256** com `jwtVerify` (`jose`) e `JWT_SECRET` (mínimo 32 caracteres em `lib/jwt-key.ts`). Token falso ou expirado é rejeitado com **`401`**.
   - Confere na coleção `revoked_sessions` se o `jti` do token não foi revogado no logout.
   - Busca o usuário em `users` e confere se `isSuspended` é falso e se a versão da sessão (`sv`) bate com `sessionVersion` no banco.
3. **Permissão e isolamento de dono (`requireAdmin` + filtro por `userId`):**
   - O `userId` usado nas buscas e alterações de `/api/profiles`, `/api/progress` e `/api/devices` vem sempre do **JWT validado** (`req.auth.userId`), nunca do corpo da requisição — impedindo que um usuário acesse ou apague dados de outra conta.
   - Rotas de `/api/admin/*` passam por `requireAdmin` (`isUserDev`), bloqueando usuários comuns com **`403 Acesso restrito a administradores`**.
4. **Proteção contra falsificação no OAuth2 (`state` CSRF):**
   - No login com Discord, `/api/auth/discord/callback` só aceita o retorno se o parâmetro `state` da URL for igual ao cookie `discord_oauth_state` (`httpOnly`) gerado no início do login.

---

## 8. Como Funciona o "Famoso Token" (JWT)

O **JWT (JSON Web Token)** funciona como um **crachá digital assinado** pelo servidor. Em vez de o usuário enviar e-mail e senha em toda requisição, ele faz login uma vez, recebe o token e passa a usá-lo para provar quem é.

1. **Como é criado (`issueSessionJwt` em `server/middleware/auth.ts`):**
   - Assinado com a biblioteca `jose` usando o algoritmo **HS256** e a chave secreta `JWT_SECRET` (mínimo de 32 caracteres em `lib/jwt-key.ts`).
   - Possui 3 partes separadas por ponto (`header.payload.signature`). Se qualquer letra do token for alterada por alguém, a assinatura quebra e o servidor rejeita com `401`.
2. **O que vai dentro do token (`payload`):**
   - `id`: ID do usuário no MongoDB
   - `email` e `name`: dados básicos da conta
   - `typ`: `"session"`
   - `sv`: `sessionVersion` (versão da sessão para invalidar tokens antigos)
   - `jti`: identificador único (`randomUUID()`) usado para revogação individual
   - `iat` e `exp`: data de emissão e expiração (**30 dias**)
3. **Como o cliente envia o token:**
   - **Navegador Web:** salvo automaticamente no cookie `wyz_session` com `httpOnly: true` (protegido contra leitura por scripts XSS).
   - **Apps / Smart TV / Insomnia / Postman:** enviado no cabeçalho HTTP `Authorization: Bearer <seu_token_jwt>`.
4. **Como o servidor confere e invalida (`requireAuth` e `revokeSessionJwt`):**
   - Em toda rota protegida, `requireAuth` valida a assinatura com `jwtKey`, checa a validade (`exp`), consulta a coleção `revoked_sessions` pelo `jti` e confirma no MongoDB se `isSuspended` é falso e se `sv === user.sessionVersion`.
   - Ao chamar `POST /api/auth/logout`, o `jti` do token vai para `revoked_sessions` e aquele token deixa de funcionar na hora.

---

## 9. Mapa do Código — Onde Fica Cada Caso

Se o professor perguntar **"onde está isso no código?"**, use este guia rápido:

| Caso / Funcionalidade | Arquivo no Repositório | O que tem lá dentro |
| :--- | :--- | :--- |
| **Subir o servidor Express** | `server/index.ts` | Lê `EXPRESS_PORT`/`PORT` e chama `app.listen(...)` |
| **Configurar Express e Rotas** | `server/app.ts` | `createExpressApp()`, `cors`, `express.json()`, `cookieParser()`, `/api/health` |
| **Criar, validar e revogar Token JWT** | `server/middleware/auth.ts` | `issueSessionJwt`, `requireAuth`, `requireAdmin`, `revokeSessionJwt` |
| **Chave secreta do JWT** | `lib/jwt-key.ts` | `jwtKey` (exige `JWT_SECRET` com mínimo 32 caracteres) |
| **Conexão com MongoDB** | `lib/db.ts` | `getClientPromise()` e `getDb()` (pool de 10 conexões via `MONGODB_URI`) |
| **Conexão com Supabase** | `integrations/supabase/client.ts` | `supabase` (`createClient` com variáveis `NEXT_PUBLIC_SUPABASE_*`) |
| **Cadastro, Verificação, Login e Discord** | `server/routes/auth.ts` | `/signup`, `/confirm-email`, `/login`, `/logout`, `/me`, `/discord/*` |
| **CRUD de Perfis** | `server/routes/profiles.ts` | `GET`, `POST`, `PATCH`, `DELETE` na coleção `users` (`profiles`) |
| **CRUD de Progresso de Vídeo** | `server/routes/progress.ts` e `lib/playback-progress.mongo.ts` | `GET`, `POST`, `DELETE` na coleção `watch_progress` (`saveWatchProgressMongo`) |
| **Dispositivos Conectados** | `server/routes/devices.ts` e `lib/devices.ts` | `listUserDevices` e `revokeDevice` na coleção `devices` |
| **CRUD Admin de Usuários** | `server/routes/admin.ts` | `GET /users`, `PATCH /users/:id`, `DELETE /users/:id` com `requireAdmin` |
| **Preços dos Planos** | `lib/plans.ts` e `server/routes/catalog.ts` | `AVAILABLE_PLANS` e rota `GET /api/plans` |
| **Catálogo e Cache (15 min)** | `lib/catalog.ts`, `lib/kingplus.ts`, `lib/cache.ts` | `loadCatalog()`, integração KingPlus e `getOrFetchWithLock()` |
| **Telas de Preenchimento (Frontend)** | `app/auth/page.tsx`, `app/profiles/page.tsx`, `app/admin/page.tsx`, `components/settings-content.tsx` | Formulários que disparam `fetch("/api/...")` |
| **Testes da API Express** | `tests/express-api.test.mjs` | Testes automatizados de `/api/health`, `/api/plans`, `401`, `400` e OAuth2 |

---

## 10. Como Executar e Testar

```bash
npm install
npm run dev:express    # Inicia o Backend REST Express em http://127.0.0.1:4000
npm run start:express  # Inicia em modo produção
npm run test:express   # Executa os testes automatizados da API Express
npm run typecheck      # Verifica tipagem TypeScript
```
