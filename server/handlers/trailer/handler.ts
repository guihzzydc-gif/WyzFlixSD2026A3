import { AppResponse as NextResponse } from "@/server/lib/http-response"; type NextRequest = Request;
import { getTrailerForTitle } from "@/lib/kingplus.functions";

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const title = searchParams.get("title") || "";
  const mediaType = (searchParams.get("mediaType") || "movie") as "movie" | "tv";
  const year = searchParams.get("year") || null;
  const tmdbId = searchParams.get("tmdbId") || null;

  if (!title && !tmdbId) {
    return NextResponse.json({ trailerKey: null });
  }

  try {
    const trailerKey = await getTrailerForTitle({
      data: {
        title,
        mediaType,
        year,
        tmdbId,
      },
    });

    return NextResponse.json({ trailerKey: trailerKey || null });
  } catch (err) {
    console.error("[/api/trailer Error]", err);
    return NextResponse.json({ trailerKey: null });
  }
}
