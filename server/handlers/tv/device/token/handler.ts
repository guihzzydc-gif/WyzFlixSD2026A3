import { AppResponse as NextResponse } from "@/server/lib/http-response";
import { pollDeviceToken } from "@/lib/tv-device-flow";
import {
  generateOpaqueRefreshToken,
  createDeviceAccessToken,
} from "@/lib/device-tokens";
import { registerOrUpdateDevice } from "@/lib/devices";
import { z } from "zod";

const tokenRequestSchema = z.object({
  deviceCode: z.string().min(1, "deviceCode é obrigatório").max(128),
});

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const validated = tokenRequestSchema.parse(body);

    const pollResult = await pollDeviceToken(validated.deviceCode);

    if ("error" in pollResult) {
      const status =
        pollResult.error === "access_denied"
          ? 403
          : pollResult.error === "slow_down"
            ? 429
            : 400;

      return NextResponse.json(
        {
          error: pollResult.error,
          interval: pollResult.interval,
        },
        { status }
      );
    }

    // Autorização concluída: gera os tokens definitivos
    const refreshToken = generateOpaqueRefreshToken();
    const accessToken = await createDeviceAccessToken(
      pollResult.userId,
      pollResult.deviceId
    );

    // Registra o dispositivo e armazena o hash do refresh token
    await registerOrUpdateDevice(
      pollResult.userId,
      pollResult.deviceId,
      pollResult.deviceName,
      pollResult.platform,
      refreshToken
    );

    return NextResponse.json(
      {
        accessToken,
        refreshToken,
        tokenType: "Bearer",
        expiresIn: 3600,
        userId: pollResult.userId,
        deviceId: pollResult.deviceId,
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
    const message = "Erro interno";
    return NextResponse.json({ error: "server_error", message }, { status: 500 });
  }
}
