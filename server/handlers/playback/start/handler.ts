import { AppResponse as NextResponse } from "@/server/lib/http-response";
import { getApiAuth } from "@/lib/api-auth";
import { startPlayback } from "@/lib/playback/sessions";
import { z } from "zod";

const startPlaybackSchema = z.object({
  streamId: z.union([z.string(), z.number()]),
  mediaType: z.enum(["movie", "series", "live"]).default("movie"),
  profileId: z.string().optional(),
  seriesId: z.union([z.string(), z.number()]).nullable().optional(),
  season: z.number().nullable().optional(),
  episode: z.number().nullable().optional(),
  deviceId: z.string().optional(),
});

export async function POST(request: Request) {
  const auth = await getApiAuth(request);
  if (!auth) {
    return NextResponse.json(
      {
        success: false,
        error: {
          code: "UNAUTHORIZED",
          message: "Você precisa estar conectado para reproduzir este conteúdo.",
        },
      },
      { status: 401 }
    );
  }

  try {
    const body = await request.json();
    const validated = startPlaybackSchema.parse(body);

    const profileId = auth.profileId || "default";
    const deviceId =
      auth.deviceId ||
      request.headers.get("x-device-id") ||
      validated.deviceId ||
      "web_client";

    const result = await startPlayback({
      userId: auth.userId,
      profileId,
      deviceId,
      streamId: validated.streamId,
      mediaType: validated.mediaType,
      seriesId: validated.seriesId,
      season: validated.season,
      episode: validated.episode,
    });

    if (!result.success) {
      const status =
        result.error.code === "SCREEN_LIMIT_REACHED"
          ? 429
          : result.error.code === "SUBSCRIPTION_REQUIRED"
            ? 403
            : 400;

      return NextResponse.json(result, { status });
    }

    return NextResponse.json(result, { status: 200 });
  } catch (error: unknown) {
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        {
          success: false,
          error: { code: "INVALID_REQUEST", message: "Dados inválidos", details: error.errors },
        },
        { status: 400 }
      );
    }
    const message = "Erro ao iniciar reprodução";
    return NextResponse.json(
      { success: false, error: { code: "SERVER_ERROR", message } },
      { status: 500 }
    );
  }
}
