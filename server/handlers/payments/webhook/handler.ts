import { applyApprovedPayment, ensurePaymentIndexes } from "@/lib/payments";
import { AppResponse as NextResponse } from "@/server/lib/http-response";
import { getDb } from "@/lib/db";
import { PURINCASH_ID_PATTERN, getCharge, getWebhookSecret, verifySignature } from "@/lib/purincash";

// Eventos suportados: charge.paid (produção) e payment.paid (sandbox emite payment.paid mesmo para psc_)
const PAID_EVENT_PATTERN = /^(payment\.paid|charge\.paid)$/i;

export async function POST(request: Request) {
  try {
    const rawBody = await request.text();

    // Sem secret configurado → rejeita; a confirmação segue funcionando via polling
    if (!getWebhookSecret()) {
      console.warn("[Webhook] PURINCASH_WEBHOOK_SECRET ausente — notificação rejeitada (polling cobre a confirmação).");
      return NextResponse.json({
        error: "Webhook não configurado. A confirmação segue funcionando via polling.",
      }, { status: 503 });
    }

    if (!verifySignature(rawBody, request.headers.get("x-webhook-signature"))) {
      console.warn("[Webhook] Assinatura HMAC inválida — requisição rejeitada");
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    let body: any = {};
    try {
      body = rawBody ? JSON.parse(rawBody) : {};
    } catch {
      return NextResponse.json({ error: "Payload inválido" }, { status: 400 });
    }

    const type = body.type || body.event || "";
    if (!PAID_EVENT_PATTERN.test(type)) {
      return NextResponse.json({ received: true, handled: false });
    }

    const data = body.data || body.charge || body.payment || {};
    const paymentId = String(data.paymentId || data.id || "");
    if (!paymentId || !PURINCASH_ID_PATTERN.test(paymentId)) {
      return NextResponse.json({ error: "Invalid payment ID" }, { status: 400 });
    }

    await ensurePaymentIndexes();
    const db = await getDb();

    // Deduplicação por X-Webhook-Id (ex.: "charge.paid:<psc_...>")
    const webhookId = request.headers.get("x-webhook-id");
    if (webhookId) {
      try {
        await db.collection("webhook_events").insertOne({
          webhookId: webhookId.slice(0, 200),
          type,
          paymentId,
          createdAt: new Date(),
        });
      } catch (err: any) {
        if (err?.code === 11000) {
          console.info(`[Webhook] Evento duplicado ignorado: ${webhookId}`);
          return NextResponse.json({ received: true, duplicate: true });
        }
        throw err;
      }
    }

    // Reconfirmar por GET autenticado antes de liberar o produto
    const charge = await getCharge(paymentId);
    if (!charge || charge.status !== "paid") {
      return NextResponse.json({ received: true, handled: false });
    }

    await applyApprovedPayment(charge);

    return NextResponse.json({ received: true, handled: true });
  } catch (err) {
    console.error("[PurinCash Webhook error]:", err);
    return NextResponse.json({ error: "Payment processing failed" }, { status: 500 });
  }
}
