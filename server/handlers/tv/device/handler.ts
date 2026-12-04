import { consumeRateLimit } from "@/lib/rate-limit";
import { AppResponse as NextResponse } from "@/server/lib/http-response";
import { createDeviceCode } from "@/lib/tv-device-flow";
import { z } from "zod";

const createDeviceSchema = z.object({
  deviceId: z.string().min(1, "deviceId é obrigatório").max(128),
  deviceName: z.string().max(100).default("WyzFlix TV"),
  platform: z
    .enum(["android-tv", "google-tv", "tizen", "webos", "tvos", "web", "desktop"])
    .default("android-tv"),
});

export async function POST(request: Request) {
  try {
    const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
    if (!await consumeRateLimit("tv-device:" + ip, 10, 60000)) return NextResponse.json({ error: "slow_down" }, { status: 429 });
    const body = await request.json();
    const validated = createDeviceSchema.parse(body);

    const baseUrl = new URL(request.url).origin;

    const result = await createDeviceCode({
      deviceId: validated.deviceId,
      deviceName: validated.deviceName,
      platform: validated.platform,
      baseUrl,
    });

    return NextResponse.json(result, { status: 200 });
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
