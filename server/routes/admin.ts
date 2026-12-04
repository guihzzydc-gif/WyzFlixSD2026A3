import { Router } from "express";
import bcrypt from "bcryptjs";
import { ObjectId } from "mongodb";
import { z } from "zod";
import { getDb } from "../../lib/db";
import { isValidPassword } from "../../lib/password-policy";
import { ensureUserEmailIndex } from "../../lib/user-indexes";
import { requireAdmin, requireAuth } from "../middleware/auth";

// Rotas administrativas na coleção "users" (exigem JWT válido + permissão requireAdmin)
export const adminRouter = Router();
adminRouter.use(requireAuth, requireAdmin);

const updateUserSchema = z.object({
  name: z.string().trim().min(1).max(100).optional(),
  email: z.string().trim().toLowerCase().max(255).email().optional(),
  password: z.string().refine(isValidPassword).optional(),
  role: z.enum(["admin", "user"]).optional(),
}).strict();

// GET /api/admin/users -> Lista usuários cadastrados (sem expor o hash da senha)
adminRouter.get("/users", async (_req, res) => {
  try {
    const db = await getDb();
    // projection: { password: 0 } garante que o hash da senha nunca seja enviado na resposta JSON
    const users = await db
      .collection("users")
      .find({}, { projection: { password: 0 } })
      .sort({ createdAt: -1 })
      .limit(100)
      .toArray();
    return res.json({ success: true, data: users });
  } catch {
    return res.status(500).json({ success: false, error: "Erro ao listar usuários" });
  }
});

// PATCH /api/admin/users/:id -> Atualiza nome, e-mail, senha (bcrypt) ou cargo em "users"
adminRouter.patch("/users/:id", async (req, res) => {
  const { id } = req.params;
  if (!id || !ObjectId.isValid(id)) {
    return res.status(400).json({ success: false, error: "ID de usuário inválido" });
  }

  const parsed = updateUserSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ success: false, error: "Dados de atualização inválidos" });
  }

  try {
    const db = await getDb();
    const updateFields: Record<string, any> = { updatedAt: new Date() };
    if (parsed.data.name !== undefined) updateFields["name"] = parsed.data.name;
    if (parsed.data.role !== undefined) updateFields["role"] = parsed.data.role;
    if (parsed.data.email !== undefined) {
      await ensureUserEmailIndex();
      const existing = await db.collection("users").findOne({ email: parsed.data.email, _id: { $ne: new ObjectId(id) } });
      if (existing) {
        return res.status(400).json({ success: false, error: "Este e-mail já está em uso" });
      }
      updateFields["email"] = parsed.data.email;
    }
    // Se o admin informou nova senha, gera novo hash bcryptjs e marca passwordChangedAt
    if (parsed.data.password !== undefined) {
      updateFields["password"] = await bcrypt.hash(parsed.data.password, 10);
      updateFields["passwordChangedAt"] = new Date();
    }

    // Atualiza o documento do usuário na coleção "users"
    const result = await db.collection("users").updateOne({ _id: new ObjectId(id) }, { $set: updateFields });
    if (result.matchedCount === 0) {
      return res.status(404).json({ success: false, error: "Usuário não encontrado" });
    }
    return res.json({ success: true, message: "Usuário atualizado com sucesso" });
  } catch {
    return res.status(500).json({ success: false, error: "Erro ao atualizar usuário" });
  }
});

// DELETE /api/admin/users/:id -> Remove a conta do usuário da coleção "users"
adminRouter.delete("/users/:id", async (req, res) => {
  const { id } = req.params;
  if (!id || !ObjectId.isValid(id)) {
    return res.status(400).json({ success: false, error: "ID de usuário inválido" });
  }

  try {
    const db = await getDb();
    const result = await db.collection("users").deleteOne({ _id: new ObjectId(id) });
    if (result.deletedCount === 0) {
      return res.status(404).json({ success: false, error: "Usuário não encontrado" });
    }
    return res.json({ success: true, message: "Usuário removido com sucesso" });
  } catch {
    return res.status(500).json({ success: false, error: "Erro ao remover usuário" });
  }
});

