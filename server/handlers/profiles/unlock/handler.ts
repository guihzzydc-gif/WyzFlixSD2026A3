import { hasProfilePin, checkProfilePin, migrateProfilePin, setProfileCookies, createProfileProof } from "@/lib/profile-security";
import { consumeRateLimit } from "@/lib/rate-limit";
import { AppResponse as NextResponse } from "@/server/lib/http-response";
import { getApiAuth } from "@/lib/api-auth";
import { getDb } from "@/lib/db";
import { ObjectId } from "mongodb";
import { cookies  } from "@/server/middleware/request-context";
import { z } from "zod";

const unlockSchema = z.object({
  profileId: z.string().min(1, "profileId é obrigatório"),
  pin: z.string().optional(),
});

export async function POST(request: Request) {
  const auth = await getApiAuth(request, { allowLockedProfile: true });
  if (!auth) {
    return NextResponse.json(
      { success: false, error: "Não autorizado" },
      { status: 401 }
    );
  }

  try {
    const body = await request.json();
    const validated = unlockSchema.parse(body);

    const db = await getDb();
    let userDoc: any = null;
    if (ObjectId.isValid(auth.userId)) {
      userDoc = await db.collection("users").findOne({ _id: new ObjectId(auth.userId) });
    }
    if (!userDoc) {
      userDoc = await db.collection("users").findOne({ id: auth.userId });
    }

    if (!userDoc) {
      return NextResponse.json(
        { success: false, error: "Usuário não encontrado" },
        { status: 404 }
      );
    }

    const rawProfiles = userDoc["profiles"] || [];
    const profile = rawProfiles.find((p: any) => p.id === validated.profileId);

    if (!profile) {
      return NextResponse.json(
        { success: false, error: "Perfil não encontrado" },
        { status: 404 }
      );
    }

    if (hasProfilePin(profile)) {
      if (!await consumeRateLimit("pin:" + auth.userId, 10, 5 * 60 * 1000)) return NextResponse.json({ error: "Muitas tentativas de PIN." }, { status: 429 });
      if (!await checkProfilePin(profile, validated.pin)) return NextResponse.json({ error: "PIN incorreto.", requiresPin: true }, { status: 403 });
      await migrateProfilePin(auth.userId, profile, validated.pin as string);
    }
    if (auth.authType === "cookie") await setProfileCookies(auth.userId, profile);
    const profileProof = await createProfileProof(auth.userId, profile);

    return NextResponse.json({
      success: true,
      profileProof,
      data: {
        profileId: profile.id,
        name: profile.name,
        avatarUrl: profile.avatarUrl || null,
      },
    });
  } catch (error: unknown) {
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { success: false, error: "Dados inválidos", details: error.errors },
        { status: 400 }
      );
    }
    const message = "Erro ao desbloquear perfil";
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}
