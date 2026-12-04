import { AppResponse as NextResponse } from "@/server/lib/http-response";
import { getSession } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { ObjectId } from "mongodb";
import { isUserDev, hasActiveSubscription } from "@/lib/subscription";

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

export async function GET() {
  try {
    const auth = await getAuthenticatedDev();
    if (!auth) {
      return NextResponse.json({ error: "Acesso restrito a desenvolvedores" }, { status: 403 });
    }

    const allUsers = await auth.db.collection("users").find({}).toArray();

    const totalUsers = allUsers.length;
    let activeSubscriptions = 0;
    let suspendedUsers = 0;
    let devUsers = 0;
    let estimatedRevenue = 0;

    for (const u of allUsers) {
      if (u["isSuspended"]) {
        suspendedUsers++;
      }
      if (isUserDev(u)) {
        devUsers++;
      }
      if (hasActiveSubscription(u)) {
        activeSubscriptions++;
        const sub = u["subscription"];
        if (sub && sub.price) {
          estimatedRevenue += Number(sub.price);
        }
      }
    }

    // Faturas recentes
    const recentInvoices = await auth.db
      .collection("invoices")
      .find({})
      .sort({ createdAt: -1 })
      .limit(5)
      .toArray();

    return NextResponse.json({
      stats: {
        totalUsers,
        activeSubscriptions,
        suspendedUsers,
        devUsers,
        estimatedRevenue,
      },
      recentInvoices: recentInvoices.map((inv) => ({
        id: inv._id.toString(),
        paymentId: inv["paymentId"],
        planName: inv["planName"],
        amount: inv["amount"],
        status: inv["status"],
        date: inv["paidAt"] || inv["createdAt"],
      })),
    });
  } catch (error: any) {
    console.error("[Admin Stats error]:", error);
    return NextResponse.json({ error: "Erro interno do servidor" }, { status: 500 });
  }
}
