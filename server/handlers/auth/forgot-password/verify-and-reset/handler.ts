import { isValidPassword } from "@/lib/password-policy";
import { jwtKey } from "@/lib/jwt-key";
import { createHmac } from "node:crypto";
import { AppResponse as NextResponse } from "@/server/lib/http-response";
import { getDb } from "@/lib/db";
import bcrypt from "bcryptjs";

export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => ({}));
    const { email, code, newPassword } = body;

    if (!email || !code || !newPassword) {
      return NextResponse.json(
        { error: "E-mail, código de verificação e nova senha são obrigatórios." },
        { status: 400 }
      );
    }

    if (typeof email !== "string" || typeof newPassword !== "string" || (typeof code !== "string" && typeof code !== "number")) {
      return NextResponse.json(
        { error: "Parâmetros inválidos." },
        { status: 400 }
      );
    }

    const cleanEmail = email.trim().toLowerCase();
    const cleanCode = String(code).trim();

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail) || cleanEmail.length > 255) {
      return NextResponse.json({ error: "Formato de e-mail inválido." }, { status: 400 });
    }

    if (!isValidPassword(newPassword)) {
      return NextResponse.json(
        { error: "A nova senha deve conter pelo menos 8 caracteres e no maximo 72 bytes UTF-8." },
        { status: 400 }
      );
    }

    if (newPassword.length > 128) {
      return NextResponse.json(
        { error: "A nova senha não pode exceder 128 caracteres." },
        { status: 400 }
      );
    }

    const db = await getDb();
    const resetsCollection = db.collection("password_resets");
    const usersCollection = db.collection("users");

    if (!/^\d{6}$/.test(cleanCode)) {
      return NextResponse.json({ error: "Codigo invalido ou expirado." }, { status: 400 });
    }
    // Reserve an attempt atomically, including successful submissions.
    const resetRecord = await resetsCollection.findOneAndUpdate(
      { email: cleanEmail, expiresAt: { $gt: new Date() }, attempts: { $lt: 5 } },
      { $inc: { attempts: 1 } },
      { returnDocument: "after", includeResultMetadata: false }
    );
    const codeHash = createHmac("sha256", jwtKey).update(cleanCode).digest("hex");
    if (!resetRecord || resetRecord["codeHash"] !== codeHash) {
      return NextResponse.json({ error: "Codigo invalido ou expirado." }, { status: 400 });
    }
    // A code can authorize only one password update, even under concurrent requests.
    const consumed = await resetsCollection.deleteOne({ _id: resetRecord._id, codeHash });
    if (consumed.deletedCount !== 1) {
      return NextResponse.json({ error: "Codigo invalido ou expirado." }, { status: 400 });
    }

    // Hash da nova senha
    const hashedPassword = await bcrypt.hash(newPassword, 10);

    // Atualizar senha do usuário
    const updateResult = await usersCollection.updateOne(
      {
        $or: [
          { email: cleanEmail },
          { email: { $regex: new RegExp(`^${cleanEmail.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i') } }
        ]
      },
      {
        $inc: { sessionVersion: 1 },
        $set: {
          password: hashedPassword, passwordChangedAt: new Date(),
          updatedAt: new Date(),
        }
      }
    );

    if (updateResult.matchedCount === 0) {
      return NextResponse.json(
        { error: "Usuário não encontrado para atualizar a senha." },
        { status: 404 }
      );
    }

    await db.collection("devices").updateMany({ userId: String((await usersCollection.findOne({ email: cleanEmail }))?._id) }, { $set: { revokedAt: new Date() } });

    // Excluir código utilizado


    const maskedEmail = cleanEmail.replace(/(.{2}).+(@.+)/, "$1***$2");
    console.log(`[WyzFlix Auth] ✅ Senha redefinida com sucesso para ${maskedEmail}`);

    return NextResponse.json({
      success: true,
      message: "Sua senha foi redefinida com sucesso! Agora você pode entrar com a nova senha.",
    });
  } catch (error: any) {
    console.error("[Forgot Password Reset Error]:", error);
    return NextResponse.json(
      { error: "Erro interno ao redefinir a senha." },
      { status: 500 }
    );
  }
}
