import { AppResponse as NextResponse } from "@/server/lib/http-response";
import { getSession } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { ObjectId } from "mongodb";
import { isUserDev } from "@/lib/subscription";
import { getPlanById } from "@/lib/plans";

async function getAuthenticatedDev() {
  const session = await getSession();
  if (!session || !session.id || !ObjectId.isValid(session.id)) return null;

  const db = await getDb();
  const userDoc = await db.collection("users").findOne({ _id: new ObjectId(session.id) });
  if (!userDoc || !isUserDev(userDoc)) {
    return null;
  }
  return { session, userDoc, db };
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await getAuthenticatedDev();
    if (!auth) {
      return NextResponse.json({ error: "Acesso restrito a desenvolvedores" }, { status: 403 });
    }

    const { id } = await params;
    if (!id || !ObjectId.isValid(id)) {
      return NextResponse.json({ error: "ID de usuário inválido" }, { status: 400 });
    }

    const { planId, durationDays, isLifetime, screens, customName, customExpiresAt } = await request.json();

    if (planId === "remove") {
      // Remover assinatura
      await auth.db.collection("users").updateOne(
        { _id: new ObjectId(id) },
        {
          $set: {
            subscription: {
              planId: null,
              planName: null,
              status: "inactive",
              screens: 0,
              expiresAt: null,
              updatedAt: new Date(),
            },
          },
        }
      );
      return NextResponse.json({ success: true, message: "Assinatura removida do usuário" });
    }

    let planObj: any = {
      planId: planId || "plano_2_telas",
      planName: customName || "Plano Padrão",
      status: "active",
      screens: screens || 2,
      isLifetime: Boolean(isLifetime),
      updatedAt: new Date(),
    };

    if (isLifetime || planId === "vitalicio" || planId === "vitalicio_dev") {
      planObj.planId = "vitalicio";
      planObj.planName = customName || "Acesso Vitalício VIP";
      planObj.screens = screens || 5;
      planObj.isLifetime = true;
      planObj.expiresAt = null;
    } else if (customExpiresAt) {
      planObj.expiresAt = new Date(customExpiresAt);
    } else {
      const standardPlan = getPlanById(planId);
      const days = Number(durationDays) || standardPlan?.durationDays || 30;
      planObj.planName = customName || standardPlan?.name || "Plano WyzFlix";
      planObj.screens = screens || standardPlan?.screens || 2;
      planObj.price = standardPlan?.price || 0;
      planObj.expiresAt = new Date(Date.now() + days * 24 * 60 * 60 * 1000);
    }

    const updateResult = await auth.db.collection("users").updateOne(
      { _id: new ObjectId(id) },
      { $set: { subscription: planObj } }
    );

    if (updateResult.matchedCount === 0) {
      return NextResponse.json({ error: "Usuário não encontrado" }, { status: 404 });
    }

    // Registrar comprovante de atribuição manual pelo admin
    await auth.db.collection("invoices").insertOne({
      userId: new ObjectId(id),
      paymentId: `ADMIN-GRANT-${Date.now()}`,
      planId: planObj.planId,
      planName: planObj.planName,
      amount: planObj.price || 0,
      status: "paid",
      paymentMethod: "concessao_admin",
      grantedBy: auth.session.email,
      paidAt: new Date(),
      createdAt: new Date(),
    });

    return NextResponse.json({
      success: true,
      message: `Plano "${planObj.planName}" atribuído com sucesso`,
      subscription: planObj,
    });
  } catch (error: any) {
    console.error("[Admin Grant Plan error]:", error);
    return NextResponse.json({ error: "Erro interno do servidor" }, { status: 500 });
  }
}
