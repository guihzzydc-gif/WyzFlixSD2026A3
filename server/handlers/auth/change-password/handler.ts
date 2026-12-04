import { isValidPassword } from "@/lib/password-policy";
import { AppResponse as NextResponse } from "@/server/lib/http-response";
import { getSession } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { ObjectId } from "mongodb";
import bcrypt from "bcryptjs";
import { getSelectedProfileId } from "@/lib/profile-security";

export async function POST(request: Request) {
  try {
    const session = await getSession();
    if (!session || !session.id || !ObjectId.isValid(session.id)) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    try {
      if (!await getSelectedProfileId(session.id)) return NextResponse.json({ error: "Selecione e desbloqueie um perfil." }, { status: 403 });
    } catch (error) {
      if (!(error instanceof Error) || error.message !== "PROFILE_LOCKED") throw error;
      return NextResponse.json({ error: "Desbloqueie o perfil para continuar.", requiresPin: true }, { status: 403 });
    }
    const body = await request.json().catch(() => ({}));
    const { currentPassword, newPassword } = body;

    if (
      typeof currentPassword !== "string" ||
      typeof newPassword !== "string" ||
      !currentPassword.trim() ||
      !newPassword.trim()
    ) {
      return NextResponse.json({ error: "Preencha todos os campos corretamente." }, { status: 400 });
    }

    const cleanNewPassword = newPassword;
    if (!isValidPassword(cleanNewPassword)) {
      return NextResponse.json(
        { error: "A nova senha deve conter pelo menos 8 caracteres e no maximo 72 bytes UTF-8." },
        { status: 400 }
      );
    }

    const db = await getDb();
    const userDoc = await db.collection("users").findOne({ _id: new ObjectId(session.id) });
    if (!userDoc) {
      return NextResponse.json({ error: "Usuário não encontrado." }, { status: 404 });
    }

    const isMatch = await bcrypt.compare(currentPassword, userDoc["password"]);
    if (!isMatch) {
      return NextResponse.json({ error: "Senha atual incorreta." }, { status: 400 });
    }

    const hashedPassword = await bcrypt.hash(cleanNewPassword, 10);
    await db.collection("users").updateOne(
      { _id: new ObjectId(session.id) },
      { $set: { password: hashedPassword, passwordChangedAt: new Date(), updatedAt: new Date() }, $inc: { sessionVersion: 1 } }
    );

    await db.collection("devices").updateMany({ userId: String(session.id) }, { $set: { revokedAt: new Date() } });
    return NextResponse.json({ success: true, message: "Senha alterada com sucesso." });
  } catch (error) {
    return NextResponse.json({ error: "Erro interno do servidor." }, { status: 500 });
  }
}
