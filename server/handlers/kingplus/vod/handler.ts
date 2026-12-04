import { AppResponse as NextResponse } from "@/server/lib/http-response";
import { getVodStreams, normalizeVod } from "@/lib/kingplus";
import { getApiAuth } from "@/lib/api-auth";
import { z } from "zod";
import { getMoviesPage } from "@/lib/kingplus.functions";

const querySchema = z.object({
  category_id: z.coerce.number().int().positive().optional(),
  page: z.coerce.number().int().min(1).max(1000000).optional(),
  pageSize: z.coerce.number().int().min(1).max(96).optional(),
  query: z.string().trim().max(120).optional(),
}).strict();

export async function GET(request: Request) {
  const auth = await getApiAuth(request);
  if (!auth?.profileId) return NextResponse.json({ error: "Desbloqueie um perfil para acessar o catálogo." }, { status: 401 });
  const query = querySchema.safeParse(Object.fromEntries(new URL(request.url).searchParams));
  if (!query.success) return NextResponse.json({ error: "Categoria inválida." }, { status: 400 });

  try {
    if (query.data.page !== undefined || query.data.pageSize !== undefined || query.data.query !== undefined) {
      if (query.data.category_id !== undefined) return NextResponse.json({ error: "Filtros incompatíveis." }, { status: 400 });
      const { page, pageSize, query: title } = query.data;
      const data = await getMoviesPage({ page, pageSize, query: title });
      return NextResponse.json({ success: true, data });
    }
    const vods = await getVodStreams(query.data.category_id);
    const items = vods
      .sort((a, b) => Number(b.added) - Number(a.added))
      .map(normalizeVod);
    return NextResponse.json({ success: true, data: items });
  } catch (error: unknown) {
    const message = "Unknown error";
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}
