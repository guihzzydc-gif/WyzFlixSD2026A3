import { getSelectedProfileId } from "@/lib/profile-security";
import { canManageDiscordGuild, isDiscordId } from "@/lib/discord-permissions";
import { AppResponse as NextResponse } from "@/server/lib/http-response";
import { getSession } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { ObjectId } from "mongodb";
import { isUserDev } from "@/lib/subscription";

export async function POST(request: Request) {
  try {
    const session = await getSession();
    if (!session || !session.id || !ObjectId.isValid(session.id)) {
      return NextResponse.json({ error: "Não autenticado" }, { status: 401 });
    }

    const body = await request.json();
    const { guildId, voiceChannelId, announcementChannelId, voteRoles, streamRoles, managerRoles } = body;

    if (typeof guildId !== "string" || !/^\d{17,20}$/.test(guildId)) {
      return NextResponse.json({ error: "guildId é obrigatório" }, { status: 400 });
    }

    const db = await getDb();
    const userDoc: any = await db.collection("users").findOne({ _id: new ObjectId(session.id) });
    if (!userDoc) {
      return NextResponse.json({ error: "Usuário não encontrado" }, { status: 404 });
    }

    // Permite desenvolvedores globais ou administradores/donos comprovados do servidor Discord
    const profileId = await getSelectedProfileId(session.id).catch(() => null);
    const hasGuildPermission = await canManageDiscordGuild(userDoc, profileId, guildId);

    if (!hasGuildPermission) {
      return NextResponse.json(
        { error: "Apenas administradores do servidor do Discord podem alterar estas configurações." },
        { status: 403 }
      );
    }

    await db.collection("discord_guild_configs").updateOne(
      { guildId },
      {
        $set: {
          guildId,
          voiceChannelId: voiceChannelId !== undefined ? String(voiceChannelId) : "",
          announcementChannelId: announcementChannelId !== undefined ? String(announcementChannelId) : "",
          voteRoles: Array.isArray(voteRoles) ? voteRoles.map(String) : [],
          streamRoles: Array.isArray(streamRoles) ? streamRoles.map(String) : [],
          managerRoles: Array.isArray(managerRoles) ? managerRoles.map(String) : [],
          updatedAt: new Date().toISOString(),
          updatedBy: session.id,
        },
      },
      { upsert: true }
    );

    return NextResponse.json({ success: true, message: "Configurações do servidor salvas com sucesso!" });
  } catch (error: any) {
    console.error("Erro ao salvar configuração do servidor:", error);
    return NextResponse.json(
      { error: "Erro ao salvar configurações" },
      { status: 500 }
    );
  }
}
