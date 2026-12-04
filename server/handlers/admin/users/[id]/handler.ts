import { isValidPassword } from "@/lib/password-policy";
import { ensureUserEmailIndex } from "@/lib/user-indexes";
import { AppResponse as NextResponse } from "@/server/lib/http-response";
import { getSession } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { ObjectId } from "mongodb";
import { isUserDev } from "@/lib/subscription";
import bcrypt from "bcryptjs";

async function getAuthenticatedDev() {
  const session = await getSession();
  if (!session || !session.id || !ObjectId.isValid(session.id)) return null;

  const db = await getDb();
  const userDoc = await db.collection("users").findOne({ _id: new ObjectId(session.id) });
  if (!userDoc || !isUserDev(userDoc)) {
    return null;
  }
  return { session, userDoc, db };
}

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await getAuthenticatedDev();
    if (!auth) {
      return NextResponse.json({ error: "Acesso restrito a desenvolvedores" }, { status: 403 });
    }

    const { id } = await params;
    if (!id || !ObjectId.isValid(id)) {
      return NextResponse.json({ error: "ID de usuário inválido" }, { status: 400 });
    }

    const { name, email, password, role } = await request.json();
    const updateFields: any = { updatedAt: new Date() };

    if ((name !== undefined && typeof name !== "string") || (email !== undefined && typeof email !== "string") || (password !== undefined && typeof password !== "string")) return NextResponse.json({ error: "Invalid fields" }, { status: 400 });
    if (name !== undefined) updateFields.name = name.trim().slice(0, 100);
    if (email !== undefined) {
      await ensureUserEmailIndex();
      const cleanEmail = email.trim().toLowerCase();
      const existing = await auth.db.collection("users").findOne({
        email: cleanEmail,
        _id: { $ne: new ObjectId(id) },
      });
      if (existing) {
        return NextResponse.json({ error: "Este e-mail já está em uso por outra conta" }, { status: 400 });
      }
      updateFields.email = cleanEmail;
    }
    if (password) {
      if (!isValidPassword(password)) return NextResponse.json({ error: "Senha: minimo 8 caracteres, maximo 72 bytes UTF-8." }, { status: 400 });
      updateFields.password = await bcrypt.hash(password, 10);
      updateFields.passwordChangedAt = new Date();
    }
    if (role !== undefined) {
      updateFields.role = role === "admin" ? "admin" : "user";
    }

    const result = await auth.db.collection("users").updateOne(
      { _id: new ObjectId(id) },
      { $set: updateFields, ...(password ? { $inc: { sessionVersion: 1 } } : {}) }
    );

    if (result.matchedCount === 0) {
      return NextResponse.json({ error: "Usuário não encontrado" }, { status: 404 });
    }

    if (password) await auth.db.collection("devices").updateMany({ userId: id }, { $set: { revokedAt: new Date() } });
    return NextResponse.json({ success: true, message: "Conta atualizada com sucesso" });
  } catch (error: any) {
    if (error?.code === 11000) return NextResponse.json({ error: "E-mail ja cadastrado." }, { status: 409 });
    console.error("[Admin Update User error]:", error);
    return NextResponse.json({ error: "Erro interno do servidor" }, { status: 500 });
  }
}

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await getAuthenticatedDev();
    if (!auth) {
      return NextResponse.json({ error: "Acesso restrito a desenvolvedores" }, { status: 403 });
    }

    const { id } = await params;
    if (!id || !ObjectId.isValid(id)) {
      return NextResponse.json({ error: "ID de usuário inválido" }, { status: 400 });
    }

    // Impedir que o desenvolvedor delete a própria conta por engano
    if (auth.session.id === id) {
      return NextResponse.json(
        { error: "Você não pode deletar sua própria conta de desenvolvedor" },
        { status: 400 }
      );
    }

    const targetUser = await auth.db.collection("users").findOne({ _id: new ObjectId(id) });
    if (!targetUser) {
      return NextResponse.json({ error: "Usuário não encontrado" }, { status: 404 });
    }

    // Deletar usuário, histórico de watchlist, pagamentos e faturas associadas
    await auth.db.collection("users").deleteOne({ _id: new ObjectId(id) });
    await auth.db.collection("watchlist").deleteMany({ userId: new ObjectId(id) });
    await auth.db.collection("watch_history").deleteMany({ userId: new ObjectId(id) });
    await auth.db.collection("invoices").deleteMany({ userId: new ObjectId(id) });
    await auth.db.collection("payments").deleteMany({ userId: new ObjectId(id) });

    return NextResponse.json({ success: true, message: "Conta e dados excluídos com sucesso" });
  } catch (error: any) {
    console.error("[Admin Delete User error]:", error);
    return NextResponse.json({ error: "Erro interno do servidor" }, { status: 500 });
  }
}
