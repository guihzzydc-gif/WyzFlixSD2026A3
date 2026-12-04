import { AppResponse as NextResponse } from "@/server/lib/http-response";
import { getSeriesList, normalizeSeries } from "@/lib/kingplus";
import { getApiAuth } from "@/lib/api-auth";
import { z } from "zod";

const querySchema = z.object({ category_id: z.coerce.number().int().positive().optional() }).strict();

export async function GET(request: Request) {
  const auth = await getApiAuth(request);
  if (!auth?.profileId) return NextResponse.json({ error: "Desbloqueie um perfil para acessar o catálogo." }, { status: 401 });
  const query = querySchema.safeParse(Object.fromEntries(new URL(request.url).searchParams));
  if (!query.success) return NextResponse.json({ error: "Categoria inválida." }, { status: 400 });

  try {
    const series = await getSeriesList(query.data.category_id);
    const items = series
      .sort((a, b) => Number(b.added) - Number(a.added))
      .map(normalizeSeries);
    return NextResponse.json({ success: true, data: items });
  } catch (error: unknown) {
    const message = "Unknown error";
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}
