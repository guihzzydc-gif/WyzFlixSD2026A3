import { AppResponse as NextResponse } from "@/server/lib/http-response";
import { cookies  } from "@/server/middleware/request-context";
import { createHmac, randomInt, timingSafeEqual } from "node:crypto";
import { getDb } from "@/lib/db";
import { jwtKey } from "@/lib/jwt-key";
import { createSession } from "@/lib/auth";
import { consumeRateLimit } from "@/lib/rate-limit";
import { ensureUserEmailIndex } from "@/lib/user-indexes";
import { sendSignupEmail } from "@/lib/email";
import { z } from "zod";

const challengeSchema = z.string().uuid();
const confirmationSchema = z.union([
  z.object({ code: z.string().regex(/^\d{6}$/) }).strict(),
  z.object({ action: z.literal("resend") }).strict(),
]);

export async function GET() {
  const challengeId = (await cookies()).get("wyz_signup")?.value;
  if (!challengeSchema.safeParse(challengeId).success) return NextResponse.json({ error: "Inicie seu cadastro novamente." }, { status: 400 });
  try {
    const db = await getDb();
    const challenge = await db.collection("signup_verifications").findOne({ challengeId, expiresAt: { $gt: new Date() } });
    if (!challenge) return NextResponse.json({ error: "Seu cadastro expirou. Comece novamente." }, { status: 400 });
    return NextResponse.json({ email: challenge["email"] });
  } catch {
    return NextResponse.json({ error: "Não foi possível carregar seu cadastro." }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const challengeId = (await cookies()).get("wyz_signup")?.value;
    if (!challengeSchema.safeParse(challengeId).success) return NextResponse.json({ error: "Inicie seu cadastro novamente." }, { status: 400 });
    const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
    if (!await consumeRateLimit(`signup:verify:${ip}`, 30)) {
      return NextResponse.json({ error: "Muitas tentativas. Aguarde para continuar." }, { status: 429 });
    }
    const parsed = confirmationSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return NextResponse.json({ error: "Informe o código de 6 dígitos ou solicite o reenvio." }, { status: 400 });
    const db = await getDb();
    const challenges = db.collection("signup_verifications");
    if ("action" in parsed.data) {
      const challenge = await challenges.findOne({ challengeId, expiresAt: { $gt: new Date() } });
      if (!challenge) return NextResponse.json({ error: "Seu cadastro expirou. Comece novamente." }, { status: 400 });
      if (challenge["resendAfter"] && new Date(challenge["resendAfter"]).getTime() > Date.now()) {
        return NextResponse.json({ error: "Aguarde 60 segundos antes de reenviar." }, { status: 429 });
      }
      if (!await consumeRateLimit(`signup:resend:${challenge["email"]}`, 1, 60000) ||
          !await consumeRateLimit(`signup:email:${challenge["email"]}`, 3)) {
        return NextResponse.json({ error: "Aguarde antes de solicitar outro código." }, { status: 429 });
      }
      const nextCode = randomInt(100000, 1000000).toString();
      const codeHash = createHmac("sha256", jwtKey).update(`${challengeId}:${nextCode}`).digest("hex");
      const updated = await challenges.updateOne({ _id: challenge._id, codeHash: challenge["codeHash"] }, {
        $set: { codeHash, attempts: 0, expiresAt: new Date(Date.now() + 15 * 60 * 1000), resendAfter: new Date(Date.now() + 60000) },
      });
      if (updated.modifiedCount !== 1) return NextResponse.json({ error: "Atualize a página para continuar." }, { status: 409 });
      const delivery = await sendSignupEmail({ to: challenge["email"], code: nextCode, userName: challenge["name"] });
      if (!delivery.success) return NextResponse.json({ error: "Não foi possível reenviar o código. Tente novamente em instantes." }, { status: 503 });
      return NextResponse.json({ success: true, message: "Enviamos um novo código. Confira também o spam." });
    }
    const { code } = parsed.data;
    const challenge = await challenges.findOneAndUpdate(
      { challengeId, expiresAt: { $gt: new Date() }, attempts: { $lt: 5 } },
      { $inc: { attempts: 1 } },
      { returnDocument: "after", includeResultMetadata: false }
    );
    const codeHash = createHmac("sha256", jwtKey).update(`${challengeId}:${code}`).digest("hex");
    if (!challenge || typeof challenge["codeHash"] !== "string" || !/^[a-f0-9]{64}$/.test(challenge["codeHash"]) ||
        !timingSafeEqual(Buffer.from(challenge["codeHash"], "hex"), Buffer.from(codeHash, "hex"))) {
      return NextResponse.json({ error: "Código inválido ou expirado. Confira os números ou solicite outro." }, { status: 400 });
    }
    await ensureUserEmailIndex();
    const consumed = await challenges.deleteOne({ _id: challenge._id, codeHash });
    if (consumed.deletedCount !== 1) return NextResponse.json({ error: "Este código já foi utilizado." }, { status: 400 });
    const result = await db.collection("users").insertOne({
      name: challenge["name"], email: challenge["email"], password: challenge["password"],
      emailVerifiedAt: new Date(), createdAt: new Date(), role: "user", isSuspended: false,
      profiles: [{
        id: crypto.randomUUID(), name: challenge["name"] || "Visitante",
        avatarUrl: "https://i.pinimg.com/736x/c0/27/be/c027bec07c2dc08b9df60921dfd539bd.jpg",
      }],
    });
    await createSession(result.insertedId.toString(), challenge["email"], challenge["name"]);
    const response = NextResponse.json({ success: true });
    response.cookies.set("wyz_signup", "", { path: "/api/auth/confirm-email", maxAge: 0 });
    return response;
  } catch (error: unknown) {
    if (typeof error === "object" && error !== null && "code" in error && error.code === 11000) {
      return NextResponse.json({ error: "Este e-mail já está cadastrado. Entre na sua conta." }, { status: 409 });
    }
    return NextResponse.json({ error: "Não foi possível confirmar seu e-mail." }, { status: 500 });
  }
}
