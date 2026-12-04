import { AppResponse as NextResponse } from "@/server/lib/http-response";
import { getApiAuth } from "@/lib/api-auth";
import {
  saveWatchProgressMongo,
  getWatchProgressMongo,
  listContinueWatchingMongo,
  removeWatchProgressMongo,
} from "@/lib/playback-progress.mongo";
import { z } from "zod";

const progressSchema = z.object({
  streamId: z.union([z.string(), z.number()]),
  mediaType: z.enum(["movie", "series"]).default("movie"),
  title: z.string().min(1),
  currentTime: z.number().min(0),
  duration: z.number().min(0).optional(),
  posterPath: z.string().nullable().optional(),
  backdropPath: z.string().nullable().optional(),
  seriesId: z.union([z.string(), z.number()]).nullable().optional(),
  season: z.number().nullable().optional(),
  episode: z.number().nullable().optional(),
  deviceId: z.string().nullable().optional(),
  deviceType: z.string().nullable().optional(),
});

export async function GET(request: Request) {
  const auth = await getApiAuth(request);
  if (!auth) {
    return NextResponse.json(
      { success: false, error: "Não autorizado" },
      { status: 401 }
    );
  }

  const { searchParams } = new URL(request.url);
  const streamId = searchParams.get("streamId");
  const profileId = auth.profileId || "default";

  try {
    if (streamId) {
      const progress = await getWatchProgressMongo(auth.userId, profileId, streamId);
      return NextResponse.json({ success: true, data: progress });
    }

    const limit = parseInt(searchParams.get("limit") || "20", 10);
    const continueWatching = await listContinueWatchingMongo(
      auth.userId,
      profileId,
      Number.isFinite(limit) ? Math.max(1, Math.min(limit, 50)) : 20
    );

    return NextResponse.json({ success: true, data: continueWatching });
  } catch (error: unknown) {
    const message = "Erro interno";
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}

export async function POST(request: Request) {
  const auth = await getApiAuth(request);
  if (!auth) {
    return NextResponse.json(
      { success: false, error: "Não autorizado" },
      { status: 401 }
    );
  }

  try {
    const body = await request.json();
    const validated = progressSchema.parse(body);
    const profileId = auth.profileId || "default";

    // Validação e higienização estrita: filmes nunca devem receber seriesId ou ser salvos como series
    const isMovie =
      validated.mediaType === "movie" ||
      (validated.episode == null &&
        (!validated.seriesId || String(validated.seriesId) === String(validated.streamId)));

    let cleanTitle = validated.title.trim();
    if (cleanTitle.includes(" - ")) {
      const parts = cleanTitle.split(" - ").map((p) => p.trim());
      if (parts.length === 2 && parts[0] && parts[1] && parts[0].toLowerCase() === parts[1].toLowerCase()) {
        cleanTitle = parts[0];
      }
    }

    const result = await saveWatchProgressMongo({
      userId: auth.userId,
      profileId,
      streamId: validated.streamId,
      mediaType: isMovie ? "movie" : "series",
      title: cleanTitle,
      posterPath: validated.posterPath,
      backdropPath: validated.backdropPath,
      currentTime: validated.currentTime,
      duration: validated.duration,
      seriesId: isMovie ? null : validated.seriesId,
      season: isMovie ? null : validated.season,
      episode: isMovie ? null : validated.episode,
      deviceId: validated.deviceId,
      deviceType: validated.deviceType,
    });

    return NextResponse.json({ success: true, data: result });
  } catch (error: unknown) {
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { success: false, error: "Dados inválidos", details: error.errors },
        { status: 400 }
      );
    }
    const message = "Erro ao salvar progresso";
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}

export async function DELETE(request: Request) {
  const auth = await getApiAuth(request);
  if (!auth) {
    return NextResponse.json(
      { success: false, error: "Não autorizado" },
      { status: 401 }
    );
  }

  const { searchParams } = new URL(request.url);
  const streamId = searchParams.get("streamId");
  const profileId = auth.profileId || "default";

  if (!streamId) {
    return NextResponse.json(
      { success: false, error: "streamId é obrigatório" },
      { status: 400 }
    );
  }

  try {
    await removeWatchProgressMongo(auth.userId, profileId, streamId);
    return NextResponse.json({ success: true });
  } catch (error: unknown) {
    const message = "Erro ao remover item";
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}
