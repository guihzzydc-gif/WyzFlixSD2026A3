import { hasProfilePin, checkProfilePin, migrateProfilePin, setProfileCookies, createProfileProof } from "@/lib/profile-security";
import { consumeRateLimit } from "@/lib/rate-limit";
import { AppResponse as NextResponse } from "@/server/lib/http-response";
import { cookies  } from "@/server/middleware/request-context";
import { getSession } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { ObjectId } from "mongodb";


export async function POST(request: Request) {
  try {
    const session = await getSession();
    if (!session || !session.id || !ObjectId.isValid(session.id)) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { profileId, pin } = await request.json();
    if (!profileId) {
      return NextResponse.json({ error: "Profile ID required" }, { status: 400 });
    }

    const db = await getDb();
    const userDoc = await db.collection("users").findOne({ _id: new ObjectId(session.id) });
    const profile = userDoc?.["profiles"]?.find((p: any) => p.id === profileId);

    if (!profile) {
      return NextResponse.json({ error: "Perfil não encontrado" }, { status: 404 });
    }

    if (hasProfilePin(profile)) {
      if (!await consumeRateLimit("pin:" + session.id, 10, 5 * 60 * 1000)) return NextResponse.json({ error: "Muitas tentativas de PIN." }, { status: 429 });
      if (!await checkProfilePin(profile, pin)) return NextResponse.json({ error: "PIN incorreto.", requiresPin: true }, { status: 403 });
      await migrateProfilePin(session.id, profile, pin as string);
    }
    await setProfileCookies(session.id, profile);
    const profileProof = await createProfileProof(session.id, profile);

    return NextResponse.json({ success: true, profileProof });
  } catch (error) {
    return NextResponse.json({ error: "Internal Error" }, { status: 500 });
  }
}
