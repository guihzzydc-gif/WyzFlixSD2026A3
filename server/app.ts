import cookieParser from "cookie-parser";
import cors from "cors";
import express from "express";
import fs from "node:fs";
import path from "node:path";
import { requestContextMiddleware } from "./middleware/request-context";
import { apiSecurityMiddleware, securityHeadersMiddleware } from "./middleware/security";
import { adminRouter } from "./routes/admin";
import { authRouter } from "./routes/auth";
import { catalogRouter } from "./routes/catalog";
import { devicesRouter } from "./routes/devices";
import { discordRouter } from "./routes/discord";
import { kingplusRouter } from "./routes/kingplus";
import { mediaRouter } from "./routes/media";
import { partyRouter } from "./routes/party";
import { paymentsRouter } from "./routes/payments";
import { playbackRouter } from "./routes/playback";
import { profilesRouter } from "./routes/profiles";
import { progressRouter } from "./routes/progress";
import { tvRouter } from "./routes/tv";
import { videoRouter } from "./routes/video";

export function createExpressApp() {
  const app = express();
  app.disable("x-powered-by");

  app.use(securityHeadersMiddleware);
  app.use(cors({ origin: true, credentials: true }));
  app.use(
    express.json({
      limit: "3mb",
      verify: (req, _res, buf) => {
        (req as any).rawBody = buf.toString("utf8");
      },
    })
  );
  app.use(cookieParser());
  app.use(requestContextMiddleware);
  app.use("/api", apiSecurityMiddleware);

  app.get("/api/health", (_req, res) => {
    res.json({
      success: true,
      service: "wyzflix-express",
      framework: "express",
      routesMigrated: 71,
      timestamp: new Date().toISOString(),
    });
  });

  app.use("/api/admin", adminRouter);
  app.use("/api/auth", authRouter);
  app.use("/api/devices", devicesRouter);
  app.use("/api/discord", discordRouter);
  app.use("/api/kingplus", kingplusRouter);
  app.use("/api/party", partyRouter);
  app.use("/api/payments", paymentsRouter);
  app.use("/api/playback", playbackRouter);
  app.use("/api/profiles", profilesRouter);
  app.use("/api/progress", progressRouter);
  app.use("/api/tv", tvRouter);
  app.use("/api/video", videoRouter);
  app.use("/api", catalogRouter);
  app.use("/api", mediaRouter);

  app.use("/api", (_req, res) => {
    res.status(404).json({ success: false, error: "Rota da API não encontrada" });
  });

  const clientDistDir = path.resolve(process.cwd(), "dist", "client");
  if (fs.existsSync(clientDistDir)) {
    app.use(express.static(clientDistDir));
    app.use((req, res, next) => {
      if (req.method !== "GET" && req.method !== "HEAD") return next();
      return res.sendFile(path.join(clientDistDir, "index.html"));
    });
  }

  return app;
}
