import { AppResponse as NextResponse } from "@/server/lib/http-response";
import { getApiAuth } from "@/lib/api-auth";
import { assertPlaybackSession } from "@/lib/playback/sessions";
import { createPlaybackTicket } from "@/lib/playback/ticket";
import { z } from "zod";

const ticketSchema = z.object({
  playbackSessionId: z.string().min(1, "playbackSessionId é obrigatório"),
  deviceId: z.string().optional(),
});

export async function POST(request: Request) {
  const auth = await getApiAuth(request);
  if (!auth) {
    return NextResponse.json(
      { success: false, error: { code: "UNAUTHORIZED", message: "Não autorizado" } },
      { status: 401 }
    );
  }

  try {
    const body = await request.json();
    const validated = ticketSchema.parse(body);

    const deviceId =
      auth.deviceId ||
      request.headers.get("x-device-id") ||
      validated.deviceId ||
      "web_client";

    // 1. Valida que a sessão existe e está ativa
    const session = await assertPlaybackSession(validated.playbackSessionId);
    if (!session || session.userId !== auth.userId) {
      return NextResponse.json(
        {
          success: false,
          error: {
            code: "PLAYBACK_SESSION_NOT_FOUND",
            message: "Sessão de reprodução inativa ou expirada. Inicie uma nova reprodução.",
          },
        },
        { status: 403 }
      );
    }

    // 2. Emite o Playback Ticket JWT efêmero
    const token = await createPlaybackTicket({
      sessionId: session.sessionId,
      userId: auth.userId,
      deviceId,
      streamId: session.streamId,
    });

    return NextResponse.json(
      {
        success: true,
        playbackTicket: token,
        streamUrl: `/api/video/stream/${session.sessionId}?ticket=${token}`,
        expiresIn: 600, // 10 minutos
      },
      { status: 200 }
    );
  } catch (error: unknown) {
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { success: false, error: { code: "INVALID_REQUEST", details: error.errors } },
        { status: 400 }
      );
    }
    const message = "Erro ao gerar ticket";
    return NextResponse.json(
      { success: false, error: { code: "SERVER_ERROR", message } },
      { status: 500 }
    );
  }
}
