import { hasProfilePin, verifyProfileProof } from "@/lib/profile-security";
import { cookies  } from "@/server/middleware/request-context";
import { AppResponse as NextResponse } from "@/server/lib/http-response";
import { getSession } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { ObjectId } from "mongodb";

export async function POST(request: Request) {
  try {
    const session = await getSession();
    if (!session || !session.id || !ObjectId.isValid(session.id)) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { profileId } = await request.json();
    if (typeof profileId !== "string" || !profileId) {
      return NextResponse.json({ error: "Profile ID required" }, { status: 400 });
    }

    const db = await getDb();
    const userDoc = await db.collection("users").findOne({ _id: new ObjectId(session.id) });

    if (!userDoc || !userDoc["profiles"] || userDoc["profiles"].length <= 1) {
      return NextResponse.json({ error: "Você precisa ter pelo menos 1 perfil na sua conta." }, { status: 400 });
    }

    const targetProfile = userDoc["profiles"].find((p: any) => p.id === profileId);
    if (!targetProfile) return NextResponse.json({ error: "Perfil inexistente." }, { status: 404 });
    if (hasProfilePin(targetProfile) && !await verifyProfileProof((await cookies()).get("wyz_profile_unlock")?.value, session.id, targetProfile)) return NextResponse.json({ error: "Desbloqueie o perfil para excluir." }, { status: 403 });
    await db.collection("users").updateOne(
      { _id: new ObjectId(session.id), $expr: { $gt: [{ $size: "$profiles" }, 1] } },
      { $pull: { profiles: { id: profileId } } as any }
    );

    return NextResponse.json({ success: true });
  } catch (error) {
    return NextResponse.json({ error: "Internal Error" }, { status: 500 });
  }
}
