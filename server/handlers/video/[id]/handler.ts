import { getApiAuth } from "@/lib/api-auth";
import { getDb } from "@/lib/db";
import { ObjectId } from "mongodb";
import { hasActiveSubscription } from "@/lib/subscription";
import { proxyStream } from "@/lib/video/proxy-stream";
import { HOST_GRACE_PERIOD_MS } from "@/lib/party/party-db";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await getApiAuth(request);
  if (!auth?.profileId) return Response.json({ error: "Selecione e desbloqueie um perfil." }, { status: 401 });
  const { id } = await params;
  const { searchParams } = new URL(request.url);
  const type = (searchParams.get("type") || "vod") as "vod" | "live" | "series";
  const partyId = searchParams.get("partyId");

  if (!/^(?:\d{1,20}|tt\d{1,20})$/.test(id) || !["vod", "live", "series"].includes(type)) return new Response("Invalid stream", { status: 400 });

  if (partyId) {
    try {
      const db = await getDb();
      const party = await db.collection("watch_parties").findOne({
        partyId,
        status: "active",
        lastHostHeartbeat: { $gte: new Date(Date.now() - HOST_GRACE_PERIOD_MS * 2) },
        expiresAt: { $gt: new Date() },
      });

      // Validação estrita: O ID requisitado deve corresponder exatamente ao streamId ou contentId da party ativa
      if (
        party &&
        String(party["streamId"]) === String(id) &&
        type === (party["contentType"] === "series" ? "series" : "vod") &&
        typeof party["hostUserId"] === "string" && ObjectId.isValid(party["hostUserId"])
      ) {
        const host = await db.collection("users").findOne({ _id: new ObjectId(party["hostUserId"]) });
        if (host && !host["isSuspended"] && hasActiveSubscription(host)) return proxyStream(request, id, type);
      }
    } catch (partyErr) {
      console.warn("[Video Party check error]:", partyErr);
    }
  }

  try {
    const db = await getDb();
    const userDoc = await db.collection("users").findOne({ _id: new ObjectId(auth.userId) });

    if (!userDoc || !hasActiveSubscription(userDoc)) {
      return new Response(
        JSON.stringify({ error: "Assinatura necessária para reproduzir este conteúdo." }),
        {
          status: 403,
          headers: { "Content-Type": "application/json" },
        }
      );
    }
  } catch (dbErr) {
    console.error("[Video Auth check error]:", dbErr);
    return new Response(
      JSON.stringify({ error: "Erro ao validar autorização de acesso ao vídeo." }),
      {
        status: 500,
        headers: { "Content-Type": "application/json" },
      }
    );
  }

  return proxyStream(request, id, type);
}
