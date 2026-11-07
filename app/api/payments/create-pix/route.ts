import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { ObjectId } from "mongodb";
import { getPlanById } from "@/lib/plans";
import { createCharge, decodeQrImage, getCallbackUrl, isConfigured, safeMetadata } from "@/lib/purincash";

export async function POST(request: Request) {
  try {
    const session = await getSession();
    if (!session || !session.id || !ObjectId.isValid(session.id)) {
      return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
    }

    const { planId } = await request.json();
    if (!planId) {
      return NextResponse.json({ error: "Plano não especificado" }, { status: 400 });
    }

    const plan = getPlanById(planId);
    if (!plan) {
      return NextResponse.json({ error: "Plano inválido ou inexistente" }, { status: 400 });
    }

    if (!isConfigured()) {
      return NextResponse.json({ error: "Pagamento temporariamente indisponível" }, { status: 500 });
    }

    const db = await getDb();
    const userDoc = await db.collection("users").findOne({ _id: new ObjectId(session.id) });
    if (!userDoc) {
      return NextResponse.json({ error: "Usuário não encontrado" }, { status: 404 });
    }

    const payerEmail = userDoc["email"] || session.email;
    const payerName = userDoc["name"] || session.name || "Cliente WyzFlix";

    // Criação da cobrança PIX no PurinCash — dinheiro em centavos inteiros
    const valueCents = Math.round(plan.price * 100);
    let charge;
    try {
      charge = await createCharge({
        valueCents,
        description: `WyzFlix - ${plan.name}`,
        customer: {
          email: payerEmail,
          name: payerName,
        },
        // 30 minutos para pagar
        expiresIn: 1800,
        callbackUrl: getCallbackUrl() || undefined,
        // metadata é string JSON ≤ 2KB devolvida intacta
        metadata: safeMetadata({
          user_id: session.id,
          plan_id: plan.id,
          plan_name: plan.name,
          duration_days: plan.durationDays,
          screens: plan.screens,
        }),
      });
    } catch (err: any) {
      console.error("[PurinCash PIX Error]", err);
      return NextResponse.json(
        { error: "Não foi possível gerar o PIX agora. Tente novamente em instantes." },
        { status: 400 }
      );
    }

    if (!charge || !charge.paymentId) {
      console.error("[PurinCash PIX Error] Resposta sem paymentId", charge);
      return NextResponse.json({ error: "Não foi possível gerar o PIX agora. Tente novamente em instantes." }, { status: 400 });
    }

    const qrCode = charge.pix?.brCode || "";
    const qrBuffer = decodeQrImage(charge.pix?.qrCodeImage);
    const qrCodeBase64 = qrBuffer ? qrBuffer.toString("base64") : "";
    const ticketUrl = charge.pix?.ticketUrl || null;

    // Salvar registro de pagamento pendente no MongoDB
    await db.collection("payments").insertOne({
      paymentId: String(charge.paymentId),
      userId: new ObjectId(session.id),
      userEmail: payerEmail,
      planId: plan.id,
      planName: plan.name,
      amount: plan.price,
      amountCents: valueCents,
      status: charge.status || "pending",
      paymentMethod: "pix",
      qrCode,
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    return NextResponse.json({
      success: true,
      paymentId: String(charge.paymentId),
      status: charge.status,
      qrCode,
      qrCodeBase64,
      ticketUrl,
      plan: {
        id: plan.id,
        name: plan.name,
        price: plan.price,
        priceFormatted: plan.priceFormatted,
      },
    });
  } catch (error: any) {
    console.error("[Create PIX error]:", error);
    return NextResponse.json({ error: "Erro interno ao processar PIX" }, { status: 500 });
  }
}
