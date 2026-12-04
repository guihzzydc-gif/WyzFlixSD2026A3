import { consumeRateLimit } from "@/lib/rate-limit";
import { AppResponse as NextResponse } from "@/server/lib/http-response";
import { getSession } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { ObjectId } from "mongodb";
import { cookies  } from "@/server/middleware/request-context";
import { getSelectedProfileId } from "@/lib/profile-security";
import { canManageDiscordGuild } from "@/lib/discord-permissions";

const WEBHOOK_URL =
  process.env["DISCORD_REQUEST_ACCESS_WEBHOOK_URL"] ||
  process.env["DISCORD_ADMIN_WEBHOOK_URL"] ||
  "";

export async function POST(request: Request) {
  try {
    const session = await getSession();
    if (!session) {
      return NextResponse.json({ error: "Não autenticado" }, { status: 401 });
    }

    const { guildId, guildName } = await request.json();
    if (typeof guildId !== "string" || !/^\d{17,20}$/.test(guildId) || (guildName !== undefined && (typeof guildName !== "string" || guildName.length > 100))) {
      return NextResponse.json({ error: "guildId é obrigatório" }, { status: 400 });
    }

    if (!await consumeRateLimit("discord-access:" + session.id, 3, 3600000)) return NextResponse.json({ error: "Muitas solicitacoes." }, { status: 429 });
    const activeProfileId = await getSelectedProfileId(session.id).catch(() => null);

    const db = await getDb();
    const user: any = await db.collection("users").findOne({ _id: new ObjectId(session.id) });
    if (!await canManageDiscordGuild(user, activeProfileId, guildId)) {
      return NextResponse.json({ error: "Acesso negado ao servidor Discord." }, { status: 403 });
    }
    const profile = user?.profiles?.find((p: any) => p.id === activeProfileId);

    const botToken = process.env["DISCORD_BOT_TOKEN"];
    const userToken = process.env["DISCORD_USER_TOKEN"];

    let inviteUrl = "";
    let inviteCode = "";

    // 1. Tentar gerar convite permanente do servidor usando o Bot
    if (botToken) {
      try {
        const channelsRes = await fetch(`https://discord.com/api/v10/guilds/${guildId}/channels`, {
          headers: { Authorization: `Bot ${botToken}` },
        });

        if (channelsRes.ok) {
          const channels = await channelsRes.json();
          if (Array.isArray(channels) && channels.length > 0) {
            // Selecionar o primeiro canal de texto ou voz
            const targetChannel = channels.find((c: any) => c.type === 0 || c.type === 2) || channels[0];
            if (targetChannel?.id) {
              const inviteRes = await fetch(`https://discord.com/api/v10/channels/${targetChannel.id}/invites`, {
                method: "POST",
                headers: {
                  Authorization: `Bot ${botToken}`,
                  "Content-Type": "application/json",
                },
                body: JSON.stringify({
                  max_age: 0, // Permanente
                  max_uses: 0, // Ilimitado
                  unique: true,
                }),
              });

              if (inviteRes.ok) {
                const inviteData = await inviteRes.json();
                inviteCode = inviteData.code;
                inviteUrl = `https://discord.gg/${inviteData.code}`;
              }
            }
          }
        }
      } catch (err) {
        console.error("Erro ao gerar convite via bot:", err);
      }
    }

    // 2. Se tivermos convite e token de selfbot, tentar auto-join via API
    if (inviteCode && userToken) {
      try {
        await fetch(`https://discord.com/api/v10/invites/${inviteCode}`, {
          method: "POST",
          headers: {
            Authorization: userToken,
            "Content-Type": "application/json",
          },
        });
      } catch (joinErr) {
        console.warn("Tentativa de auto-join do self-bot:", joinErr);
      }
    }

    // 3. Enviar notificação rica no Discord Webhook
    const discordProfile = profile?.discord || user?.discord;
    const requesterName = discordProfile?.globalName || discordProfile?.username || profile?.name || user?.name || "Usuário WyzFlix";
    const requesterId = discordProfile?.id || "N/A";
    const requesterEmail = discordProfile?.email || user?.email || "N/A";

    const embedPayload = {
      username: "WyzFlix Self-bot Manager",
      avatar_url: "https://raw.githubusercontent.com/wyzflix/assets/main/logo.png",
      embeds: [
        {
          title: "📥 Nova Solicitação de Acesso (Self-bot)",
          description: "Um administrador solicitou a entrada da conta de transmissão (**self-bot**) no servidor.",
          color: 0xf59e0b, // Amber color #f59e0b
          fields: [
            {
              name: "🏢 Servidor",
              value: `**${guildName || "Servidor Discord"}**\n\`ID: ${guildId}\``,
              inline: true,
            },
            {
              name: "👤 Solicitante",
              value: `**${requesterName}**\n\`ID: ${requesterId}\`\n*${requesterEmail}*`,
              inline: true,
            },
            {
              name: "🔗 Convite Permanente",
              value: inviteUrl
                ? `[**Entrar no Servidor (${inviteUrl})**](${inviteUrl})`
                : "⚠️ *Não foi possível criar convite automático. Verifique permissões do bot no servidor.*",
              inline: false,
            },
          ],
          footer: {
            text: "WyzFlix · Transmissão Discord",
          },
          timestamp: new Date().toISOString(),
        },
      ],
    };

    if (WEBHOOK_URL) {
      const webhookRes = await fetch(WEBHOOK_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(embedPayload),
      });

      if (!webhookRes.ok) {
        console.warn("Webhook Discord retornou status:", webhookRes.status);
      }
    } else {
      console.warn("[request-access] Webhook do Discord não configurado nas variáveis de ambiente.");
    }

    return NextResponse.json({
      success: true,
      inviteUrl,
      message: "Solicitação enviada com sucesso ao administrador.",
    });
  } catch (error: any) {
    console.error("Erro ao solicitar acesso do selfbot:", error);
    return NextResponse.json(
      { error: "Erro ao processar solicitação de acesso" },
      { status: 500 }
    );
  }
}
