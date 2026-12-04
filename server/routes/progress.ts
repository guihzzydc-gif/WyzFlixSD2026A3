import { Router } from "express";
import { z } from "zod";
import { getDb } from "../../lib/db";
import { saveWatchProgressMongo, ensureWatchProgressIndexes } from "../../lib/playback-progress.mongo";
import { requireAuth } from "../middleware/auth";

// Todas as rotas de progresso exigem JWT válido (requireAuth)
export const progressRouter = Router();
progressRouter.use(requireAuth);

const saveSchema = z.object({
  streamId: z.union([z.string().min(1), z.number()]),
  mediaType: z.enum(["movie", "series"]),
  title: z.string().trim().min(1).max(200),
  currentTime: z.number().min(0),
  duration: z.number().min(0).optional(),
  profileId: z.string().optional(),
});

// GET /api/progress -> Lista histórico de reprodução na coleção "watch_progress"
progressRouter.get("/", async (req, res) => {
  try {
    await ensureWatchProgressIndexes();
    const profileId = String(req.query["profileId"] || req.auth!.profileId || "default");
    const db = await getDb();
    const items = await db
      .collection("watch_progress")
      .find({ userId: req.auth!.userId, profileId })
      .sort({ updatedAt: -1 })
      .limit(50)
      .toArray();
    return res.json({ success: true, data: items });
  } catch {
    return res.status(500).json({ success: false, error: "Erro ao buscar progresso" });
  }
});

// POST /api/progress -> Salva ou atualiza (upsert) o tempo assistido em "watch_progress"
progressRouter.post("/", async (req, res) => {
  const parsed = saveSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ success: false, error: "Dados de progresso inválidos" });
  }

  try {
    const profileId = parsed.data.profileId || req.auth!.profileId || "default";
    const result = await saveWatchProgressMongo({
      userId: req.auth!.userId,
      profileId,
      streamId: parsed.data.streamId,
      mediaType: parsed.data.mediaType,
      title: parsed.data.title,
      currentTime: parsed.data.currentTime,
      duration: parsed.data.duration,
    });
    return res.json({ success: true, data: result });
  } catch {
    return res.status(500).json({ success: false, error: "Erro ao salvar progresso" });
  }
});

// DELETE /api/progress -> Remove um item do histórico na coleção "watch_progress"
progressRouter.delete("/", async (req, res) => {
  try {
    const streamId = String(req.query["streamId"] || req.body?.streamId || "");
    const profileId = String(req.query["profileId"] || req.auth!.profileId || "default");
    if (!streamId) {
      return res.status(400).json({ success: false, error: "streamId é obrigatório" });
    }
    const db = await getDb();
    await db.collection("watch_progress").deleteOne({ userId: req.auth!.userId, profileId, streamId });
    return res.json({ success: true, message: "Progresso removido" });
  } catch {
    return res.status(500).json({ success: false, error: "Erro ao remover progresso" });
  }
});
