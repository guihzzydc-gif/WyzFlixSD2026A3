import { jwtKey } from "@/lib/jwt-key";
import { consumeRateLimit } from "@/lib/rate-limit";
import { randomInt, createHmac } from "node:crypto";
import { AppResponse as NextResponse } from "@/server/lib/http-response";
import { getDb } from "@/lib/db";
import { sendPasswordResetEmail } from "@/lib/email";


export async function POST(request: Request) {
  try {
    const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
               request.headers.get("x-real-ip") || "unknown";

    if (!await consumeRateLimit(`reset:ip:${ip}`, 3)) {
      return NextResponse.json(
        { error: "Muitas tentativas. Aguarde 15 minutos." },
        { status: 429 }
      );
    }

    const { email } = await request.json();

    if (!email || typeof email !== "string" || !email.trim()) {
      return NextResponse.json({ error: "Informe um e-mail válido." }, { status: 400 });
    }

    const cleanEmail = email.trim().toLowerCase();

    if (cleanEmail.length > 255 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      return NextResponse.json({ error: "Formato de e-mail inválido." }, { status: 400 });
    }

    if (!await consumeRateLimit(`reset:email:${cleanEmail}`, 3)) return NextResponse.json({ success: true });
    const db = await getDb();
    const usersCollection = db.collection("users");

    const user = await usersCollection.findOne({
      $or: [
        { email: cleanEmail },
        { email: { $regex: new RegExp(`^${cleanEmail.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i') } }
      ]
    });

    // Não revela se o e-mail existe ou não — previne enumeração de usuários.
    const genericSuccessResponse = NextResponse.json({
      success: true,
      message: "Se este e-mail estiver cadastrado, você receberá um código de verificação em breve.",
    });

    if (!user) {
      return genericSuccessResponse;
    }

    const verificationCode = randomInt(100000, 1000000).toString();
    const expiresAt = new Date(Date.now() + 15 * 60 * 1000);

    const resetsCollection = db.collection("password_resets");

    await resetsCollection.updateOne(
      { email: cleanEmail },
      {
        $unset: { code: "" },
        $set: {
          email: cleanEmail,
          codeHash: createHmac("sha256", jwtKey).update(verificationCode).digest("hex"),
          expiresAt,
          attempts: 0,
          updatedAt: new Date(),
        },
      },
      { upsert: true }
    );

    sendPasswordResetEmail({
      to: cleanEmail,
      code: verificationCode,
      userName: user["name"] || "Usuário",
    }).catch((err) => {
      console.error("[Forgot Password Email Async Error]:", err);
    });

    return genericSuccessResponse;
  } catch (error: any) {
    console.error("[Forgot Password Send-Code Error]:", error);
    return NextResponse.json(
      { error: "Erro ao processar solicitação de recuperação de senha." },
      { status: 500 }
    );
  }
}
