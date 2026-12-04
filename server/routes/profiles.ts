import { Router } from "express";
import { ObjectId } from "mongodb";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { getDb } from "../../lib/db";
import { hasProfilePin } from "../../lib/profile-security";
import { requireAuth } from "../middleware/auth";

// Todas as rotas de perfis exigem JWT válido (requireAuth)
export const profilesRouter = Router();
profilesRouter.use(requireAuth);

// Schema Zod para validar criação de perfil (nome obrigatório, avatar opcional)
const createProfileSchema = z.object({
  name: z.string().trim().min(1).max(32),
  avatarUrl: z.string().trim().max(500).nullable().optional(),
}).strict();

// Schema Zod para validar edição parcial de perfil
const updateProfileSchema = z.object({
  name: z.string().trim().min(1).max(32).optional(),
  avatarUrl: z.string().trim().max(500).nullable().optional(),
}).strict();

// GET /api/profiles -> Lista os perfis do usuário (array profiles em "users")
profilesRouter.get("/", (req, res) => {
  // req.auth.userDoc já foi carregado do MongoDB pelo middleware requireAuth
  const rawProfiles = req.auth!.userDoc["profiles"] || [];
  // Mapeia removendo o hash do PIN e expondo apenas se o perfil tem PIN (hasPin)
  const profiles = rawProfiles.map((p: any) => ({
    id: p.id,
    name: p.name,
    avatarUrl: p.avatarUrl || null,
    hasPin: hasProfilePin(p),
  }));

  return res.json({
    success: true,
    data: profiles,
    activeProfileId: req.auth!.profileId,
  });
});

// POST /api/profiles -> Adiciona um novo perfil no array "profiles" do usuário em "users"
profilesRouter.post("/", async (req, res) => {
  const parsed = createProfileSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ success: false, error: "Dados de perfil inválidos" });
  }

  try {
    const newProfile = {
      id: randomUUID(),
      name: parsed.data.name,
      avatarUrl: parsed.data.avatarUrl ?? null,
    };
    const db = await getDb();
    await db.collection("users").updateOne(
      { _id: new ObjectId(req.auth!.userId) },
      { $push: { profiles: newProfile } as any, $set: { updatedAt: new Date() } }
    );
    return res.status(201).json({ success: true, data: newProfile });
  } catch {
    return res.status(500).json({ success: false, error: "Erro ao criar perfil" });
  }
});

// PATCH /api/profiles/:profileId -> Atualiza nome ou avatar de um perfil em "users"
profilesRouter.patch("/:profileId", async (req, res) => {
  const parsed = updateProfileSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ success: false, error: "Dados de atualização inválidos" });
  }

  try {
    const { profileId } = req.params;
    const setFields: Record<string, any> = { updatedAt: new Date() };
    if (parsed.data.name !== undefined) setFields["profiles.$.name"] = parsed.data.name;
    if (parsed.data.avatarUrl !== undefined) setFields["profiles.$.avatarUrl"] = parsed.data.avatarUrl;

    const db = await getDb();
    const result = await db.collection("users").updateOne(
      { _id: new ObjectId(req.auth!.userId), "profiles.id": profileId },
      { $set: setFields }
    );
    if (result.matchedCount === 0) {
      return res.status(404).json({ success: false, error: "Perfil não encontrado" });
    }
    return res.json({ success: true, message: "Perfil atualizado com sucesso" });
  } catch {
    return res.status(500).json({ success: false, error: "Erro ao atualizar perfil" });
  }
});

// DELETE /api/profiles/:profileId -> Remove um perfil do array "profiles" em "users"
profilesRouter.delete("/:profileId", async (req, res) => {
  try {
    const { profileId } = req.params;
    const db = await getDb();
    const result = await db.collection("users").updateOne(
      { _id: new ObjectId(req.auth!.userId) },
      { $pull: { profiles: { id: profileId } } as any, $set: { updatedAt: new Date() } }
    );
    if (result.modifiedCount === 0) {
      return res.status(404).json({ success: false, error: "Perfil não encontrado" });
    }
    return res.json({ success: true, message: "Perfil removido com sucesso" });
  } catch {
    return res.status(500).json({ success: false, error: "Erro ao remover perfil" });
  }
});

