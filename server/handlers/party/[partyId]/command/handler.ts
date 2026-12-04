import { AppResponse as NextResponse } from "@/server/lib/http-response";
import { getApiAuth } from "@/lib/api-auth";
import { getWatchParty } from "@/lib/party/party-db";
import { WatchPartyManager } from "@/lib/party/party-manager";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ partyId: string }> }
) {
  const { partyId } = await params;
  if (!partyId) {
    return NextResponse.json({ success: false, error: "Party ID ausente" }, { status: 400 });
  }

  const auth = await getApiAuth(request);
  if (!auth) {
    return NextResponse.json(
      { success: false, error: "Você precisa estar conectado para controlar a reprodução." },
      { status: 401 }
    );
  }

  const party = await getWatchParty(partyId);
  if (!party || party.status !== "active") {
    return NextResponse.json(
      { success: false, error: "Esta Watch Party não existe ou já foi encerrada." },
      { status: 404 }
    );
  }

  // NUNCA confiar em parâmetros do body (como body.isHost ou body.userId) enviados pelo cliente
  const isHost = Boolean(
    (party.hostUserId && auth.userId === party.hostUserId)
  );

  if (!isHost) {
    return NextResponse.json(
      { success: false, error: "Apenas o Host pode controlar a reprodução desta Watch Party." },
      { status: 403 }
    );
  }

  const body = await request.json().catch(() => ({}));
  const { type, currentTime, playbackState, seasonNumber, episodeNumber, episodeId, streamId, episodeName } = body;

  const updatedState = await WatchPartyManager.executeCommand(partyId, {
    type,
    currentTime: typeof currentTime === "number" ? currentTime : undefined,
    playbackState,
    seasonNumber,
    episodeNumber,
    episodeId,
    streamId,
    episodeName,
  });

  return NextResponse.json({
    success: true,
    state: updatedState,
  });
}
