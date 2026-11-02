import { jwtVerify, SignJWT } from "jose";
import { assertPlaybackSession } from "@/lib/playback/sessions";

import { jwtKey as key } from "@/lib/jwt-key";

export interface CreatePlaybackTicketInput {
  sessionId: string;
  userId: string;
  deviceId: string;
  streamId: string | number;
}

export interface PlaybackTicketPayload {
  userId: string;
  deviceId: string;
  sessionId: string;
  streamId: string;
  typ: "playback";
}

/**
 * Emite um Playback Ticket JWT efêmero (10 minutos) estritamente atrelado à sessão de reprodução.
 */
export async function createPlaybackTicket(input: CreatePlaybackTicketInput): Promise<string> {
  const streamIdStr = String(input.streamId);

  // Valida que a sessão está ativa e o stream confere
  const session = await assertPlaybackSession(input.sessionId, streamIdStr);
  if (!session || session.userId !== input.userId) {
    throw new Error("INVALID_PLAYBACK_SESSION");
  }

  return await new SignJWT({
    did: input.deviceId,
    psid: input.sessionId,
    sid: streamIdStr,
    typ: "playback",
  })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(input.userId)
    .setAudience("wyzflix-stream")
    .setIssuedAt()
    .setExpirationTime("10m") // 10 minutos
    .sign(key);
}

/**
 * Valida a autenticidade e expiração do Playback Ticket JWT.
 */
export async function verifyPlaybackTicket(token: string): Promise<PlaybackTicketPayload | null> {
  try {
    const { payload } = await jwtVerify(token, key, {
      algorithms: ["HS256"],
      audience: "wyzflix-stream",
      requiredClaims: ["exp", "iat", "sub"],
    });

    if (
      payload["typ"] === "playback" &&
      typeof payload.sub === "string" && payload.sub &&
      typeof payload["did"] === "string" && payload["did"] &&
      typeof payload["psid"] === "string" && payload["psid"] &&
      typeof payload["sid"] === "string" && payload["sid"]
    ) {
      return {
        userId: String(payload.sub),
        deviceId: String(payload["did"]),
        sessionId: String(payload["psid"]),
        streamId: String(payload["sid"]),
        typ: "playback",
      };
    }
    return null;
  } catch {
    return null;
  }
}
