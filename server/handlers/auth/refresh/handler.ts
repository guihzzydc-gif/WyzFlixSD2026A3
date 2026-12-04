import { AppResponse as NextResponse } from "@/server/lib/http-response";
import { rotateRefreshToken } from "@/lib/devices";
import { z } from "zod";

const refreshSchema = z.object({
  refreshToken: z.string().min(1, "refreshToken é obrigatório").max(128),
});

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const validated = refreshSchema.parse(body);

    const result = await rotateRefreshToken(validated.refreshToken);

    if (!result) {
      return NextResponse.json(
        {
          error: "invalid_grant",
          message: "Refresh token inválido, expirado ou revogado.",
        },
        { status: 401 }
      );
    }

    return NextResponse.json(
      {
        accessToken: result.accessToken,
        refreshToken: result.refreshToken,
        tokenType: "Bearer",
        expiresIn: result.expiresIn,
      },
      { status: 200 }
    );
  } catch (error: unknown) {
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { error: "invalid_request", details: error.errors },
        { status: 400 }
      );
    }
    const message = "Erro ao renovar token";
    return NextResponse.json({ error: "server_error", message }, { status: 500 });
  }
}
