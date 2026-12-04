import { hasProfilePin, verifyProfileProof } from "@/lib/profile-security";
import { AppResponse as NextResponse } from "@/server/lib/http-response";
import { deleteSession } from "@/lib/auth";
import { getApiAuth } from "@/lib/api-auth";
import { getDb } from "@/lib/db";
import { ObjectId } from "mongodb";
import { cookies  } from "@/server/middleware/request-context";
import { getSubscriptionInfo, isUserDev } from "@/lib/subscription";
import { publicDiscord, publicProfile } from "@/lib/public-user";

export async function GET(request: Request) {
  try {
    const authContext = await getApiAuth(request, { allowLockedProfile: true });
    if (!authContext || !authContext.userId) {
      return NextResponse.json({ user: null });
    }

    const db = await getDb();
    const userDoc = await db.collection("users").findOne({ _id: new ObjectId(authContext.userId) });

    if (!userDoc) {
      if (authContext.authType === "cookie") {
        await deleteSession();
      }
      return NextResponse.json({ user: null });
    }

    // Se o usuário estiver suspenso, revoga a sessão
    if (userDoc["isSuspended"]) {
      await deleteSession();
      return NextResponse.json({ user: null, isSuspended: true, error: "Conta suspensa" }, { status: 403 });
    }

    const cookieStore = await cookies();
    let activeProfileId = authContext.profileId || null;
    const selected = userDoc["profiles"]?.find((p: any) => p.id === activeProfileId);
    if (selected && !await verifyProfileProof(request.headers.get("x-profile-unlock") || cookieStore.get("wyz_profile_unlock")?.value, authContext.userId, selected)) activeProfileId = null;

    const rawProfiles = userDoc["profiles"] || [];
    const profiles = rawProfiles.map((p: any) => publicProfile(p, userDoc["discord"]));


    const isDev = isUserDev(userDoc);
    const subInfo = getSubscriptionInfo(userDoc);

    return NextResponse.json({
      user: {
        id: authContext.userId,
        email: userDoc["email"] || authContext.email,
        name: userDoc["name"] || authContext.name,
        role: userDoc["role"] || "user",
        isDev,
        isSuspended: Boolean(userDoc["isSuspended"]),
        subscription: subInfo,
        hasActiveSubscription: subInfo.hasActiveSubscription,
        discord: publicDiscord(userDoc["discord"]),
        profiles,
        activeProfileId,
      },
    });
  } catch (error) {
    return NextResponse.json({ user: null });
  }
}

