import cookieParser from "cookie-parser";
import cors from "cors";
import express from "express";
import { adminRouter } from "./routes/admin";
import { authRouter } from "./routes/auth";
import { catalogRouter } from "./routes/catalog";
import { devicesRouter } from "./routes/devices";
import { profilesRouter } from "./routes/profiles";
import { progressRouter } from "./routes/progress";

export function createExpressApp() {
  const app = express();

  app.use(cors({ origin: true, credentials: true }));
  app.use(express.json({ limit: "1mb" }));
  app.use(cookieParser());

  app.get("/api/health", (_req, res) => {
    res.json({
      success: true,
      service: "wyzflix-express-api",
      framework: "express",
      timestamp: new Date().toISOString(),
    });
  });

  app.use("/api/auth", authRouter);
  app.use("/api/profiles", profilesRouter);
  app.use("/api/progress", progressRouter);
  app.use("/api/devices", devicesRouter);
  app.use("/api/admin", adminRouter);
  app.use("/api", catalogRouter);

  app.use((_req, res) => {
    res.status(404).json({ success: false, error: "Rota não encontrada" });
  });

  return app;
}
