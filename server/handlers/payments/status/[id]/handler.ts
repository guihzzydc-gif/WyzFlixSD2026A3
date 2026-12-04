import { applyApprovedPayment } from "@/lib/payments";
import { AppResponse as NextResponse } from "@/server/lib/http-response";
import { getSession } from "@/lib/auth";
import { getPlanById } from "@/lib/plans";
import { PURINCASH_ID_PATTERN, getCharge, isConfigured, parseMetadata } from "@/lib/purincash";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    if (!id || !PURINCASH_ID_PATTERN.test(id)) {
      return NextResponse.json({ error: "ID de pagamento inválido" }, { status: 400 });
    }

    const session = await getSession();
    if (!session) {
      return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
    }

    if (!isConfigured()) {
      return NextResponse.json({ error: "Pagamento temporariamente indisponível" }, { status: 500 });
    }

    // Consulta status direto no PurinCash (servidor-a-servidor autenticado)
    let charge;
    try {
      charge = await getCharge(id);
    } catch (err: any) {
      console.error("[Payment Status] Falha ao consultar PurinCash:", err);
      return NextResponse.json({ status: "pending" });
    }

    if (!charge) {
      return NextResponse.json({ status: "pending" });
    }

    // IDOR: checamos sempre a propriedade real do pagamento
    const metadata = parseMetadata(charge);
    const targetUserId = metadata.user_id;
    if (!targetUserId || String(targetUserId) !== String(session.id)) {
      console.warn(`[Payment Status] IDOR attempt: user ${session.id} tried to access payment belonging to ${targetUserId || "unknown"}`);
      return NextResponse.json({ error: "Acesso negado" }, { status: 403 });
    }

    if (charge.status === "paid") {
      const { planName, expiresAt } = await applyApprovedPayment(charge, String(session.id));

      return NextResponse.json({
        success: true,
        status: "approved",
        planName,
        expiresAt,
        hasActiveSubscription: true,
      });
    }

    return NextResponse.json({
      status: charge.status || "pending",
      hasActiveSubscription: false,
    });
  } catch (error: any) {
    console.error("[Payment Status error]:", error);
    return NextResponse.json({ status: "pending" });
  }
}
