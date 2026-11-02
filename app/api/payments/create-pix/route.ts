import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { ObjectId } from "mongodb";
import { getPlanById } from "@/lib/plans";
import crypto from "crypto";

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

    const accessToken = process.env["MERCADO_PAGO_ACCESS_TOKEN"];
    if (!accessToken) {
      return NextResponse.json({ error: "Configuração do Mercado Pago ausente" }, { status: 500 });
    }

    const db = await getDb();
    const userDoc = await db.collection("users").findOne({ _id: new ObjectId(session.id) });
    if (!userDoc) {
      return NextResponse.json({ error: "Usuário não encontrado" }, { status: 404 });
    }

    const idempotencyKey = crypto.randomUUID();
    const payerEmail = userDoc["email"] || session.email;
    const payerName = userDoc["name"] || session.name || "Cliente WyzFlix";

    // Criação do pagamento PIX direto via API do Mercado Pago
    const mpPayload = {
      transaction_amount: Number(plan.price.toFixed(2)),
      description: `WyzFlix - ${plan.name}`,
      payment_method_id: "pix",
      payer: {
        email: payerEmail,
        first_name: payerName.split(" ")[0] || "Cliente",
        last_name: payerName.split(" ").slice(1).join(" ") || "WyzFlix",
      },
      metadata: {
        user_id: session.id,
        plan_id: plan.id,
        plan_name: plan.name,
        duration_days: plan.durationDays,
        screens: plan.screens,
      },
    };

    const mpResponse = await fetch("https://api.mercadopago.com/v1/payments", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
        "X-Idempotency-Key": idempotencyKey,
      },
      body: JSON.stringify(mpPayload),
    });

    const mpData = await mpResponse.json();

    if (!mpResponse.ok || !mpData.id) {
      console.error("[Mercado Pago PIX Error]", mpData);
      return NextResponse.json(
        { error: mpData.message || "Erro ao gerar PIX no Mercado Pago" },
        { status: 400 }
      );
    }

    const qrCode = mpData.point_of_interaction?.transaction_data?.qr_code;
    const qrCodeBase64 = mpData.point_of_interaction?.transaction_data?.qr_code_base64;
    const ticketUrl = mpData.point_of_interaction?.transaction_data?.ticket_url;

    // Salvar registro de pagamento pendente no MongoDB
    await db.collection("payments").insertOne({
      paymentId: String(mpData.id),
      userId: new ObjectId(session.id),
      userEmail: payerEmail,
      planId: plan.id,
      planName: plan.name,
      amount: plan.price,
      status: mpData.status || "pending",
      paymentMethod: "pix",
      qrCode,
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    return NextResponse.json({
      success: true,
      paymentId: mpData.id,
      status: mpData.status,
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
