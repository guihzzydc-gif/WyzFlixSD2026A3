import { AppResponse as NextResponse } from "@/server/lib/http-response";
import { getApiAuth } from "@/lib/api-auth";
import { getSeasonEpisodes } from "@/lib/kingplus.functions";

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
    return NextResponse.json({ success: false, error: "ID da série é obrigatório" }, { status: 400 });
  }

  const { searchParams } = new URL(request.url);
  const season = parseInt(searchParams.get("season") || "1", 10);

  try {
    const episodes = await getSeasonEpisodes({
      data: {
        id: Number(id),
        seasonNumber: season,
      },
    });

    return NextResponse.json({
      success: true,
      data: episodes,
    });
  } catch (error: unknown) {
    const message = "Erro ao carregar episódios";
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}
