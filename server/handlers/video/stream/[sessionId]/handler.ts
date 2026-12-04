import { openSegmentUrl } from "@/lib/video/segment-token";
import { getApiAuth } from "@/lib/api-auth";
import { assertPlaybackSession } from "@/lib/playback/sessions";
import { verifyPlaybackTicket } from "@/lib/playback/ticket";
import { proxyStream } from "@/lib/video/proxy-stream";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ sessionId: string }> }
) {
  const { sessionId } = await params;
  const { searchParams } = new URL(request.url);
  const ticket = searchParams.get("ticket");
  let segmentUrl = searchParams.get("segmentUrl");
  if (segmentUrl) {
    try { segmentUrl = openSegmentUrl(segmentUrl, sessionId); }
    catch { return new Response("Invalid segment token", { status: 403 }); }
  }

  if (!sessionId) {
    return new Response(
      JSON.stringify({ error: "MISSING_SESSION_ID", message: "Identificador de sessão ausente." }),
      { status: 400, headers: { "Content-Type": "application/json" } }
    );
  }

  if (segmentUrl) {
    try {
      const parsed = new URL(segmentUrl);
      if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
        return new Response(JSON.stringify({ error: "INVALID_SEGMENT_PROTOCOL" }), {
          status: 400,
          headers: { "Content-Type": "application/json" },
        });
      }
      const host = parsed.hostname.toLowerCase();
      if (
        host === "localhost" ||
        host.startsWith("127.") ||
        host.startsWith("0.") ||
        host.startsWith("10.") ||
        host.startsWith("192.168.") ||
        host.startsWith("169.254.") ||
        host.endsWith(".local") ||
        host.endsWith(".internal") ||
        host === "::1"
      ) {
        return new Response(JSON.stringify({ error: "FORBIDDEN_SEGMENT_TARGET" }), {
          status: 403,
          headers: { "Content-Type": "application/json" },
        });
      }
    } catch {
      return new Response(JSON.stringify({ error: "MALFORMED_SEGMENT_URL" }), {
        status: 400,
        headers: { "Content-Type": "application/json" },
      });
    }
  }

  // 1. Se o ticket foi fornecido (handshake inicial), validar assinatura
  if (ticket) {
    const ticketPayload = await verifyPlaybackTicket(ticket);
    if (!ticketPayload || ticketPayload.sessionId !== sessionId) {
      return new Response(
        JSON.stringify({
          error: "INVALID_PLAYBACK_TICKET",
          message: "Token de inicialização inválido ou incompatível com a sessão.",
        }),
        { status: 401, headers: { "Content-Type": "application/json" } }
      );
    }
  }

  // 2. Validar que a sessão correspondente no MongoDB está ativa com heartbeat recente (< 90s)
  const session = await assertPlaybackSession(sessionId);

  if (!ticket && session) {
    const auth = await getApiAuth(request);
    if (!auth || auth.userId !== session.userId) return new Response("Unauthorized", { status: 401 });
  }

  if (!session) {
    return new Response(
      JSON.stringify({
        error: "PLAYBACK_SESSION_EXPIRED",
        message: "Sessão de reprodução inativa, expirada ou encerrada no servidor.",
      }),
      { status: 403, headers: { "Content-Type": "application/json" } }
    );
  }

  // 3. Executar o proxy de vídeo com suporte a HLS, rewrite de chunks e Ranges
  const streamType =
    session.mediaType === "series"
      ? "series"
      : session.mediaType === "live"
        ? "live"
        : "vod";

  return proxyStream(request, session.streamId, streamType, sessionId, segmentUrl);
}
