import { isValidAvatarUrl } from "@/lib/avatar";
import { hashProfilePin } from "@/lib/profile-security";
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

    const { name, avatarUrl, pin } = await request.json();
    if (typeof name !== "string" || !name) {
      return NextResponse.json({ error: "Nome do perfil é obrigatório" }, { status: 400 });
    }

    const sanitizedName = String(name).trim().slice(0, 15);
    if (!sanitizedName) {
      return NextResponse.json({ error: "Nome do perfil inválido" }, { status: 400 });
    }

    const defaultAvatar = "https://i.pinimg.com/736x/c0/27/be/c027bec07c2dc08b9df60921dfd539bd.jpg";
    const safeAvatarUrl = avatarUrl && isValidAvatarUrl(avatarUrl) ? avatarUrl : defaultAvatar;

    if (pin != null && pin !== "" && (typeof pin !== "string" || !/^\d{4}$/.test(pin))) return NextResponse.json({ error: "PIN deve ter 4 digitos." }, { status: 400 });
    const cleanPin = pin || null;

    const db = await getDb();

    const userDoc = await db.collection("users").findOne({ _id: new ObjectId(session.id) });
    if (!userDoc) {
      return NextResponse.json({ error: "Usuário não encontrado" }, { status: 404 });
    }
    const currentProfiles = Array.isArray(userDoc["profiles"]) ? userDoc["profiles"].length : 0;
    if (currentProfiles >= 5) {
      return NextResponse.json({ error: "Limite máximo de 5 perfis atingido" }, { status: 400 });
    }

    const newProfile = {
      id: crypto.randomUUID(),
      name: sanitizedName,
      avatarUrl: safeAvatarUrl,
      pinHash: cleanPin ? await hashProfilePin(cleanPin) : null,
    };

    const result = await db.collection("users").updateOne(
      { _id: new ObjectId(session.id), $expr: { $lt: [{ $size: { $ifNull: ["$profiles", []] } }, 5] } },
      { $push: { profiles: newProfile } } as any
    );

    if (result.modifiedCount === 0) {
      return NextResponse.json({ error: "Failed to add profile" }, { status: 500 });
    }

    return NextResponse.json({
      success: true,
      profile: {
        id: newProfile.id,
        name: newProfile.name,
        avatarUrl: newProfile.avatarUrl,
        hasPin: Boolean(cleanPin),
      },
    });
  } catch (error) {
    return NextResponse.json({ error: "Internal Error" }, { status: 500 });
  }
}

