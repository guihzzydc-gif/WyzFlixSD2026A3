import { getSelectedProfileId } from "@/lib/profile-security";
import { canManageDiscordGuild, isDiscordId } from "@/lib/discord-permissions";
import { AppResponse as NextResponse } from "@/server/lib/http-response";
import { getSession } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { ObjectId } from "mongodb";
import { isUserDev } from "@/lib/subscription";

export async function GET(request: Request) {
  try {
    const session = await getSession();
    if (!session || !session.id || !ObjectId.isValid(session.id)) {
      return NextResponse.json({ error: "Não autenticado" }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const guildId = searchParams.get("guildId");

    if (!isDiscordId(guildId)) {
      return NextResponse.json({ error: "guildId é obrigatório" }, { status: 400 });
    }

    const db = await getDb();
    const userDoc: any = await db.collection("users").findOne({ _id: new ObjectId(session.id) });
    if (!userDoc) {
      return NextResponse.json({ error: "Usuário não encontrado" }, { status: 404 });
    }

    const profileId = await getSelectedProfileId(session.id).catch(() => null);
    const hasGuildPermission = await canManageDiscordGuild(userDoc, profileId, guildId);

    if (!hasGuildPermission) {
      return NextResponse.json(
        { error: "Acesso negado. Apenas administradores do servidor podem consultar o status do bot." },
        { status: 403 }
      );
    }

    const botToken = process.env["DISCORD_BOT_TOKEN"];
    const userToken = process.env["DISCORD_USER_TOKEN"];
    const clientId = process.env["DISCORD_CLIENT_ID"] || process.env["NEXT_PUBLIC_DISCORD_CLIENT_ID"] || "1510901395346292736";

    let botInGuild = false;
    let selfbotInGuild = false;
    let channels: any[] = [];
    let roles: any[] = [];
    let guildData: any = null;

    // 1. Verificar se o Selfbot está no servidor
    if (userToken) {
      try {
        const userGuildsRes = await fetch("https://discord.com/api/v10/users/@me/guilds", {
          headers: { Authorization: userToken },
          next: { revalidate: 0 },
        });
        if (userGuildsRes.ok) {
          const userGuilds = await userGuildsRes.json();
          if (Array.isArray(userGuilds)) {
            selfbotInGuild = userGuilds.some((g: any) => g.id === guildId);
          }
        }
      } catch (selfErr) {
        console.warn("Erro ao verificar selfbot no guild:", selfErr);
      }
    }

    // 2. Verificar se o Bot principal está no servidor
    if (botToken) {
      const guildRes = await fetch(`https://discord.com/api/v10/guilds/${guildId}`, {
        headers: { Authorization: `Bot ${botToken}` },
        next: { revalidate: 0 },
      });

      if (guildRes.ok) {
        botInGuild = true;
        guildData = await guildRes.json();

        // 3. Buscar canais do servidor
        const channelsRes = await fetch(`https://discord.com/api/v10/guilds/${guildId}/channels`, {
          headers: { Authorization: `Bot ${botToken}` },
          next: { revalidate: 0 },
        });

        if (channelsRes.ok) {
          const rawChannels = await channelsRes.json();
          if (Array.isArray(rawChannels)) {
            // Type 0 = GUILD_TEXT, Type 2 = GUILD_VOICE, Type 13 = GUILD_STAGE_VOICE
            channels = rawChannels
              .map((c: any) => ({
                id: c.id,
                name: c.name,
                type: c.type,
                position: c.position,
                isVoice: c.type === 2 || c.type === 13,
                isText: c.type === 0,
              }))
              .sort((a, b) => a.position - b.position);
          }
        }

        // 4. Buscar cargos do servidor
        const rolesRes = await fetch(`https://discord.com/api/v10/guilds/${guildId}/roles`, {
          headers: { Authorization: `Bot ${botToken}` },
          next: { revalidate: 0 },
        });

        if (rolesRes.ok) {
          const rawRoles = await rolesRes.json();
          if (Array.isArray(rawRoles)) {
            // Excluir @everyone e ordenar por posição
            roles = rawRoles
              .filter((r: any) => r.name !== "@everyone")
              .map((r: any) => ({
                id: r.id,
                name: r.name,
                color: r.color ? `#${r.color.toString(16).padStart(6, "0")}` : null,
                position: r.position,
              }))
              .sort((a, b) => b.position - a.position);
          }
        }
      }
    }

    // 5. Buscar configuração salva no MongoDB
    const config = await db.collection("discord_guild_configs").findOne({ guildId });

    return NextResponse.json({
      botInGuild,
      selfbotInGuild,
      clientId,
      guild: guildData,
      channels,
      roles,
      config: config || {
        voiceChannelId: "",
        announcementChannelId: "",
        voteRoles: [],
        streamRoles: [],
        managerRoles: [],
      },
    });
  } catch (error: any) {
    console.error("Erro ao verificar status do servidor:", error);
    return NextResponse.json(
      { error: "Erro ao consultar status do bot" },
      { status: 500 }
    );
  }
}
