import { isValidAvatarUrl } from "@/lib/avatar";
import { hasProfilePin, checkProfilePin, verifyProfileProof, hashProfilePin, setProfileCookies } from "@/lib/profile-security";
import { cookies  } from "@/server/middleware/request-context";
import { consumeRateLimit } from "@/lib/rate-limit";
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

    const { profileId, name, avatarUrl, pin, currentPin } = await request.json();
    if (typeof profileId !== "string" || typeof name !== "string" || !name) {
      return NextResponse.json({ error: "Missing fields" }, { status: 400 });
    }

    const sanitizedName = String(name).trim().slice(0, 15);
    if (!sanitizedName) {
      return NextResponse.json({ error: "Nome inválido" }, { status: 400 });
    }

    const defaultAvatar = "https://i.pinimg.com/736x/c0/27/be/c027bec07c2dc08b9df60921dfd539bd.jpg";
    const safeAvatarUrl = avatarUrl && isValidAvatarUrl(avatarUrl) ? avatarUrl : defaultAvatar;

    const updateSet: Record<string, any> = {
      "profiles.$.name": sanitizedName,
      "profiles.$.avatarUrl": safeAvatarUrl,
    };

    if (pin != null && pin !== "" && (typeof pin !== "string" || !/^\d{4}$/.test(pin))) return NextResponse.json({ error: "PIN deve ter 4 digitos." }, { status: 400 });
    if (pin !== undefined) updateSet["profiles.$.pinHash"] = pin ? await hashProfilePin(pin) : null;

    const db = await getDb();
    const user = await db.collection("users").findOne({ _id: new ObjectId(session.id) });
    const profile = user?.["profiles"]?.find((p: any) => p.id === profileId);
    if (!profile) return NextResponse.json({ error: "Perfil inexistente." }, { status: 404 });
    const store = await cookies();
    if (hasProfilePin(profile) && !await verifyProfileProof(store.get("wyz_profile_unlock")?.value, session.id, profile)) {
      if (!await consumeRateLimit("pin:" + session.id, 10, 300000)) return NextResponse.json({ error: "Muitas tentativas." }, { status: 429 });
      if (!await checkProfilePin(profile, currentPin)) return NextResponse.json({ error: "Desbloqueie o perfil para editar.", requiresPin: true }, { status: 403 });
    }
    const result = await db.collection("users").updateOne(
      { _id: new ObjectId(session.id), "profiles.id": profileId },
      { $set: updateSet, ...(pin !== undefined ? { $unset: { "profiles.$.pin": "" } } : {}) }
    );

    if (result.matchedCount === 0) {
      return NextResponse.json({ error: "Profile not found or no changes" }, { status: 404 });
    }

    if (store.get("wyz_profile_id")?.value === profileId && pin !== undefined) {
      await setProfileCookies(session.id, { ...profile, pin: undefined, pinHash: updateSet["profiles.$.pinHash"] });
    }
    return NextResponse.json({ success: true });
  } catch (error) {
    return NextResponse.json({ error: "Internal Error" }, { status: 500 });
  }
}
