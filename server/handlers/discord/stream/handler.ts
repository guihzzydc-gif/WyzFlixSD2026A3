import { AppResponse as NextResponse } from "@/server/lib/http-response";
import { startStream, stopStream, getStreamStatus } from "@/lib/discord-stream";
import { buildStreamUrl } from "@/lib/kingplus";
import { getSession } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { ObjectId } from "mongodb";
import { hasActiveSubscription, isUserDev } from "@/lib/subscription";

async function checkStreamAuth() {
  const session = await getSession();
  if (!session || !session.id || !ObjectId.isValid(session.id)) {
    return null;
  }
  const db = await getDb();
  const userDoc = await db.collection("users").findOne({ _id: new ObjectId(session.id) });
  if (!userDoc || !hasActiveSubscription(userDoc) || !isUserDev(userDoc)) {
    return null;
  }
  return { session, userDoc };
}

export async function GET() {
  const auth = await checkStreamAuth();
  if (!auth) {
    return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
  }

  try {
    const status = getStreamStatus();
    return NextResponse.json(status);
  } catch (error: any) {
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

export async function POST(request: Request) {
  const auth = await checkStreamAuth();
  if (!auth) {
    return NextResponse.json(
      { error: "Assinatura ativa necessária para transmitir no Discord" },
      { status: 403 }
    );
  }

  try {
    const body = await request.json();
    const { action, guildId, channelId, streamId, streamType = "vod", title, coverUrl, directStreamUrl, startTime } = body;

    if (action === "stop") {
      const status = await stopStream();
      return NextResponse.json({ success: true, status });
    }

    if (action === "start") {
      if (typeof guildId !== "string" || !/^\d{17,20}$/.test(guildId) ||
          typeof channelId !== "string" || !/^\d{17,20}$/.test(channelId)) {
        return NextResponse.json(
          { error: "guildId e channelId são obrigatórios" },
          { status: 400 }
        );
      }

      // FFmpeg follows its own redirects and nested playlists. Never give it a client-supplied URL.
      let finalStreamUrl: string;
      try { finalStreamUrl = buildStreamUrl(streamId, streamType); }
      catch { return NextResponse.json({ error: "streamId ou tipo invalido." }, { status: 400 }); }
      if (directStreamUrl !== undefined && directStreamUrl !== finalStreamUrl) {
        return NextResponse.json({ error: "Use um streamId do catalogo; URLs diretas nao sao aceitas." }, { status: 400 });
      }

      const status = await startStream({
        guildId,
        channelId,
        streamUrl: finalStreamUrl,
        title: title || "WyzFlix Transmission",
        coverUrl,
        streamId,
        startTime: typeof startTime === "number" ? startTime : undefined,
      });

      return NextResponse.json({ success: true, status });
    }

    return NextResponse.json({ error: "Ação inválida. Use 'start' ou 'stop'" }, { status: 400 });
  } catch (error: any) {
    console.error("Error in Discord Stream API:", error);
    return NextResponse.json(
      { error: "Erro ao processar transmissão do Discord" },
      { status: 500 }
    );
  }
}
