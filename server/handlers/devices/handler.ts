import { AppResponse as NextResponse } from "@/server/lib/http-response";
import { getApiAuth } from "@/lib/api-auth";
import { listUserDevices } from "@/lib/devices";

export async function GET(request: Request) {
  const auth = await getApiAuth(request);
  if (!auth) {
    return NextResponse.json(
      { success: false, error: "Não autorizado" },
      { status: 401 }
    );
  }

  try {
    const devices = await listUserDevices(auth.userId);
    return NextResponse.json({ success: true, data: devices });
  } catch (error: unknown) {
    const message = "Erro ao listar dispositivos";
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}
