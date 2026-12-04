import { AppResponse as NextResponse } from "@/server/lib/http-response";
import { getSession } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { ObjectId } from "mongodb";
import { isUserDev } from "@/lib/subscription";
import { rebuildMoviesCache, clearMoviesCache } from "@/lib/kingplus.functions";

async function checkDevAuth() {
  const session = await getSession();
  if (!session || !session.id || !ObjectId.isValid(session.id)) return false;
  const db = await getDb();
  const userDoc = await db.collection("users").findOne({ _id: new ObjectId(session.id) });
  return userDoc ? isUserDev(userDoc) : false;
}

export async function POST(request: Request) {
  const isDev = await checkDevAuth();
  if (!isDev) {
    return NextResponse.json({ error: "Acesso restrito a desenvolvedores" }, { status: 403 });
  }

  try {
    const body = await request.json().catch(() => ({}));
    const action = body.action || "rebuild";

    if (action === "clear") {
      const result = await clearMoviesCache();
      return NextResponse.json({ success: true, result });
    }

    const result = await rebuildMoviesCache();
    return NextResponse.json({ success: true, result });
  } catch (error: any) {
    console.error("[Cache Route Error]:", error);
    return NextResponse.json({ error: "Erro ao processar cache" }, { status: 500 });
  }
}
