# WyzFlix — Projeto A3 (Versão Express REST)

Cópia acadêmica do **WyzFlix** adaptada para o **Projeto A3**, com **Backend REST em Express (`server/`)**, autenticação externa (**Discord OAuth2**), sessões com **JWT (`jose` HS256)**, persistência em **SGBD na nuvem (MongoDB + Supabase)** e rotas **CRUD** completas.

## Estrutura do Backend Express (`server/`)
- `server/index.ts` — Inicialização do servidor Express (porta padrão `4000` / `EXPRESS_PORT`)
- `server/app.ts` — Configuração de CORS, JSON, Cookies e montagem dos roteadores REST
- `server/middleware/auth.ts` — Middleware JWT (`requireAuth`, `requireAdmin`, emissão e revogação em `revoked_sessions`)
- `server/routes/auth.ts` — `POST /api/auth/signup`, `confirm-email`, `login`, `logout`, `GET /me`, `GET /discord/login`, `GET /discord/callback`
- `server/routes/profiles.ts` — CRUD de perfis (`GET`, `POST`, `PATCH`, `DELETE /api/profiles`)
- `server/routes/progress.ts` — CRUD de progresso (`GET`, `POST`, `DELETE /api/progress`)
- `server/routes/devices.ts` — Dispositivos (`GET`, `DELETE /api/devices`)
- `server/routes/admin.ts` — Administração de usuários (`GET`, `PATCH`, `DELETE /api/admin/users`)
- `server/routes/catalog.ts` — Catálogo e planos (`GET /api/catalog`, `GET /api/plans`)

## Como Executar
```bash
npm install
npm run dev:express    # Inicia o Backend REST Express em http://127.0.0.1:4000
npm run test:express   # Executa os testes automatizados da API Express
npm run typecheck      # Verifica tipagem TypeScript
```
