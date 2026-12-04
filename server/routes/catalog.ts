import { Router } from "express";
import { z } from "zod";
import { loadCatalog } from "../../lib/catalog";
import { AVAILABLE_PLANS } from "../../lib/plans";
import { requireAuth } from "../middleware/auth";

export const catalogRouter = Router();

const querySchema = z.object({
  type: z.enum(["movies", "series", "anime", "all"]).default("movies"),
});

// GET /api/catalog -> Retorna filmes/séries/animes via KingPlus com cache de 15 min (exige JWT)
catalogRouter.get("/catalog", requireAuth, async (req, res) => {
  const parsed = querySchema.safeParse(req.query);
  if (!parsed.success) {
    return res.status(400).json({ success: false, error: "Tipo de catálogo inválido" });
  }

  try {
    const data = await loadCatalog(parsed.data.type);
    return res.json(data);
  } catch {
    return res.status(503).json({ success: false, error: "Não foi possível carregar o catálogo" });
  }
});

// GET /api/plans -> Retorna os planos e preços disponíveis (lib/plans.ts)
catalogRouter.get("/plans", (_req, res) => {
  return res.json({ success: true, data: AVAILABLE_PLANS });
});

