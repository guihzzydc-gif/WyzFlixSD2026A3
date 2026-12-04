import { verifyProfileProof } from "@/lib/profile-security";
import { getDb } from "@/lib/db";
import { ObjectId } from "mongodb";
import { cookies, headers } from "@/server/middleware/request-context";
import { decrypt, getSession } from "@/lib/auth";
import { verifyDeviceAccessToken } from "@/lib/device-tokens";
import { isDeviceActive } from "@/lib/devices";

export interface AuthContext {
  userId: string;
  email: string;
  name: string;
  profileId: string | null;
  deviceId?: string | null;
  authType: "cookie" | "bearer";
}

/**
 * Autentica uma requisição da API suportando tanto Cookies de Sessão Web
 * quanto Cabeçalho Bearer Token (para TV, Electron e Apps externos).
 */
async function resolveApiAuth(request?: Request): Promise<AuthContext | null> {
  let authHeader: string | null = null;
  let profileIdHeader: string | null = null;

  if (request) {
    authHeader = request.headers.get("authorization");
    profileIdHeader = request.headers.get("x-profile-id");
  } else {
    try {
      const h = await headers();
      authHeader = h.get("authorization");
      profileIdHeader = h.get("x-profile-id");
    } catch {}
  }

  // 1. Tentar autenticação via Bearer Token (para TV e Apps)
  if (authHeader && authHeader.startsWith("Bearer ")) {
    const token = authHeader.slice(7).trim();

    // A. Verificar se é Device Access Token (RFC 8628)
    try {
      const devicePayload = await verifyDeviceAccessToken(token);
      if (devicePayload && devicePayload.sub && devicePayload.did) {
        // Validação de segurança: o dispositivo precisa estar ativo (não revogado)
        const active = await isDeviceActive(devicePayload.sub, devicePayload.did);
        if (!active) {
          console.warn(`[getApiAuth] Dispositivo revogado: ${devicePayload.did}`);
          return null;
        }

        return {
          userId: devicePayload.sub,
          deviceId: devicePayload.did,
          email: "",
          name: "",
          profileId: profileIdHeader || null,
          authType: "bearer",
        };
      }
    } catch (err) {
      // Fail closed on invalid device tokens.
    }

    // B. Fallback para JWT padrão do sistema
    try {
      const payload = await decrypt(token);
      if (payload && payload.id) {
        return {
          userId: String(payload.id),
          deviceId: payload.did || null,
          email: payload.email || "",
          name: payload.name || "",
          profileId: profileIdHeader || payload.profileId || null,
          authType: "bearer",
        };
      }
    } catch (err) {
      // Invalid credentials are rejected without logging attacker-controlled stack traces.
    }
  }

  if (authHeader) return null;

  // 2. Tentar autenticação via Cookie de Sessão Web
  const session = await getSession();
  if (session && session.id) {
    let profileId = profileIdHeader;
    if (!profileId) {
      try {
        const cookieStore = await cookies();
        profileId = cookieStore.get("wyz_profile_id")?.value || null;
      } catch {}
    }

    return {
      userId: String(session.id),
      email: session.email || "",
      name: session.name || "",
      profileId: profileId || null,
      authType: "cookie",
    };
  }

  return null;
}

export async function getApiAuth(request?: Request, options: { allowLockedProfile?: boolean } = {}): Promise<AuthContext | null> {
  const auth = await resolveApiAuth(request);
  if (!auth || !ObjectId.isValid(auth.userId)) return null;
  const db = await getDb();
  const user = await db.collection("users").findOne({ _id: new ObjectId(auth.userId) });
  if (!user || user["isSuspended"]) return null;
  if (!auth.profileId && !options.allowLockedProfile) return null;
  if (auth.profileId) {
    const profile = (user["profiles"] || []).find((profile: any) => profile.id === auth.profileId);
    if (!profile) return null;
    if (!options.allowLockedProfile) {
      const store = await cookies();
      const requestHeaders = request?.headers || await headers();
      const proof = requestHeaders.get("x-profile-unlock") || store.get("wyz_profile_unlock")?.value;
      if (!await verifyProfileProof(proof, auth.userId, profile)) return null;
    }
  }
  return auth;
}

export async function requireProfileAccess() {
  const auth = await getApiAuth();
  if (!auth?.profileId) throw new Error("PROFILE_LOCKED");
  return auth;
}
