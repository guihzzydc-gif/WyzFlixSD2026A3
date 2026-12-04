import { AppResponse as NextResponse } from "@/server/lib/http-response";
import { getApiAuth } from "@/lib/api-auth";
import { getWatchParty, HOST_GRACE_PERIOD_MS } from "@/lib/party/party-db";
import { WatchPartyManager } from "@/lib/party/party-manager";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ partyId: string }> }
) {
  const { partyId } = await params;
  if (!partyId) {
    return NextResponse.json({ success: false, error: "Party ID ausente" }, { status: 400 });
  }

  const auth = await getApiAuth(request);
  if (!auth) return NextResponse.json({ error: "Nao autorizado" }, { status: 401 });
  const party = await getWatchParty(partyId);

  if (!party) {
    return NextResponse.json(
      { success: false, error: "Watch Party não encontrada." },
      { status: 404 }
    );
  }

  // Check if session was abandoned
  const isExpired =
    party.status === "active" &&
    Date.now() - new Date(party.lastHostHeartbeat).getTime() > HOST_GRACE_PERIOD_MS * 2;

  if (isExpired || party.status === "closed") {
    return NextResponse.json(
      {
        success: false,
        error: "Esta Watch Party foi encerrada.",
        party: {
          partyId: party.partyId,
          title: party.title,
          status: "closed",
        },
      },
      { status: 410 }
    );
  }

  const isHost = Boolean(
    (auth && auth.userId && auth.userId === party.hostUserId)
  );

  const inMemoryState = WatchPartyManager.getRoomState(partyId);
  const currentTime = typeof inMemoryState?.currentTime === "number" ? inMemoryState.currentTime : party.currentTime;
  const playbackState = inMemoryState?.playbackState || party.playbackState;
  const version = typeof inMemoryState?.version === "number" ? inMemoryState.version : party.version;
  const currentEpisodeId = inMemoryState?.currentEpisodeId ?? party.currentEpisodeId;
  const streamId = inMemoryState?.streamId ?? party.streamId;
  const seasonNumber = inMemoryState?.seasonNumber ?? party.seasonNumber;
  const episodeNumber = inMemoryState?.episodeNumber ?? party.episodeNumber;
  const episodeName = inMemoryState?.episodeName ?? party.episodeName;

  const url = new URL(request.url);
  const callerProfileId = auth?.profileId || (auth?.userId ? `user_${auth.userId}` : null);
  const callerProfileName = url.searchParams.get("profileName") || (isHost ? party.hostProfileName : "Convidado");
  const callerAvatarUrl = url.searchParams.get("avatarUrl") || undefined;

  if (callerProfileId) {
    await WatchPartyManager.recordMemberPing(partyId, {
      profileId: callerProfileId,
      profileName: callerProfileName,
      avatarUrl: callerAvatarUrl,
      isHost,
      userId: auth?.userId || undefined,
    });
  }

  const members = WatchPartyManager.getRoomMembers(partyId);
  const memberCount = Math.max(1, members.length);

  console.log(`[API-GET-PARTY] partyId=${partyId} isHost=${isHost} currentTime=${currentTime.toFixed(2)} playbackState=${playbackState} version=${version} members=${memberCount}`);

  return NextResponse.json({
    success: true,
    party: {
      partyId: party.partyId,
      contentType: party.contentType,
      contentId: party.contentId,
      streamId,
      title: party.title,
      seriesTitle: party.seriesTitle,
      posterPath: party.posterPath,
      backdropPath: party.backdropPath,
      seasonNumber,
      episodeNumber,
      episodeName,
      currentEpisodeId,
      currentTime,
      duration: party.duration,
      playbackState,
      version,
      status: party.status,
      hostProfileName: party.hostProfileName,
      hostProfileId: party.hostProfileId,
      hostUserId: party.hostUserId,
      isHost,
      memberCount,
      members,
      serverTime: Date.now(),
      createdAt: party.createdAt,
    },
  });
}

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ partyId: string }> }
) {
  const { partyId } = await params;
  const auth = await getApiAuth(request);
  if (!auth) {
    return NextResponse.json({ success: false, error: "Não autorizado" }, { status: 401 });
  }

  const party = await getWatchParty(partyId);
  if (!party) {
    return NextResponse.json({ success: false, error: "Watch Party não encontrada" }, { status: 404 });
  }

  // Only the host can close the session
  if (party.hostUserId !== auth.userId) {
    return NextResponse.json(
      { success: false, error: "Apenas o proprietário pode encerrar esta Watch Party." },
      { status: 403 }
    );
  }

  await WatchPartyManager.close(partyId, "A sessão foi encerrada pelo proprietário.");

  return NextResponse.json({ success: true, message: "Watch Party encerrada com sucesso." });
}
