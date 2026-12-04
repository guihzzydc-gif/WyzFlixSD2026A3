import { hasProfilePin } from "@/lib/profile-security";
import { AppResponse as NextResponse } from "@/server/lib/http-response";
import { getApiAuth } from "@/lib/api-auth";
import { getDb } from "@/lib/db";
import { ObjectId } from "mongodb";

export async function GET(request: Request) {
  const auth = await getApiAuth(request, { allowLockedProfile: true });
  if (!auth) {
    return NextResponse.json(
      { success: false, error: "Não autorizado" },
      { status: 401 }
    );
  }

  try {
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
    const profiles = rawProfiles.map((p: any) => ({
      id: p.id,
      name: p.name,
      avatarUrl: p.avatarUrl || null,
      hasPin: hasProfilePin(p),
    }));

    return NextResponse.json({
      success: true,
      data: profiles,
      activeProfileId: auth.profileId || null,
    });
  } catch (error: unknown) {
    const message = "Erro interno";
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}
