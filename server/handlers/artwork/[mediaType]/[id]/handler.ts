import { AppResponse as NextResponse } from "@/server/lib/http-response";
import { z } from "zod";
import { getApiAuth } from "@/lib/api-auth";
import { consumeRateLimit } from "@/lib/rate-limit";
import { getVodStreams, getSeriesList, normalizeVod, normalizeSeries } from "@/lib/kingplus";
import { getTitleArtwork } from "@/lib/title-artwork";

const paramsSchema = z.object({ mediaType: z.enum(["movie", "tv"]), id: z.string().regex(/^\d{1,10}$/) });

export async function GET(request: Request, context: { params: Promise<{ mediaType: string; id: string }> }) {
  const auth = await getApiAuth(request);
  if (!auth?.profileId) return NextResponse.json({ error: "Desbloqueie um perfil." }, { status: 401 });
  const parsed = paramsSchema.safeParse(await context.params);
  if (!parsed.success) return NextResponse.json({ error: "Título inválido." }, { status: 400 });
  if (!await consumeRateLimit(`artwork:${auth.userId}`, 1200)) return NextResponse.json({ error: "Aguarde para carregar mais capas." }, { status: 429 });

  try {
    const { mediaType, id } = parsed.data;
    const item = mediaType === "movie"
      ? (await getVodStreams()).find(item => Number(item.stream_id) === Number(id))
      : (await getSeriesList()).find(item => Number(item.series_id) === Number(id));
    if (!item) return NextResponse.json({ error: "Título não encontrado." }, { status: 404 });
    const title = "stream_id" in item ? normalizeVod(item) : normalizeSeries(item);
    return NextResponse.json(await getTitleArtwork(title), { headers: { "Cache-Control": "private, max-age=3600" } });
  } catch {
    return NextResponse.json({ error: "Não foi possível carregar a capa." }, { status: 502 });
  }
}
