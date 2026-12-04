import { AppResponse as NextResponse } from "@/server/lib/http-response";
import { getApiAuth } from "@/lib/api-auth";
import { getHomeRows } from "@/lib/kingplus.functions";
import { listContinueWatchingMongo } from "@/lib/playback-progress.mongo";

export async function GET(request: Request) {
  const auth = await getApiAuth(request);
  if (!auth) {
    return NextResponse.json(
      { success: false, error: "Não autorizado" },
      { status: 401 }
    );
  }

  try {
    const profileId = auth.profileId || "default";

    const [homeData, continueWatching] = await Promise.all([
      getHomeRows().catch(() => ({ heroes: [], rows: [] })),
      listContinueWatchingMongo(auth.userId, profileId, 15).catch(() => []),
    ]);

    return NextResponse.json({
      success: true,
      data: {
        heroes: homeData.heroes,
        continueWatching,
        rows: homeData.rows,
      },
    });
  } catch (error: unknown) {
    const message = "Erro ao carregar catálogo da TV";
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}
