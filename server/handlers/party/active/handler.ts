import { AppResponse as NextResponse } from "@/server/lib/http-response";
import { getApiAuth } from "@/lib/api-auth";
import { listActivePartiesForProfile } from "@/lib/party/party-db";

export async function GET(request: Request) {
  const auth = await getApiAuth(request);
  if (!auth || !auth.profileId) {
    return NextResponse.json({ success: false, error: "Não autenticado" }, { status: 401 });
  }

  const parties = await listActivePartiesForProfile(auth.profileId);

  return NextResponse.json({
    success: true,
    data: parties.map((p) => ({
      partyId: p.partyId,
      title: p.title,
      seriesTitle: p.seriesTitle,
      contentType: p.contentType,
      seasonNumber: p.seasonNumber,
      episodeNumber: p.episodeNumber,
      createdAt: p.createdAt,
      lastHostHeartbeat: p.lastHostHeartbeat,
    })),
    count: parties.length,
    maxAllowed: 2,
  });
}
