import { AppResponse as NextResponse } from "@/server/lib/http-response";
import { getApiAuth } from "@/lib/api-auth";
import { getDb } from "@/lib/db";
import { ObjectId } from "mongodb";
import { hasActiveSubscription } from "@/lib/subscription";

export async function GET(request: Request) {
  const auth = await getApiAuth(request);
  if (!auth?.profileId) {
    return NextResponse.json({ success: false, error: "Não autorizado" }, { status: 401 });
  }

  try {
    const db = await getDb();
    const userDoc = await db.collection("users").findOne({ _id: new ObjectId(auth.userId) });
    if (!userDoc || !hasActiveSubscription(userDoc)) {
      return NextResponse.json(
        { success: false, error: "Assinatura necessária para acessar este conteúdo." },
        { status: 403 }
      );
    }
  } catch {
    return NextResponse.json({ success: false, error: "Erro interno" }, { status: 500 });
  }

  const { searchParams } = new URL(request.url);
  const id = searchParams.get("id");
  const type = (searchParams.get("type") || "vod") as "vod" | "live" | "series";

  if (!id) {
    return NextResponse.json(
      { success: false, error: 'Parâmetro "id" é obrigatório' },
      { status: 400 },
    );
  }

  // Retorna a rota de proxy segura do WyzFlix (/api/video/[id])
  const proxiedUrl = `/api/video/${encodeURIComponent(id)}?type=${encodeURIComponent(type)}`;
  return NextResponse.json({ success: true, data: { streamUrl: proxiedUrl } });
}
