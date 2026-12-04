import { getAppOrigin } from "@/lib/app-origin";
import { getSelectedProfileId } from "@/lib/profile-security";
import { AppResponse as NextResponse } from "@/server/lib/http-response";
import { getSession } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { ObjectId } from "mongodb";
import { cookies  } from "@/server/middleware/request-context";
import crypto from "crypto";

export async function GET(request: Request) {
  const requestUrl = new URL(request.url);
  const origin = getAppOrigin(request);

  const code = requestUrl.searchParams.get("code");
  const state = requestUrl.searchParams.get("state");
  const error = requestUrl.searchParams.get("error");
  const errorDescription = requestUrl.searchParams.get("error_description");

  const cookieStore = await cookies();
  const savedState = cookieStore.get("discord_oauth_state")?.value;
  cookieStore.delete("discord_oauth_state");

  if (!state || !savedState || state !== savedState) {
    console.error("[Discord OAuth Callback Error] State de segurança inválido ou ausente (possível tentativa de CSRF)");
    return NextResponse.redirect(
      new URL("/configuracoes?tab=discord&error=csrf_state_invalid", origin)
    );
  }

  if (error || !code) {
    console.error("[Discord OAuth Callback Error]", { error, errorDescription });
    return NextResponse.redirect(
      new URL(`/configuracoes?tab=discord&error=${encodeURIComponent(error || "no_code")}`, origin)
    );
  }

  try {
    const session = await getSession();
    if (!session || !session.id || !ObjectId.isValid(session.id)) {
      return NextResponse.redirect(new URL("/auth", origin));
    }
    const activeProfileId = await getSelectedProfileId(session.id).catch(() => null);
    if (!activeProfileId) return NextResponse.redirect(new URL("/profiles", origin));

    const clientId =
      process.env["DISCORD_CLIENT_ID"] ||
      process.env["NEXT_PUBLIC_DISCORD_CLIENT_ID"] ||
      "1510901395346292736";
    const clientSecret = process.env["DISCORD_CLIENT_SECRET"];
    if (!clientSecret) {
      console.error("[Discord OAuth] DISCORD_CLIENT_SECRET não configurado nas variáveis de ambiente.");
      return NextResponse.redirect(new URL("/configuracoes?tab=discord&error=config_missing", origin));
    }

    const redirectUri = `${origin}/api/auth/discord/callback`;

    // Troca o código pelo token de acesso
    const tokenResponse = await fetch("https://discord.com/api/v10/oauth2/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        client_id: clientId,
        client_secret: clientSecret,
        grant_type: "authorization_code",
        code,
        redirect_uri: redirectUri,
      }),
    });

    if (!tokenResponse.ok) {
      const errorBody = await tokenResponse.text();
      console.error("[Discord OAuth] Token exchange failed:", tokenResponse.status, errorBody);
      return NextResponse.redirect(new URL("/configuracoes?tab=discord&error=token_failed", origin));
    }

    const tokenData = await tokenResponse.json();
    const accessToken = tokenData.access_token;

    // Buscar dados do usuário no Discord (@me)
    const userResponse = await fetch("https://discord.com/api/v10/users/@me", {
      headers: { Authorization: `Bearer ${accessToken}` },
    });

    if (!userResponse.ok) {
      console.error("[Discord OAuth] Failed to fetch @me user:", userResponse.status);
      return NextResponse.redirect(new URL("/configuracoes?tab=discord&error=user_fetch_failed", origin));
    }

    const discordUser = await userResponse.json();

    // Buscar servidores do usuário
    let userGuilds: any[] = [];
    try {
      const guildsRes = await fetch("https://discord.com/api/v10/users/@me/guilds", {
        headers: { Authorization: `Bearer ${accessToken}` },
      });
      if (guildsRes.ok) {
        const rawGuilds = await guildsRes.json();
        userGuilds = rawGuilds
          .filter((g: any) => {
            if (g.owner) return true;
            const perms = BigInt(g.permissions || "0");
            // 0x8 = ADMINISTRATOR, 0x20 = MANAGE_GUILD
            return (
              (perms & BigInt(0x8)) === BigInt(0x8) ||
              (perms & BigInt(0x20)) === BigInt(0x20)
            );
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
    } catch (gErr) {
      console.error("Erro ao buscar servidores do usuário:", gErr);
    }

    const db = await getDb();
    const existingUser = await db.collection("users").findOne({ _id: new ObjectId(session.id) });
    const existingDiscord = existingUser?.["discord"] || {};

    const avatarUrl = discordUser.avatar
      ? `https://cdn.discordapp.com/avatars/${discordUser.id}/${discordUser.avatar}.png`
      : "https://cdn.discordapp.com/embed/avatars/0.png";

    const discordData = {
      id: discordUser.id,
      username: discordUser.username,
      globalName: discordUser.global_name || discordUser.username,
      email: discordUser.email || null,
      avatar: avatarUrl,
      guilds: userGuilds,
      accessToken,
      refreshToken: tokenData.refresh_token || null,
      scope: tokenData.scope || null,
      tokenType: tokenData.token_type || "Bearer",
      expiresIn: tokenData.expires_in || 604800,
      activityStatusEnabled: existingDiscord.activityStatusEnabled !== undefined ? existingDiscord.activityStatusEnabled : true,
      showTime: existingDiscord.showTime !== undefined ? existingDiscord.showTime : true,
      showButtons: existingDiscord.showButtons !== undefined ? existingDiscord.showButtons : true,
      connectedAt: new Date().toISOString(),
    };

    // 1. Sempre salvar no nível raiz do usuário
    await db.collection("users").updateOne(
      { _id: new ObjectId(session.id) },
      { $set: { discord: discordData } }
    );

    // 2. Atualizar perfil ativo e perfis vinculados
    if (activeProfileId) {
      await db.collection("users").updateOne(
        { _id: new ObjectId(session.id), "profiles.id": activeProfileId },
        { $set: { "profiles.$.discord": discordData } }
      );
    }

    return NextResponse.redirect(
      new URL("/configuracoes?tab=discord&connected=true", origin)
    );
  } catch (err) {
    console.error("Erro no callback do Discord:", err);
    return NextResponse.redirect(
      new URL("/configuracoes?tab=discord&error=callback_error", origin)
    );
  }
}
