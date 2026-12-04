import { AppResponse as NextResponse } from "@/server/lib/http-response";
import { getApiAuth } from "@/lib/api-auth";
import { searchTitles } from "@/lib/kingplus.functions";

export async function GET(request: Request) {
  const auth = await getApiAuth(request);
  if (!auth) {
    return NextResponse.json(
      { success: false, error: "Não autorizado" },
      { status: 401 }
    );
  }

  const { searchParams } = new URL(request.url);
  const q = searchParams.get("q") || "";
  const type = (searchParams.get("type") || "all") as "all" | "movie" | "tv";
  const genreIdStr = searchParams.get("genreId") || undefined;
  const sortBy = (searchParams.get("sortBy") || "relevance") as "relevance" | "rating" | "recent";

  try {
    const items = await searchTitles({
      data: {
        q,
        type,
        genre: genreIdStr ? Number(genreIdStr) : undefined,
        sortBy,
      },
    });

    return NextResponse.json({
      success: true,
      data: items,
    });
  } catch (error: unknown) {
    const message = "Erro na busca";
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}
