import { AppResponse as NextResponse } from "@/server/lib/http-response";
import { randomInt, randomUUID, createHmac } from "node:crypto";
import bcrypt from "bcryptjs";
import { getDb } from "@/lib/db";
import { jwtKey } from "@/lib/jwt-key";
import { isValidPassword } from "@/lib/password-policy";
import { consumeRateLimit } from "@/lib/rate-limit";
import { sendSignupEmail } from "@/lib/email";
import { z } from "zod";

const signupSchema = z.object({
  name: z.string().trim().max(50).optional().default(""),
  email: z.string().trim().toLowerCase().max(255).email(),
  password: z.string().refine(isValidPassword),
}).strict();

export async function POST(request: Request) {
  try {
    const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
    if (!await consumeRateLimit(`signup:${ip}`, 5)) {
      return NextResponse.json({ error: "Muitas tentativas. Aguarde antes de tentar novamente." }, { status: 429 });
    }
    const parsed = signupSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) {
      return NextResponse.json({ error: "Informe nome, e-mail válido e senha com pelo menos 8 caracteres e no máximo 72 bytes UTF-8." }, { status: 400 });
    }
    const { name: cleanName, email: cleanEmail, password } = parsed.data;
    const db = await getDb();
    const escapedEmail = cleanEmail.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    if (await db.collection("users").findOne({ email: { $regex: new RegExp(`^${escapedEmail}$`, "i") } })) {
      return NextResponse.json({ error: "Este e-mail já está cadastrado." }, { status: 409 });
    }
    if (!await consumeRateLimit(`signup:email:${cleanEmail}`, 3)) {
      return NextResponse.json({ error: "Aguarde antes de solicitar outro código." }, { status: 429 });
    }
    const challenges = db.collection("signup_verifications");
    await challenges.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 });
    const code = randomInt(100000, 1000000).toString();
    const challengeId = randomUUID();
    await challenges.insertOne({
      challengeId,
      email: cleanEmail,
      name: cleanName,
      password: await bcrypt.hash(password, 10),
      codeHash: createHmac("sha256", jwtKey).update(`${challengeId}:${code}`).digest("hex"),
      attempts: 0,
      resendAfter: new Date(Date.now() + 60000),
      expiresAt: new Date(Date.now() + 15 * 60 * 1000),
    });
    const delivery = await sendSignupEmail({ to: cleanEmail, code, userName: cleanName });
    if (!delivery.success) {
      await challenges.deleteOne({ challengeId });
      return NextResponse.json({ error: "Não foi possível enviar o e-mail. Tente novamente em instantes." }, { status: 503 });
    }
    const response = NextResponse.json({ requiresVerification: true });
    response.cookies.set("wyz_signup", challengeId, {
      httpOnly: true,
      secure: process.env["NODE_ENV"] === "production",
      sameSite: "lax",
      path: "/api/auth/confirm-email",
      maxAge: 60 * 60,
    });
    return response;
  } catch {
    return NextResponse.json({ error: "Não foi possível iniciar seu cadastro." }, { status: 500 });
  }
}
