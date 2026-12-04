import { AppResponse as NextResponse } from "@/server/lib/http-response";
import { getApiAuth } from "@/lib/api-auth";
import { getTitleDetail } from "@/lib/kingplus.functions";
import { getWatchProgressMongo } from "@/lib/playback-progress.mongo";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await getApiAuth(request);
  if (!auth) {
    return NextResponse.json(
      { success: false, error: "Não autorizado" },
      { status: 401 }
    );
  }

  const { id } = await params;
  if (!id) {
    return NextResponse.json({ success: false, error: "ID é obrigatório" }, { status: 400 });
  }

  const { searchParams } = new URL(request.url);
  const mediaType = (searchParams.get("type") || "movie") as "movie" | "tv";
  const profileId = auth.profileId || "default";

  try {
    const [detail, savedProgress] = await Promise.all([
      getTitleDetail({ data: { id: Number(id), mediaType } }).catch(() => null),
      getWatchProgressMongo(auth.userId, profileId, id).catch(() => null),
    ]);

    if (!detail) {
      return NextResponse.json(
        { success: false, error: "Conteúdo não encontrado" },
        { status: 404 }
      );
    }

    return NextResponse.json({
      success: true,
      data: {
        ...detail,
        savedProgress: savedProgress
          ? {
              currentTime: savedProgress.currentTime,
              duration: savedProgress.duration,
              completed: savedProgress.completed,
              season: savedProgress.season,
              episode: savedProgress.episode,
            }
          : null,
      },
    });
  } catch (error: unknown) {
    const message = "Erro ao buscar detalhes";
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}
