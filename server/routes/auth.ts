import { Router } from "express";
import bcrypt from "bcryptjs";
import crypto, { createHmac, randomInt, randomUUID, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { getDb } from "../../lib/db";
import { jwtKey } from "../../lib/jwt-key";
import { isValidPassword } from "../../lib/password-policy";
import { sendSignupEmail } from "../../lib/email";
import { ensureUserEmailIndex } from "../../lib/user-indexes";
import { extractRequestToken, issueSessionJwt, requireAuth, revokeSessionJwt } from "../middleware/auth";

export const authRouter = Router();

const signupSchema = z.object({
  name: z.string().trim().max(50).optional().default(""),
  email: z.string().trim().toLowerCase().max(255).email(),
  password: z.string().refine(isValidPassword),
}).strict();

const loginSchema = z.object({
  email: z.string().trim().toLowerCase().max(255).email(),
  password: z.string().min(1).max(72),
}).strict();

function setSessionCookie(res: any, token: string) {
  res.cookie("wyz_session", token, {
    httpOnly: true,
    secure: process.env["NODE_ENV"] === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 30 * 24 * 60 * 60 * 1000,
  });
}

// POST /api/auth/signup -> Inicia o cadastro, gera código de 6 dígitos e grava na coleção "signup_verifications"
authRouter.post("/signup", async (req, res) => {
  const parsed = signupSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: "Informe nome, e-mail válido e senha (8+ caracteres, máx. 72 bytes)." });
  }

  try {
    const { name, email, password } = parsed.data;
    const db = await getDb();
    const existing = await db.collection("users").findOne({ email });
    if (existing) {
      return res.status(409).json({ error: "Este e-mail já está cadastrado." });
    }

    // Índice TTL: o MongoDB apaga automaticamente o registro assim que "expiresAt" vencer
    const challenges = db.collection("signup_verifications");
    await challenges.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 });

    // Código numérico de 6 dígitos enviado ao e-mail do usuário
    const code = randomInt(100000, 1000000).toString();
    // challengeId: ID único temporário deste processo de cadastro antes da conta existir em "users"
    const challengeId = randomUUID();
    await challenges.insertOne({
      challengeId,
      email,
      name,
      password: await bcrypt.hash(password, 10), // Salva a senha já criptografada (nunca em texto puro)
      // codeHash: assinatura HMAC-SHA256 do (challengeId + código) para não guardar o código puro no banco
      codeHash: createHmac("sha256", jwtKey).update(`${challengeId}:${code}`).digest("hex"),
      attempts: 0, // Contador de tentativas erradas (limite de 5)
      expiresAt: new Date(Date.now() + 15 * 60 * 1000), // Expira em 15 minutos
    });

    await sendSignupEmail({ to: email, code, userName: name }).catch(() => null);
    res.cookie("wyz_signup", challengeId, { httpOnly: true, sameSite: "lax", path: "/", maxAge: 3600 * 1000 });
    return res.status(201).json({ success: true, requiresVerification: true, challengeId });
  } catch {
    return res.status(500).json({ error: "Erro ao iniciar cadastro" });
  }
});

// POST /api/auth/confirm-email -> Valida o código de 6 dígitos, cria o usuário em "users" e emite o JWT
authRouter.post("/confirm-email", async (req, res) => {
  // challengeId identifica qual cadastro pendente está sendo confirmado (vem do cookie ou do body)
  const challengeId = req.cookies?.["wyz_signup"] || req.body?.challengeId;
  const code = String(req.body?.code || "");
  if (typeof challengeId !== "string" || !/^\d{6}$/.test(code)) {
    return res.status(400).json({ error: "challengeId e código de 6 dígitos são obrigatórios." });
  }

  try {
    const db = await getDb();
    const challenges = db.collection("signup_verifications");
    // Só aceita o desafio se ainda não expirou e teve menos de 5 tentativas erradas
    const challenge = await challenges.findOne({ challengeId, expiresAt: { $gt: new Date() }, attempts: { $lt: 5 } });
    if (!challenge) {
      return res.status(400).json({ error: "Desafio inválido ou expirado." });
    }

    // Recalcula o HMAC-SHA256 com o código digitado e compara em tempo constante (timingSafeEqual evita timing attack)
    const expectedHash = createHmac("sha256", jwtKey).update(`${challengeId}:${code}`).digest("hex");
    if (!timingSafeEqual(Buffer.from(String(challenge["codeHash"]), "hex"), Buffer.from(expectedHash, "hex"))) {
      await challenges.updateOne({ _id: challenge._id }, { $inc: { attempts: 1 } });
      return res.status(400).json({ error: "Código inválido." });
    }

    await ensureUserEmailIndex();
    await challenges.deleteOne({ _id: challenge._id });

    const inserted = await db.collection("users").insertOne({
      name: challenge["name"] || "Usuário",
      email: challenge["email"],
      password: challenge["password"],
      role: "user",
      profiles: [{ id: randomUUID(), name: challenge["name"] || "Principal", avatarUrl: null }],
      sessionVersion: 0,
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    const token = await issueSessionJwt(inserted.insertedId.toString(), String(challenge["email"]), String(challenge["name"] || "Usuário"));
    setSessionCookie(res, token);
    return res.status(201).json({ success: true, token });
  } catch {
    return res.status(500).json({ error: "Erro ao confirmar e-mail" });
  }
});

// POST /api/auth/login -> Autentica com e-mail/senha (bcrypt) na coleção "users" e retorna o JWT
authRouter.post("/login", async (req, res) => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: "E-mail e senha válidos são obrigatórios." });
  }

  try {
    const { email, password } = parsed.data;
    const db = await getDb();
    const user = await db.collection("users").findOne({ email });
    if (!user || typeof user["password"] !== "string") {
      return res.status(401).json({ error: "Credenciais inválidas" });
    }

    const isMatch = await bcrypt.compare(password, user["password"]);
    if (!isMatch) {
      return res.status(401).json({ error: "Credenciais inválidas" });
    }

    if (user["isSuspended"]) {
      return res.status(403).json({ error: "Conta suspensa" });
    }

    const token = await issueSessionJwt(user._id.toString(), String(user["email"]), String(user["name"] || ""));
    setSessionCookie(res, token);
    return res.json({
      success: true,
      token,
      user: { id: user._id.toString(), name: user["name"], email: user["email"], role: user["role"] || "user" },
    });
  } catch {
    return res.status(500).json({ error: "Erro ao realizar login" });
  }
});

