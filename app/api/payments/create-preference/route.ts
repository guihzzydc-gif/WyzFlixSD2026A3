import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { ObjectId } from "mongodb";
import { getPlanById } from "@/lib/plans";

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

    const appUrl = process.env["NEXT_PUBLIC_APP_URL"] || "http://localhost:6060";

    const preferencePayload = {
      items: [
        {
          id: plan.id,
          title: `WyzFlix - ${plan.name}`,
          description: plan.description,
          quantity: 1,
          currency_id: "BRL",
          unit_price: Number(plan.price.toFixed(2)),
        },
      ],
      payer: {
        email: userDoc["email"] || session.email,
        name: userDoc["name"] || session.name,
      },
      back_urls: {
        success: `${appUrl}/planos?status=success`,
        failure: `${appUrl}/planos?status=failure`,
        pending: `${appUrl}/planos?status=pending`,
      },
      auto_return: "approved",
      metadata: {
        user_id: session.id,
        plan_id: plan.id,
        plan_name: plan.name,
        duration_days: plan.durationDays,
        screens: plan.screens,
      },
    };

    const mpRes = await fetch("https://api.mercadopago.com/checkout/preferences", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(preferencePayload),
    });

    const mpData = await mpRes.json();

    if (!mpRes.ok || !mpData.id) {
      console.error("[Mercado Pago Preference Error]", mpData);
      return NextResponse.json(
        { error: mpData.message || "Erro ao gerar preferência no Mercado Pago" },
        { status: 400 }
      );
    }

    return NextResponse.json({
      success: true,
      preferenceId: mpData.id,
      initPoint: mpData.init_point,
      sandboxInitPoint: mpData.sandbox_init_point,
    });
  } catch (error: any) {
    console.error("[Create Preference error]:", error);
    return NextResponse.json({ error: "Erro interno ao processar preferência" }, { status: 500 });
  }
}
