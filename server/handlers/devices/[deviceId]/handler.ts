import { AppResponse as NextResponse } from "@/server/lib/http-response";
import { getApiAuth } from "@/lib/api-auth";
import { revokeDevice } from "@/lib/devices";

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ deviceId: string }> }
) {
  const auth = await getApiAuth(request);
  if (!auth) {
    return NextResponse.json(
      { success: false, error: "Não autorizado" },
      { status: 401 }
    );
  }

  const { deviceId } = await params;
  if (!deviceId) {
    return NextResponse.json(
      { success: false, error: "deviceId é obrigatório" },
      { status: 400 }
    );
  }

  try {
    await revokeDevice(auth.userId, deviceId);
    return NextResponse.json({
      success: true,
      message: "Dispositivo revogado com sucesso.",
    });
  } catch (error: unknown) {
    const message = "Erro ao revogar dispositivo";
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}
