import { AppResponse as NextResponse } from "@/server/lib/http-response";
import { getApiAuth } from "@/lib/api-auth";
import { getWatchParty, touchPartyHeartbeat } from "@/lib/party/party-db";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ partyId: string }> }
) {
  const { partyId } = await params;
  const auth = await getApiAuth(request);
  if (!auth) {
    return NextResponse.json({ success: false, error: "Não autorizado" }, { status: 401 });
  }

  const party = await getWatchParty(partyId);
  if (!party || party.status !== "active") {
    return NextResponse.json({ success: false, error: "Party inativa ou não encontrada" }, { status: 404 });
  }

  // Only the host needs to send presence heartbeats
  if (party.hostUserId === auth.userId) {
    await touchPartyHeartbeat(partyId);
  }

  return NextResponse.json({ success: true, timestamp: Date.now() });
}
