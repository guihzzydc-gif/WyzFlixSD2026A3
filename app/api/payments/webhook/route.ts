import { applyApprovedPayment } from "@/lib/payments";
import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { ObjectId } from "mongodb";
import { getPlanById } from "@/lib/plans";
import crypto from "crypto";

function verifyMercadoPagoSignature(request: Request): boolean {
  const xSignature = request.headers.get("x-signature");
  const xRequestId = request.headers.get("x-request-id");

  const webhookSecret = process.env["MERCADO_PAGO_WEBHOOK_SECRET"];
  if (!webhookSecret) {
    console.warn("[Webhook] Missing signing secret; notification rejected.");
    return false;
  }

  if (!xSignature || !xRequestId) return false;

  const parts: Record<string, string> = {};
  for (const part of xSignature.split(",")) {
    const [k, v] = part.trim().split("=");
    if (k && v) parts[k] = v;
  }

  if (!parts["ts"] || !parts["v1"]) return false;

  const url = new URL(request.url);
  const queryId = url.searchParams.get("data.id") || url.searchParams.get("id") || "";
  const manifest = `id:${queryId};request-id:${xRequestId};ts:${parts["ts"]};`;

  const expectedSignature = crypto
    .createHmac("sha256", webhookSecret)
    .update(manifest)
    .digest("hex");

  try {
    return crypto.timingSafeEqual(
      Buffer.from(parts["v1"], "hex"),
      Buffer.from(expectedSignature, "hex")
    );
  } catch {
    return false;
  }
}

export async function POST(request: Request) {
  try {
    if (!verifyMercadoPagoSignature(request)) {
      console.warn("[Webhook] Assinatura inválida — requisição rejeitada");
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const rawBody = await request.text();
    const url = new URL(request.url);
    const body = rawBody ? JSON.parse(rawBody) : {};

    const type = url.searchParams.get("type") || url.searchParams.get("topic") || body.type || body.action;
    const paymentId = url.searchParams.get("data.id") || url.searchParams.get("id");
    if (!paymentId || !/^\d+$/.test(paymentId) || (body.data?.id && String(body.data.id) !== paymentId)) {
      return NextResponse.json({ error: "Invalid payment ID" }, { status: 400 });
    }

    if (type === "payment" && paymentId) {
      const accessToken = process.env["MERCADO_PAGO_ACCESS_TOKEN"];
      if (accessToken) {
        const mpRes = await fetch(`https://api.mercadopago.com/v1/payments/${paymentId}`, {
          headers: { Authorization: `Bearer ${accessToken}` },
        });

        if (mpRes.ok) {
          const mpData = await mpRes.json();
          if (mpData.status === "approved") {
            await applyApprovedPayment(mpData);
          }
        }
      }
    }

    return NextResponse.json({ received: true });
  } catch (err) {
    console.error("[Mercado Pago Webhook error]:", err);
    return NextResponse.json({ error: "Payment processing failed" }, { status: 500 });
  }
}
