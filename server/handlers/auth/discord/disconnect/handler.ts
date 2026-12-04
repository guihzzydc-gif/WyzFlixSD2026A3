import { AppResponse as NextResponse } from "@/server/lib/http-response";
import { getSession } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { ObjectId } from "mongodb";
import { getSelectedProfileId } from "@/lib/profile-security";

export async function POST() {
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
    const db = await getDb();

    await db.collection("users").updateOne(
      { _id: new ObjectId(session.id) },
      {
        $unset: {
          discord: "",
          "profiles.$[].discord": "",
        },
      }
    );

    return NextResponse.json({ success: true });

  } catch (error: any) {
    return NextResponse.json({ error: "Falha ao desconectar Discord" }, { status: 500 });
  }
}
