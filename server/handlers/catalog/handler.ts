import { AppResponse as NextResponse } from "@/server/lib/http-response";
import { z } from "zod";
import { getApiAuth } from "@/lib/api-auth";
import { loadCatalog } from "@/lib/catalog";
import { consumeRateLimit } from "@/lib/rate-limit";

const querySchema = z.object({ type: z.enum(["movies", "series", "anime", "all"]).default("movies") }).strict();

export async function GET(request: Request) {
  const auth = await getApiAuth(request);
  if (!auth?.profileId) return NextResponse.json({ error: "Selecione e desbloqueie um perfil." }, { status: 401 });
  const query = querySchema.safeParse(Object.fromEntries(new URL(request.url).searchParams));
  if (!query.success) return NextResponse.json({ error: "Catálogo inválido." }, { status: 400 });
  if (!await consumeRateLimit(`catalog:${auth.userId}`, 30, 5 * 60 * 1000)) {
    return NextResponse.json({ error: "Aguarde antes de carregar o catálogo novamente." }, { status: 429 });
  }
  try {
    return NextResponse.json(await loadCatalog(query.data.type));
  } catch {
    return NextResponse.json({ error: "Não foi possível carregar o catálogo do provedor." }, { status: 503 });
  }
}
