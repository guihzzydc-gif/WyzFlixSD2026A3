import { isValidPassword } from "@/lib/password-policy";
import { consumeRateLimit } from "@/lib/rate-limit";
import { AppResponse as NextResponse } from "@/server/lib/http-response";
import { getDb } from "@/lib/db";
import bcrypt from "bcryptjs";
import { createSession } from "@/lib/auth";


export async function POST(request: Request) {
  try {
    const ip =
      request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
      request.headers.get("x-real-ip") ||
      "unknown";

    if (!await consumeRateLimit(`login:ip:${ip}`, 30)) {
      return NextResponse.json(
        { error: "Muitas tentativas de login. Aguarde 15 minutos e tente novamente." },
        { status: 429 }
      );
    }

    const body = await request.json().catch(() => ({}));
    const { email, password } = body;

    if (typeof email !== "string" || typeof password !== "string") {
      return NextResponse.json({ error: "E-mail e senha inválidos." }, { status: 400 });
    }

    const cleanEmail = email.trim().toLowerCase();
    const cleanPassword = password;

    if (!cleanEmail || cleanEmail.length > 255 || !cleanPassword) {
      return NextResponse.json({ error: "E-mail e senha são obrigatórios." }, { status: 400 });
    }

    // Rate limit adicional por e-mail para prevenir ataques distribuídos contra a mesma conta
    if (!await consumeRateLimit(`login:email:${cleanEmail}`, 10)) {
      return NextResponse.json(
        { error: "Muitas tentativas para esta conta. Aguarde 15 minutos." },
        { status: 429 }
      );
    }

    // Previne DoS de CPU no bcrypt
    if (Buffer.byteLength(cleanPassword, "utf8") > 72) {
      return NextResponse.json({ error: "Credenciais inválidas." }, { status: 401 });
    }

    const db = await getDb();
    const usersCollection = db.collection("users");

    // Verificar usuário (busca exata e case-insensitive protegida)
    const escapedEmail = cleanEmail.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const user = await usersCollection.findOne({
      $or: [
        { email: cleanEmail },
        { email: { $regex: new RegExp(`^${escapedEmail}$`, "i") } }
      ]
    });

    if (!user || typeof user["password"] !== "string") {
      return NextResponse.json({ error: "Credenciais inválidas" }, { status: 401 });
    }

    // Verificar senha
    const isMatch = await bcrypt.compare(cleanPassword, user["password"]);
    if (!isMatch) {
      return NextResponse.json({ error: "Credenciais inválidas" }, { status: 401 });
    }

    // Verificar se a conta está suspensa
    if (user["isSuspended"]) {
      return NextResponse.json(
        { error: "Esta conta foi suspensa pela administração. Entre em contato com o suporte." },
        { status: 403 }
      );
    }

    // Log the user in
    await createSession(user._id.toString(), user["email"], user["name"]);

    return NextResponse.json({ success: true, message: "Login realizado com sucesso" });
  } catch (error: any) {
    console.error("Login error:", error);
    return NextResponse.json({ error: "Erro interno do servidor" }, { status: 500 });
  }
}
