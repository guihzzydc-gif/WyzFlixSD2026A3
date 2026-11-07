// PurinCash — gateway único do WyzFlix (APENAS PIX).
// A chave da API vem SEMPRE do .env.local (PURINCASH_API_KEY). Nunca hardcode.

import crypto from "crypto";

const PURINCASH_API_BASE = (process.env.PURINCASH_API_BASE || "https://api.purincash.com").replace(/\/+$/, "");
const DEFAULT_TIMEOUT_MS = 30000;

// IDs de cobrança PurinCash (ps*_, ex.: psc_...)
export const PURINCASH_ID_PATTERN = /^ps[A-Za-z0-9]*_[A-Za-z0-9]+$/;

export interface PurinChargePix {
  brCode?: string;
  qrCodeImage?: string;
  ticketUrl?: string;
}

export interface PurinCharge {
  paymentId: string;
  id?: string;
  status: string;
  amountCents: number;
  expiresAt?: string | null;
  createdAt?: string | null;
  updatedAt?: string | null;
  paidAt?: string | null;
  description?: string | null;
  metadata?: string | null;
  pix?: PurinChargePix;
  [sourceKey: string]: unknown;
}

export interface PurinChargeInput {
  valueCents: number;
  description?: string;
  customer?: { name?: string; email?: string };
  expiresIn?: number;
  callbackUrl?: string;
  metadata?: string;
}

export function getApiKey(): string {
  return (process.env["PURINCASH_API_KEY"] || "").trim();
}

export function getWebhookSecret(): string {
  return (process.env["PURINCASH_WEBHOOK_SECRET"] || "").trim();
}

// Callback só é usada se for segura (HTTPS e fora de localhost — desenvolvimento cobre por polling)
export function getCallbackUrl(): string {
  const url = (process.env["PURINCASH_CALLBACK_URL"] || "").trim();
  if (!url) return "";
  if (!/^https:\/\/.+/.test(url) || /localhost|127\.0\.0\.1/i.test(url)) return "";
  return url;
}

export function isConfigured(): boolean {
  return getApiKey().length > 0;
}

// Requisição HTTP base — erros da API chegam como { "error": string }
async function request<T>(method: string, endpoint: string, body?: unknown): Promise<T> {
  const apiKey = getApiKey();
  if (!apiKey) {
    throw new Error("PURINCASH_API_KEY não configurada no .env");
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), DEFAULT_TIMEOUT_MS);

  let response: Response;
  try {
    response = await fetch(`${PURINCASH_API_BASE}${endpoint}`, {
      method,
      headers: {
        Authorization: `Bearer ${apiKey}`,
        Accept: "application/json",
        ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
      },
      ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
      signal: controller.signal,
      cache: "no-store",
    });
  } catch (err: unknown) {
    if (err instanceof Error && err.name === "AbortError") {
      throw new Error(`PurinCash: timeout após ${DEFAULT_TIMEOUT_MS}ms em ${method} ${endpoint}`);
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }

  const text = await response.text();
  let data: unknown = null;
  if (text) {
    try { data = JSON.parse(text); } catch { data = null; }
  }

  if (!response.ok) {
    const message = (data && typeof data === "object" && "error" in data && typeof (data as { error: unknown }).error === "string")
      ? (data as { error: string }).error
      : `PurinCash HTTP ${response.status}`;
    const error = new Error(`PurinCash ${method} ${endpoint} falhou: ${message}`) as Error & { status?: number };
    error.status = response.status;
    throw error;
  }

  return data as T;
}

// Cria uma cobrança PIX: { paymentId: "psc_...", status, amountCents, pix: { brCode, qrCodeImage }, expiresAt }
export function createCharge(input: PurinChargeInput): Promise<PurinCharge> {
  const valueCents = Math.round(Number(input.valueCents));
  if (!Number.isFinite(valueCents) || valueCents <= 0) {
    throw new Error("valueCents inválido (obrigatório, em centavos)");
  }

  const payload: Record<string, unknown> = {
    valueCents,
    expiresIn: Math.min(604800, Math.max(60, Number(input.expiresIn) || 1800)),
  };
  if (input.description) payload["description"] = input.description.slice(0, 255);
  if (input.customer && (input.customer.name || input.customer.email)) payload["customer"] = input.customer;
  if (input.callbackUrl && /^https:\/\/.+/.test(input.callbackUrl)) payload["callbackUrl"] = input.callbackUrl;
  if (input.metadata) payload["metadata"] = input.metadata;

  return request<PurinCharge>("POST", "/v1/charges", payload);
}

// Reconsulta uma cobrança (fonte de verdade para polling)
export function getCharge(paymentId: string): Promise<PurinCharge> {
  return request<PurinCharge>("GET", `/v1/charges/${encodeURIComponent(paymentId)}`);
}

// Carteira/saldo
export function getWallet() {
  return request<Record<string, unknown>>("GET", "/v1/wallet");
}

// Listagem de cobranças
export function listCharges({ limit, status }: { limit?: number; status?: string } = {}) {
  const query = new URLSearchParams();
  if (limit !== undefined) query.set("limit", String(limit));
  if (status) query.set("status", status);
  const qs = query.toString();
  return request<Record<string, unknown>>("GET", `/v1/charges${qs ? `?${qs}` : ""}`);
}

// metadata do PurinCash volta intacta como string JSON
export function parseMetadata(charge: unknown): Record<string, unknown> {
  try {
    const raw = (charge as { metadata?: string | Record<string, unknown> } | null)?.metadata;
    if (typeof raw === "string" && raw) return JSON.parse(raw);
    if (raw && typeof raw === "object") return raw;
  } catch { /* metadata inválida */ }
  return {};
}

// metadata enviada à API: string JSON ≤ 2KB
export function safeMetadata(obj: Record<string, unknown>): string | undefined {
  try {
    const str = JSON.stringify(obj);
    return Buffer.byteLength(str, "utf8") <= 2000 ? str : undefined;
  } catch {
    return undefined;
  }
}

// Assinatura de webhook: HMAC-SHA256 (hex) do corpo cru, comparação timing-safe
export function verifySignature(rawBody: string, signature: string | null): boolean {
  const secret = getWebhookSecret();
  if (!secret || !signature || typeof rawBody !== "string") return false;

  const expected = crypto.createHmac("sha256", secret).update(rawBody).digest("hex");
  const received = signature.trim().replace(/^sha256=/i, "");
  if (received.length !== expected.length) return false;

  try {
    return crypto.timingSafeEqual(Buffer.from(expected, "hex"), Buffer.from(received, "hex"));
  } catch {
    return false;
  }
}

// QR Code: aceita dataURL (data:image/png;base64,...) ou base64 cru — devolve Buffer do PNG
export function decodeQrImage(qrCodeImage: string | null | undefined): Buffer | null {
  if (!qrCodeImage || typeof qrCodeImage !== "string") return null;
  const match = qrCodeImage.match(/^data:[^;]+;base64,(.+)$/);
  const base64 = match ? match[1] : qrCodeImage;
  try {
    const buffer = Buffer.from(base64, "base64");
    return buffer.length > 0 ? buffer : null;
  } catch {
    return null;
  }
}
