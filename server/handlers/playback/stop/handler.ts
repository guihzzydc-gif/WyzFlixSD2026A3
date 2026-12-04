import { AppResponse as NextResponse } from "@/server/lib/http-response";
import { getApiAuth } from "@/lib/api-auth";
import { stopPlayback } from "@/lib/playback/sessions";
import { z } from "zod";

const stopSchema = z.object({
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
    const validated = stopSchema.parse(body);

    const deviceId =
      auth.deviceId ||
      request.headers.get("x-device-id") ||
      validated.deviceId ||
      "web_client";

    const result = await stopPlayback({
      playbackSessionId: validated.playbackSessionId,
      userId: auth.userId,
      deviceId,
    });

    return NextResponse.json(result, { status: 200 });
  } catch (error: unknown) {
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { success: false, error: { code: "INVALID_REQUEST", details: error.errors } },
        { status: 400 }
      );
    }
    const message = "Erro ao encerrar sessão";
    return NextResponse.json(
      { success: false, error: { code: "SERVER_ERROR", message } },
      { status: 500 }
    );
  }
}