// POST /api/auth/logout -> Revoga o JWT atual em "revoked_sessions" e limpa os cookies
authRouter.post("/logout", async (req, res) => {
  const token = extractRequestToken(req);
  if (token) {
    await revokeSessionJwt(token);
  }
  res.clearCookie("wyz_session", { path: "/" });
  res.clearCookie("wyz_profile_id", { path: "/" });
  return res.json({ success: true, message: "Sessão encerrada com sucesso" });
});

// GET /api/auth/me -> Retorna os dados do usuário autenticado via middleware requireAuth
authRouter.get("/me", requireAuth, (req, res) => {
  const { userId, email, name, profileId, userDoc } = req.auth!;
  return res.json({
    success: true,
    user: {
      id: userId,
      email,
      name,
      role: userDoc["role"] || "user",
      activeProfileId: profileId,
    },
  });
});

// GET /api/auth/discord/login -> Inicia autenticação externa Discord OAuth2 com cookie anti-CSRF (state)
authRouter.get("/discord/login", (req, res) => {
  const clientId = process.env["DISCORD_CLIENT_ID"] || process.env["NEXT_PUBLIC_DISCORD_CLIENT_ID"] || "1510901395346292736";
  const origin = process.env["NEXT_PUBLIC_APP_URL"] || `${req.protocol}://${req.get("host")}`;
  const redirectUri = `${origin}/api/auth/discord/callback`;
  // state: código aleatório de 24 bytes para garantir que a volta do Discord veio do mesmo navegador (anti-CSRF)
  const state = crypto.randomBytes(24).toString("hex");

  res.cookie("discord_oauth_state", state, {
    httpOnly: true,
    secure: process.env["NODE_ENV"] === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 600 * 1000,
  });

  const url = new URL("https://discord.com/oauth2/authorize");
  url.searchParams.set("client_id", clientId);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("redirect_uri", redirectUri);
  url.searchParams.set("scope", "identify email guilds");
  url.searchParams.set("state", state);

  return res.redirect(url.toString());
});

// GET /api/auth/discord/callback -> Valida o state, troca o code pelo usuário do Discord e emite JWT
authRouter.get("/discord/callback", async (req, res) => {
  const code = String(req.query["code"] || "");
  const state = String(req.query["state"] || "");
  const savedState = req.cookies?.["discord_oauth_state"];

  if (!code || !state || !savedState || state !== savedState) {
    return res.status(400).json({ error: "Estado OAuth2 inválido ou expirado" });
  }

  try {
    const clientId = process.env["DISCORD_CLIENT_ID"] || "";
    const clientSecret = process.env["DISCORD_CLIENT_SECRET"] || "";
    const origin = process.env["NEXT_PUBLIC_APP_URL"] || `${req.protocol}://${req.get("host")}`;
    const redirectUri = `${origin}/api/auth/discord/callback`;

    const tokenRes = await fetch("https://discord.com/api/oauth2/token", {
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

    if (!tokenRes.ok) {
      return res.status(502).json({ error: "Falha ao trocar código no Discord" });
    }

    const tokenData: any = await tokenRes.json();
    const userRes = await fetch("https://discord.com/api/v10/users/@me", {
      headers: { Authorization: `Bearer ${tokenData.access_token}` },
    });

    if (!userRes.ok) {
      return res.status(502).json({ error: "Falha ao obter perfil do Discord" });
    }

    const discordUser: any = await userRes.json();
    const db = await getDb();
    const email = String(discordUser.email || `${discordUser.id}@discord.local`).toLowerCase();
    const name = String(discordUser.global_name || discordUser.username || "Usuário Discord");

    let user = await db.collection("users").findOne({ $or: [{ discordId: discordUser.id }, { email }] });
    if (!user) {
      const inserted = await db.collection("users").insertOne({
        name,
        email,
        discordId: discordUser.id,
        role: "user",
        profiles: [{ id: randomUUID(), name, avatarUrl: null }],
        sessionVersion: 0,
        createdAt: new Date(),
        updatedAt: new Date(),
      });
      user = await db.collection("users").findOne({ _id: inserted.insertedId });
    }

    const sessionToken = await issueSessionJwt(user!._id.toString(), email, name);
    res.clearCookie("discord_oauth_state", { path: "/" });
    setSessionCookie(res, sessionToken);
    return res.json({ success: true, token: sessionToken, discordUser: { id: discordUser.id, username: discordUser.username } });
  } catch {
    return res.status(500).json({ error: "Erro no callback OAuth2 do Discord" });
  }
});

