import { AppResponse as NextResponse } from "@/server/lib/http-response";
import { getSession } from "@/lib/auth";
import {
  getPendingDeviceCodeByUserCode,
  authorizeDeviceCode,
  denyDeviceCode,
  formatUserCode,
} from "@/lib/tv-device-flow";
import { z } from "zod";

const authorizeSchema = z.object({
  userCode: z.string().min(4),
  action: z.enum(["authorize", "deny"]).default("authorize"),
});

// GET: Consulta informações do dispositivo pendente para a tela de autorização Web
export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const code = searchParams.get("code");

  if (!code) {
    return NextResponse.json({ success: false, error: "Código ausente" }, { status: 400 });
  }

  const doc = await getPendingDeviceCodeByUserCode(code);
  if (!doc) {
    return NextResponse.json(
      { success: false, error: "Código inválido ou expirado" },
      { status: 404 }
    );
  }

  return NextResponse.json({
    success: true,
    data: {
      userCode: doc.userCodeDisplay,
      deviceName: doc.deviceName,
      platform: doc.platform,
      expiresAt: doc.expiresAt,
    },
  });
}

// POST: Autoriza ou nega o acesso do dispositivo pelo usuário autenticado via Web
export async function POST(request: Request) {
  const session = await getSession();
  if (!session || !session.id) {
    return NextResponse.json(
      { success: false, error: "Você precisa estar logado para autorizar um dispositivo." },
      { status: 401 }
    );
  }

  try {
    const body = await request.json();
    const validated = authorizeSchema.parse(body);

    if (validated.action === "deny") {
      await denyDeviceCode(validated.userCode);
      return NextResponse.json({
        success: true,
        message: "Dispositivo recusado com sucesso.",
      });
    }

    const updated = await authorizeDeviceCode(validated.userCode, session.id);
    if (!updated) {
      return NextResponse.json(
        { success: false, error: "Código inválido, expirado ou já utilizado." },
        { status: 400 }
      );
    }

    return NextResponse.json({
      success: true,
      message: "Dispositivo conectado com sucesso ao WyzFlix!",
      data: {
        deviceName: updated.deviceName,
        platform: updated.platform,
      },
    });
  } catch (error: unknown) {
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { success: false, error: "Dados inválidos", details: error.errors },
        { status: 400 }
      );
    }
    const message = "Erro ao autorizar";
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}
