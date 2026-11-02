import { applyApprovedPayment } from "@/lib/payments";
import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { ObjectId } from "mongodb";
import { getPlanById } from "@/lib/plans";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    if (!id || !/^\d+$/.test(id)) {
      return NextResponse.json({ error: "ID de pagamento ausente" }, { status: 400 });
    }

    const session = await getSession();
    if (!session) {
      return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
    }

    const accessToken = process.env["MERCADO_PAGO_ACCESS_TOKEN"];
    if (!accessToken) {
      return NextResponse.json({ error: "Configuração do Mercado Pago ausente" }, { status: 500 });
    }

    // Consulta status direto no Mercado Pago
    const mpRes = await fetch(`https://api.mercadopago.com/v1/payments/${id}`, {
      headers: { Authorization: `Bearer ${accessToken}` },
      cache: "no-store",
    });

    if (!mpRes.ok) {
      return NextResponse.json({ status: "pending" });
    }

    const mpData = await mpRes.json();

    const metadata = mpData.metadata || {};
    const targetUserId = metadata.user_id;
    if (!targetUserId || String(targetUserId) !== String(session.id)) {
      console.warn(`[Payment Status] IDOR attempt: user ${session.id} tried to access payment belonging to ${targetUserId || "unknown"}`);
      return NextResponse.json({ error: "Acesso negado" }, { status: 403 });
    }

    const status = mpData.status;

    if (status === "approved") {
      const { planName, expiresAt } = await applyApprovedPayment(mpData, String(session.id));

      return NextResponse.json({
        success: true,
        status: "approved",
        planName,
        expiresAt,
        hasActiveSubscription: true,
      });
    }

    return NextResponse.json({
      status: status || "pending",
      statusDetail: mpData.status_detail,
      hasActiveSubscription: false,
    });
  } catch (error: any) {
    console.error("[Payment Status error]:", error);
    return NextResponse.json({ status: "pending" });
  }
}
