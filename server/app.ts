import cookieParser from "cookie-parser";
import cors from "cors";
import express from "express";
import { adminRouter } from "./routes/admin";
import { authRouter } from "./routes/auth";
import { catalogRouter } from "./routes/catalog";
import { devicesRouter } from "./routes/devices";
import { profilesRouter } from "./routes/profiles";
import { progressRouter } from "./routes/progress";

/**
 * Configura a aplicação Express principal do Projeto A3:
 * - Middlewares globais (CORS, JSON e Cookies)
 * - Rota de saúde (/api/health)
 * - Montagem de todos os roteadores REST por domínio
 */
export function createExpressApp() {
  const app = express();

  app.use(cors({ origin: true, credentials: true })); // Permite requisições com cookies/credenciais
  app.use(express.json({ limit: "1mb" }));             // Faz o parse automático de JSON no req.body
  app.use(cookieParser());                             // Lê cookies (wyz_session, discord_oauth_state, etc.)

  // Rota simples para verificar se o servidor Express está no ar
  app.get("/api/health", (_req, res) => {
    res.json({
      success: true,
      service: "wyzflix-express-api",
      framework: "express",
      timestamp: new Date().toISOString(),
    });
  });

  // Rotas REST organizadas por recurso
  app.use("/api/auth", authRouter);         // Cadastro, login, logout, /me e Discord OAuth2
  app.use("/api/profiles", profilesRouter); // CRUD de perfis do usuário
  app.use("/api/progress", progressRouter); // CRUD de progresso de vídeo assistido
  app.use("/api/devices", devicesRouter);   // Listagem e revogação de dispositivos
  app.use("/api/admin", adminRouter);       // CRUD administrativo de usuários
  app.use("/api", catalogRouter);           // Catálogo de filmes/séries e planos

  // Fallback 404 para rotas inexistentes
  app.use((_req, res) => {
    res.status(404).json({ success: false, error: "Rota não encontrada" });
  });

  return app;
}
