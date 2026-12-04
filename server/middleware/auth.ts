import type { NextFunction, Request, Response } from "express";
import { jwtVerify, SignJWT } from "jose";
import { ObjectId } from "mongodb";
import { randomUUID } from "node:crypto";
import { getDb } from "../../lib/db";
import { jwtKey } from "../../lib/jwt-key";
import { isUserDev } from "../../lib/subscription";

export interface ExpressAuthContext {
  userId: string;
  email: string;
  name: string;
  profileId: string | null;
  userDoc: Record<string, any>;
}

declare global {
  namespace Express {
    interface Request {
      auth?: ExpressAuthContext;
    }
  }
}

/**
 * Emite um Token JWT assinado com HS256 (biblioteca jose).
 * Inclui jti (ID único para revogação), sv (versão da sessão) e validade de 30 dias.
 */
export async function issueSessionJwt(userId: string, email: string, name: string): Promise<string> {
  const db = await getDb();
  const user = await db.collection("users").findOne({ _id: new ObjectId(userId) });
  if (!user || user["isSuspended"]) {
    throw new Error("INVALID_USER");
  }

  return await new SignJWT({
    id: userId,
    email,
    name,
    typ: "session",
    sv: user["sessionVersion"] || 0,
  })
    .setProtectedHeader({ alg: "HS256" })
    .setJti(randomUUID())
    .setIssuedAt()
    .setExpirationTime("30d")
    .sign(jwtKey);
}

/**
 * Revoga um JWT no logout gravando seu jti na coleção "revoked_sessions" do MongoDB
 * com índice TTL para limpeza automática após a expiração.
 */
export async function revokeSessionJwt(token: string): Promise<void> {
  try {
    const { payload } = await jwtVerify(token, jwtKey, {
      algorithms: ["HS256"],
      requiredClaims: ["exp", "iat"],
    });
    if (payload["typ"] === "session" && payload.jti && payload.exp) {
      const db = await getDb();
      const collection = db.collection<{ _id: string; expiresAt: Date }>("revoked_sessions");
      await collection.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 });
      await collection.updateOne(
        { _id: payload.jti },
        { $set: { expiresAt: new Date(payload.exp * 1000) } },
        { upsert: true }
      );
    }
  } catch {
    // Expired or invalid tokens can be safely ignored on logout.
  }
}

/**
 * Extrai o token JWT da requisição:
 * 1) Primeiro tenta o cabeçalho "Authorization: Bearer <token>" (Apps / Smart TV / Postman).
 * 2) Se não houver, tenta o cookie "wyz_session" (Navegador Web).
 */
export function extractRequestToken(req: Request): string | null {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith("Bearer ")) {
    const bearer = authHeader.slice(7).trim();
    if (bearer) return bearer;
  }
  const cookieToken = req.cookies?.["wyz_session"];
  return typeof cookieToken === "string" && cookieToken ? cookieToken : null;
}

/**
 * Middleware Express de autenticação:
 * 1) Extrai o JWT do cabeçalho Authorization: Bearer ou do cookie wyz_session.
 * 2) Valida a assinatura HS256 e expiração.
 * 3) Verifica se o token não foi revogado (revoked_sessions) e se o usuário está ativo.
 */
export async function requireAuth(req: Request, res: Response, next: NextFunction) {
  const token = extractRequestToken(req);
  if (!token) {
    return res.status(401).json({ success: false, error: "Não autorizado" });
  }

  try {
    // Verifica assinatura HS256 e claims obrigatórias (exp e iat) usando JWT_SECRET
    const { payload } = await jwtVerify(token, jwtKey, {
      algorithms: ["HS256"],
      requiredClaims: ["exp", "iat"],
    });

    // Garante que é um token de sessão e que o ID tem formato válido de ObjectId do MongoDB
    if (payload["typ"] !== "session" || typeof payload["id"] !== "string" || !ObjectId.isValid(payload["id"])) {
      return res.status(401).json({ success: false, error: "Token de sessão inválido" });
    }

    const db = await getDb();
    // Checa se o jti desse token foi revogado (ex.: usuário clicou em Sair/Logout)
    if (payload.jti) {
      const revoked = await db.collection<{ _id: string }>("revoked_sessions").findOne({ _id: payload.jti });
      if (revoked) {
        return res.status(401).json({ success: false, error: "Sessão revogada" });
      }
    }

    // Busca o usuário no MongoDB para confirmar que existe, não está suspenso e a versão da sessão bate
    const user = await db.collection("users").findOne({ _id: new ObjectId(payload["id"]) });
    if (!user || user["isSuspended"] || Number(payload["sv"] || 0) !== Number(user["sessionVersion"] || 0)) {
      return res.status(401).json({ success: false, error: "Sessão inválida ou suspensa" });
    }

    const headerProfileId = req.headers["x-profile-id"];
    const cookieProfileId = req.cookies?.["wyz_profile_id"];
    const profileId =
      (typeof headerProfileId === "string" && headerProfileId) ||
      (typeof cookieProfileId === "string" && cookieProfileId) ||
      null;

    req.auth = {
      userId: user._id.toString(),
      email: String(user["email"] || ""),
      name: String(user["name"] || ""),
      profileId,
      userDoc: user,
    };

    return next();
  } catch {
    return res.status(401).json({ success: false, error: "Token inválido ou expirado" });
  }
}

/**
 * Middleware Express de autorização administrativa: bloqueia usuários comuns com HTTP 403.
 */
export function requireAdmin(req: Request, res: Response, next: NextFunction) {
  if (!req.auth || !isUserDev(req.auth.userDoc)) {
    return res.status(403).json({ success: false, error: "Acesso restrito a administradores" });
  }
  return next();
}

