import { ensureUserEmailIndex } from "@/lib/user-indexes";
import { AppResponse as NextResponse } from "@/server/lib/http-response";
import { getDb } from "@/lib/db";
import { generateSessionToken, createSession } from "@/lib/auth";
import { ObjectId } from "mongodb";
import { cookies  } from "@/server/middleware/request-context";
import crypto from "crypto";
import { getSubscriptionInfo, isUserDev } from "@/lib/subscription";
import { publicDiscord, publicProfile } from "@/lib/public-user";
import { consumeRateLimit } from "@/lib/rate-limit";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { code } = body;

    if (!code || typeof code !== "string" || code.length > 2048) {
      return NextResponse.json(
        { error: "Código de autorização do Discord não fornecido." },
        { status: 400 }
      );
    }

    if (!await consumeRateLimit("discord-activity:exchange", 120, 60000)) {
      return NextResponse.json({ error: "Muitas tentativas." }, { status: 429 });
    }
    const clientId =
      process.env["DISCORD_CLIENT_ID"] ||
      process.env["NEXT_PUBLIC_DISCORD_CLIENT_ID"] ||
      "1510901395346292736";
    const clientSecret = process.env["DISCORD_CLIENT_SECRET"];
    if (!clientSecret) {
      console.error("[Discord Activity Auth] DISCORD_CLIENT_SECRET não configurado nas variáveis de ambiente.");
      return NextResponse.json(
        { error: "Configuração do Discord ausente no servidor." },
        { status: 500 }
      );
    }

    // 1. Troca o código OAuth pelo access_token do Discord
    const tokenResponse = await fetch("https://discord.com/api/v10/oauth2/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        client_id: clientId,
        client_secret: clientSecret,
        grant_type: "authorization_code",
        code,
      }),
    });

    if (!tokenResponse.ok) {
      console.error("[Discord Activity Auth] Token exchange failed:", tokenResponse.status);
      return NextResponse.json(
        { error: "Falha na troca de código com o Discord." },
        { status: 401 }
      );
    }

    const tokenData = await tokenResponse.json();
    const accessToken = tokenData.access_token;

    // 2. Busca os dados do usuário autenticado no Discord (@me)
    const userResponse = await fetch("https://discord.com/api/v10/users/@me", {
      headers: { Authorization: `Bearer ${accessToken}` },
    });

    if (!userResponse.ok) {
      return NextResponse.json(
        { error: "Não foi possível obter os dados do usuário no Discord." },
        { status: 500 }
      );
    }

    const discordUser = await userResponse.json();
    if (typeof discordUser.id !== "string" || !/^\d{17,20}$/.test(discordUser.id)) {
      return NextResponse.json({ error: "Identidade Discord invalida." }, { status: 401 });
    }
    await ensureUserEmailIndex();
    const db = await getDb();

    const avatarUrl = discordUser.avatar
      ? `https://cdn.discordapp.com/avatars/${discordUser.id}/${discordUser.avatar}.png`
      : "https://cdn.discordapp.com/embed/avatars/0.png";

    const discordData = {
      id: discordUser.id,
      username: discordUser.username,
      globalName: discordUser.global_name || discordUser.username,
      email: discordUser.email || null,
      avatar: avatarUrl,
      accessToken,
      refreshToken: tokenData.refresh_token || null,
      connectedAt: new Date().toISOString(),
      activityLastUsedAt: new Date().toISOString(),
    };

    // 3. Procura o usuário no WyzFlix pelo Discord ID ou E-mail (somente se e-mail verificado)
    const query: any = {
      $or: [
        { "discord.id": discordUser.id },
        { "profiles.discord.id": discordUser.id },
      ],
    };

    if (discordUser.email && discordUser.verified === true) {
      query.$or.push({ email: discordUser.email.toLowerCase() });
    }

    let userDoc = await db.collection("users").findOne(query);
    if (userDoc?.["isSuspended"]) return NextResponse.json({ error: "Conta suspensa." }, { status: 403 });

    let userId: string;
    let userName = discordUser.global_name || discordUser.username || "Usuário Discord";
    let userEmail = discordUser.verified === true && typeof discordUser.email === "string"
      ? discordUser.email.toLowerCase() : `discord_${discordUser.id}@wyzflix.invalid`;
    let activeProfileId: string;

    if (!userDoc) {
      // 4. Cria automaticamente um novo usuário WyzFlix vinculado ao Discord
      const defaultProfileId = crypto.randomUUID();
      activeProfileId = defaultProfileId;

      const newUserDoc = {
        name: userName,
        email: userEmail.toLowerCase(),
        password: "", // Login via Discord
        role: "user",
        isSuspended: false,
        createdAt: new Date(),
        discord: discordData,
        profiles: [
          {
            id: defaultProfileId,
            name: userName,
            avatarUrl: avatarUrl,
            createdAt: new Date().toISOString(),
            discord: discordData,
          },
        ],
      };

      const insertResult = await db.collection("users").insertOne(newUserDoc);
      userId = insertResult.insertedId.toString();
      userDoc = { ...newUserDoc, _id: insertResult.insertedId };
    } else {
      userId = userDoc._id.toString();
      userName = userDoc["name"] || userName;
      userEmail = userDoc["email"] || userEmail;

      // Atualiza os dados do Discord do usuário existente
      await db.collection("users").updateOne(
        { _id: userDoc._id },
        {
          $set: {
            discord: discordData,
            "profiles.$[elem].discord": discordData,
          },
        },
        {
          arrayFilters: [{ "elem.discord.id": discordUser.id }],
        }
      );

      // Define perfil ativo (primeiro perfil do usuário ou cria um se vazio)
      const userProfiles = (userDoc["profiles"] as any[]) || [];
      if (userProfiles.length > 0) {
        const matchingProfile = userProfiles.find((p: any) => p.discord?.id === discordUser.id);
        activeProfileId = matchingProfile ? matchingProfile.id : userProfiles[0].id;
      } else {
        activeProfileId = crypto.randomUUID();
        const newProfile = {
          id: activeProfileId,
          name: userName,
          avatarUrl: avatarUrl,
          createdAt: new Date().toISOString(),
          discord: discordData,
        };
        await db.collection("users").updateOne(
          { _id: userDoc._id },
          { $set: { profiles: [newProfile] } }
        );
        userDoc["profiles"] = [newProfile];
      }
    }

    // 5. Gera a sessão WyzFlix e os cookies SameSite=None para iframe
    const wyzToken = await createSession(userId, userEmail, userName, true);

    const cookieStore = await cookies();
    cookieStore.set("wyz_profile_id", activeProfileId, {
      httpOnly: true,
      secure: true,
      sameSite: "none",
      path: "/",
      maxAge: 30 * 24 * 60 * 60,
    });

    const isDev = isUserDev(userDoc);
    const subInfo = getSubscriptionInfo(userDoc);

    const profilesList = (userDoc["profiles"] as any[]) || [];
    const activeProfile = profilesList.find((p: any) => p.id === activeProfileId) || {
      id: activeProfileId,
      name: userName,
      avatarUrl,
    };

    return NextResponse.json({
      success: true,
      access_token: accessToken,
      token_type: tokenData.token_type || "Bearer",
      expires_in: tokenData.expires_in,
      wyzToken,
      user: {
        id: userId,
        name: userName,
        email: userEmail,
        role: userDoc["role"] || "user",
        isDev,
        isSuspended: Boolean(userDoc["isSuspended"]),
        subscription: subInfo,
        hasActiveSubscription: subInfo.hasActiveSubscription,
        discord: publicDiscord(discordData),
        profiles: profilesList.map(profile => publicProfile(profile)),
        activeProfileId,
      },
      profile: publicProfile(activeProfile),
    });
  } catch (error: any) {
    if (error?.code === 11000) return NextResponse.json({ error: "E-mail ja cadastrado." }, { status: 409 });
    console.error("[Discord Activity Token Error]", error);
    return NextResponse.json(
      { error: "Erro interno ao processar autorização da Activity." },
      { status: 500 }
    );
  }
}
