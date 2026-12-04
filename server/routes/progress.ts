// Importa o roteador do Express, Zod para validar dados, conexão MongoDB e helper de progresso
import { Router } from "express";
import { z } from "zod";
import { getDb } from "../../lib/db";
import { saveWatchProgressMongo, ensureWatchProgressIndexes } from "../../lib/playback-progress.mongo";
import { requireAuth } from "../middleware/auth";

// Todas as rotas de progresso exigem JWT válido (requireAuth preenche req.auth)
export const progressRouter = Router();
progressRouter.use(requireAuth);

// Schema Zod que valida os campos obrigatórios antes de gravar no banco
const saveSchema = z.object({
  streamId: z.union([z.string().min(1), z.number()]), // ID do filme ou episódio
  mediaType: z.enum(["movie", "series"]),             // Tipo de mídia
  title: z.string().trim().min(1).max(200),           // Título exibido no histórico
  currentTime: z.number().min(0),                     // Minuto/segundo atual assistido
  duration: z.number().min(0).optional(),             // Duração total do vídeo (opcional)
  profileId: z.string().optional(),                   // Perfil (se não vier, usa o ativo)
});

// GET /api/progress -> Lista histórico de reprodução na coleção "watch_progress"
progressRouter.get("/", async (req, res) => {
  try {
    // Garante que os índices únicos do MongoDB existam para buscas rápidas
    await ensureWatchProgressIndexes();
    // Pega o profileId da query (?profileId=...), do token/cookie ou usa "default"
    const profileId = String(req.query["profileId"] || req.auth!.profileId || "default");
    // Abre conexão com o MongoDB (pool em lib/db.ts)
    const db = await getDb();
    // Busca os últimos 50 itens assistidos desse usuário/perfil, do mais recente ao mais antigo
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
  // Valida o JSON enviado no corpo da requisição
  const parsed = saveSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ success: false, error: "Dados de progresso inválidos" });
  }

  try {
    const profileId = parsed.data.profileId || req.auth!.profileId || "default";
    // saveWatchProgressMongo faz upsert (cria se não existir, atualiza se já existir)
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
    // Aceita streamId via query (?streamId=...) ou via corpo JSON
    const streamId = String(req.query["streamId"] || req.body?.streamId || "");
    const profileId = String(req.query["profileId"] || req.auth!.profileId || "default");
    if (!streamId) {
      return res.status(400).json({ success: false, error: "streamId é obrigatório" });
    }
    const db = await getDb();
    // Deleta apenas o registro pertencente ao usuário autenticado (isolamento por userId)
    await db.collection("watch_progress").deleteOne({ userId: req.auth!.userId, profileId, streamId });
    return res.json({ success: true, message: "Progresso removido" });
  } catch {
    return res.status(500).json({ success: false, error: "Erro ao remover progresso" });
  }
});
