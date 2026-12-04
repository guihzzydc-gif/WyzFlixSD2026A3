import { AppResponse as NextResponse } from "@/server/lib/http-response";
import { getSession } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { ObjectId } from "mongodb";
import { getSelectedProfileId } from "@/lib/profile-security";

export async function GET() {
  try {
    const session = await getSession();
    if (!session) {
      return NextResponse.json({ error: "Não autenticado" }, { status: 401 });
    }

    let activeProfileId: string | null;
    try {
      activeProfileId = await getSelectedProfileId(session.id);
      if (!activeProfileId) return NextResponse.json({ error: "Selecione e desbloqueie um perfil." }, { status: 403 });
    } catch (error) {
      if (!(error instanceof Error) || error.message !== "PROFILE_LOCKED") throw error;
      return NextResponse.json({ error: "Desbloqueie o perfil para continuar.", requiresPin: true }, { status: 403 });
    }

    const db = await getDb();
    const user: any = await db.collection("users").findOne({ _id: new ObjectId(session.id) });
    const profile = user?.profiles?.find((p: any) => p.id === activeProfileId);

    const discordInfo = profile?.discord || user?.discord;
    const botToken = process.env["DISCORD_BOT_TOKEN"];
    const clientId = process.env["DISCORD_CLIENT_ID"] || process.env["NEXT_PUBLIC_DISCORD_CLIENT_ID"] || "1510901395346292736";

    // 1. Obter quais servidores o bot está presente
    const botGuildIds = new Set<string>();
    if (botToken) {
      try {
        const botGuildsRes = await fetch("https://discord.com/api/v10/users/@me/guilds", {
          headers: { Authorization: `Bot ${botToken}` },
          next: { revalidate: 0 },
        });
        if (botGuildsRes.ok) {
          const botGuilds = await botGuildsRes.json();
          if (Array.isArray(botGuilds)) {
            botGuilds.forEach((g: any) => botGuildIds.add(g.id));
          }
        }
      } catch (err) {
        console.error("Erro ao listar guilds do bot:", err);
      }
    }

    // 2. Obter quais servidores o selfbot está presente
    const selfbotGuildIds = new Set<string>();
    const userToken = process.env["DISCORD_USER_TOKEN"];
    if (userToken) {
      try {
        const selfbotRes = await fetch("https://discord.com/api/v10/users/@me/guilds", {
          headers: { Authorization: userToken },
          next: { revalidate: 0 },
        });
        if (selfbotRes.ok) {
          const selfbotGuilds = await selfbotRes.json();
          if (Array.isArray(selfbotGuilds)) {
            selfbotGuilds.forEach((g: any) => selfbotGuildIds.add(g.id));
          }
        }
      } catch (err) {
        console.error("Erro ao listar guilds do selfbot:", err);
      }
    }

    // 3. Obter servidores do usuário (Owner / Admin)
    let userGuilds: any[] = discordInfo?.guilds || [];

    if (discordInfo?.accessToken) {
      try {
        const userGuildsRes = await fetch("https://discord.com/api/v10/users/@me/guilds", {
          headers: { Authorization: `Bearer ${discordInfo.accessToken}` },
          next: { revalidate: 0 },
        });

        if (userGuildsRes.ok) {
          const rawGuilds = await userGuildsRes.json();
          if (Array.isArray(rawGuilds)) {
            userGuilds = rawGuilds
              .filter((g: any) => {
                if (g.owner) return true;
                const perms = BigInt(g.permissions || "0");
                return (perms & BigInt(0x8)) === BigInt(0x8) || (perms & BigInt(0x20)) === BigInt(0x20);
              })
              .map((g: any) => ({
                id: g.id,
                name: g.name,
                icon: g.icon ? `https://cdn.discordapp.com/icons/${g.id}/${g.icon}.png` : null,
                role: g.owner ? "OWNER" : "ADMIN",
                owner: g.owner === true,
                permissions: g.permissions,
              }));
          }
        }
      } catch (err) {
        console.error("Erro ao atualizar guilds do usuário:", err);
      }
    }

    // 4. Cruzar informações para adicionar `botInGuild` e `selfbotInGuild`
    let guilds = userGuilds.map((g: any) => ({
      ...g,
      botInGuild: botGuildIds.has(g.id),
      selfbotInGuild: selfbotGuildIds.has(g.id),
    }));

    return NextResponse.json({ guilds, clientId });
  } catch (error: any) {
    console.error("Erro ao listar servidores:", error);
    return NextResponse.json(
      { error: "Falha ao buscar servidores do Discord" },
      { status: 500 }
    );
  }
}
