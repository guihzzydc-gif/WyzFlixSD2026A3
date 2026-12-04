import { AppResponse as NextResponse } from "@/server/lib/http-response";
import { getVoiceChannels } from "@/lib/discord-stream";
import { getSession } from "@/lib/auth";
import { getSelectedProfileId } from "@/lib/profile-security";
import { canManageDiscordGuild, isDiscordId } from "@/lib/discord-permissions";
import { getDb } from "@/lib/db";
import { ObjectId } from "mongodb";

export async function GET(request: Request) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "Não autenticado" }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const guildId = searchParams.get("guildId");

  if (!isDiscordId(guildId)) {
    return NextResponse.json({ error: "guildId é obrigatório" }, { status: 400 });
  }

  try {
    const profileId = await getSelectedProfileId(session.id).catch(() => null);
    const user = await (await getDb()).collection("users").findOne({ _id: new ObjectId(session.id) });
    if (!await canManageDiscordGuild(user, profileId, guildId)) {
      return NextResponse.json({ error: "Acesso negado ao servidor Discord." }, { status: 403 });
    }
    const channels = await getVoiceChannels(guildId);
    return NextResponse.json({ channels });
  } catch (error: any) {
    console.error(`Error listing voice channels for guild ${guildId}:`, error);
    return NextResponse.json(
      { error: "Falha ao buscar canais de voz do servidor" },
      { status: 500 }
    );
  }
}
