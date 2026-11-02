import { getDb } from "@/lib/db";
import { ObjectId } from "mongodb";
import { hasActiveSubscription, getSubscriptionInfo } from "@/lib/subscription";

export interface PlaybackEntitlement {
  allowed: boolean;
  maxScreens: number;
  planId: string;
  planName: string;
  isDev: boolean;
}

export class PlaybackEntitlementError extends Error {
  code: "USER_NOT_FOUND" | "SUBSCRIPTION_REQUIRED" | "SUBSCRIPTION_EXPIRED";
  constructor(code: "USER_NOT_FOUND" | "SUBSCRIPTION_REQUIRED" | "SUBSCRIPTION_EXPIRED", message: string) {
    super(message);
    this.code = code;
    this.name = "PlaybackEntitlementError";
  }
}

/**
 * Valida os direitos de reprodução do usuário e retorna a capacidade de telas contratada.
 */
export async function getPlaybackEntitlement(userId: string): Promise<PlaybackEntitlement> {
  const db = await getDb();

  let userDoc: any = null;
  try {
    if (ObjectId.isValid(userId)) {
      userDoc = await db.collection("users").findOne({ _id: new ObjectId(userId) });
    }
  } catch {}

  if (!userDoc) {
    userDoc = await db.collection("users").findOne({ id: userId });
  }

  if (!userDoc) {
    throw new PlaybackEntitlementError("USER_NOT_FOUND", "Usuário não encontrado.");
  }

  if (userDoc.isSuspended || !hasActiveSubscription(userDoc)) {
    throw new PlaybackEntitlementError(
      "SUBSCRIPTION_REQUIRED",
      "Você precisa de uma assinatura ativa para reproduzir este conteúdo."
    );
  }

  const info = getSubscriptionInfo(userDoc);

  return {
    allowed: true,
    maxScreens: info.screens || 1,
    planId: info.planId || "default",
    planName: info.planName || "Plano WyzFlix",
    isDev: Boolean(info.isDev),
  };
}
