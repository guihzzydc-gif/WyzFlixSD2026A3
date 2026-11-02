import { getAppOrigin } from "@/lib/app-origin";
import { getSelectedProfileId } from "@/lib/profile-security";
import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { cookies } from "next/headers";
import crypto from "crypto";

export async function GET(request: Request) {
  const origin = getAppOrigin(request);

  try {
    const session = await getSession();
    if (!session) {
      return NextResponse.redirect(new URL("/auth", origin));
    }
    const profileId = await getSelectedProfileId(session.id).catch(() => null);
    if (!profileId) return NextResponse.redirect(new URL("/profiles", origin));

    const clientId = process.env["DISCORD_CLIENT_ID"] || process.env["NEXT_PUBLIC_DISCORD_CLIENT_ID"] || "1510901395346292736";
    // Escopos oficiais públicos e compatíveis com o Discord:
    // - identify: Acessar seu nome de usuário, avatar e ID
    // - email: Acessar seu endereço de e-mail
    // - guilds: Listar servidores
    // - guilds.join: Entrar no servidor oficial
    const scopes = ["identify", "email", "guilds", "guilds.join"].join(" ");
    const redirectUri = `${origin}/api/auth/discord/callback`;

    const state = crypto.randomBytes(24).toString("hex");
    const cookieStore = await cookies();
    cookieStore.set("discord_oauth_state", state, {
      httpOnly: true,
      secure: process.env["NODE_ENV"] === "production",
      sameSite: "lax",
      path: "/",
      maxAge: 600, // 10 minutos de validade
    });

    const discordAuthUrl = new URL("https://discord.com/oauth2/authorize");
    discordAuthUrl.searchParams.set("client_id", clientId);
    discordAuthUrl.searchParams.set("response_type", "code");
    discordAuthUrl.searchParams.set("redirect_uri", redirectUri);
    discordAuthUrl.searchParams.set("scope", scopes);
    discordAuthUrl.searchParams.set("state", state);
    discordAuthUrl.searchParams.set("prompt", "consent");

    return NextResponse.redirect(discordAuthUrl.toString());
  } catch (error: any) {
    console.error("Erro ao iniciar login com Discord:", error);
    return NextResponse.redirect(new URL("/configuracoes?tab=discord&error=oauth_init_failed", origin));
  }
}
