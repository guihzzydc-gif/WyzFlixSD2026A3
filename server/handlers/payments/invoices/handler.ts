import { AppResponse as NextResponse } from "@/server/lib/http-response";
import { getSession } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { ObjectId } from "mongodb";
import { getSelectedProfileId } from "@/lib/profile-security";

export async function GET() {
  try {
    const session = await getSession();
    if (!session || !session.id || !ObjectId.isValid(session.id)) {
      return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
    }

    try {
      if (!await getSelectedProfileId(session.id)) return NextResponse.json({ error: "Selecione e desbloqueie um perfil." }, { status: 403 });
    } catch (error) {
      if (!(error instanceof Error) || error.message !== "PROFILE_LOCKED") throw error;
      return NextResponse.json({ error: "Desbloqueie o perfil para continuar.", requiresPin: true }, { status: 403 });
    }
    const db = await getDb();
    const invoices = await db
      .collection("invoices")
      .find({ userId: new ObjectId(session.id) })
      .sort({ createdAt: -1, paidAt: -1 })
      .toArray();

    const formattedInvoices = invoices.map((inv) => ({
      id: inv._id.toString(),
      paymentId: inv["paymentId"],
      planName: inv["planName"],
      amount: inv["amount"],
      status: inv["status"] === "paid" ? "Pago via PIX" : "Pendente",
      isPaid: inv["status"] === "paid",
      date: inv["paidAt"]
        ? new Date(inv["paidAt"]).toLocaleDateString("pt-BR", {
            day: "2-digit",
            month: "long",
            year: "numeric",
          })
        : new Date(inv["createdAt"]).toLocaleDateString("pt-BR", {
            day: "2-digit",
            month: "long",
            year: "numeric",
          }),
    }));

    return NextResponse.json({ invoices: formattedInvoices });
  } catch (error) {
    console.error("[Invoices error]:", error);
    return NextResponse.json({ invoices: [] });
  }
}
