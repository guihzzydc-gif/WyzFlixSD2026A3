import { verifyPlaybackTicket } from "@/lib/playback/ticket";
import { assertPlaybackSession } from "@/lib/playback/sessions";
import { proxyStream } from "@/lib/video/proxy-stream";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const token = searchParams.get("token");

  if (!token) {
    return new Response(
      JSON.stringify({ error: "INVALID_PLAYBACK_TICKET", message: "Token de reprodução ausente." }),
      { status: 400, headers: { "Content-Type": "application/json" } }
    );
  }

  // 1. Validar assinatura e expiração do Playback Ticket JWT
  const ticketPayload = await verifyPlaybackTicket(token);
  if (!ticketPayload) {
    return new Response(
      JSON.stringify({
        error: "INVALID_PLAYBACK_TICKET",
        message: "Token de reprodução inválido ou expirado.",
      }),
      { status: 401, headers: { "Content-Type": "application/json" } }
    );
  }

  // 2. Validar que a sessão correspondente no MongoDB está ativa com heartbeat recente
  const session = await assertPlaybackSession(
    ticketPayload.sessionId,
    ticketPayload.streamId
  );

  if (!session) {
    return new Response(
      JSON.stringify({
        error: "PLAYBACK_SESSION_EXPIRED",
        message: "Sessão de reprodução inativa ou encerrada.",
      }),
      { status: 403, headers: { "Content-Type": "application/json" } }
    );
  }

  // 3. Executar o proxy de vídeo com segurança
  const streamType =
    session.mediaType === "series"
      ? "series"
      : session.mediaType === "live"
        ? "live"
        : "vod";

  return proxyStream(request, ticketPayload.streamId, streamType);
}
