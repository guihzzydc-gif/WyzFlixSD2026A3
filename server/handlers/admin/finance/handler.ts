import { AppResponse as NextResponse } from "@/server/lib/http-response";
import { getSession } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { ObjectId } from "mongodb";
import { isUserDev } from "@/lib/subscription";
import { getWallet, listCharges, isConfigured } from "@/lib/purincash";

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

    if (!isConfigured()) {
      return NextResponse.json({ error: "Carteira não configurada" }, { status: 503 });
    }

    // Cada consulta falha de forma independente para não derrubar o painel inteiro
    const [walletRes, chargesRes] = await Promise.allSettled([
      getWallet(),
      listCharges({ limit: 10 }),
    ]);

    const wallet = walletRes.status === "fulfilled" ? walletRes.value : null;
    const chargesRaw = chargesRes.status === "fulfilled" ? chargesRes.value : null;

    if (walletRes.status === "rejected") {
      console.error("[Admin Finance error - wallet]:", walletRes.reason);
    }
    if (chargesRes.status === "rejected") {
      console.error("[Admin Finance error - charges]:", chargesRes.reason);
    }

    const chargesArray: any[] = Array.isArray(chargesRaw)
      ? chargesRaw
      : chargesRaw && Array.isArray((chargesRaw as any).data)
        ? (chargesRaw as any).data
        : chargesRaw && Array.isArray((chargesRaw as any).charges)
          ? (chargesRaw as any).charges
          : [];

    const recentCharges = chargesArray.slice(0, 10).map((c) => ({
      id: String(c.paymentId || c.id || ""),
      description: c.description ?? null,
      status: String(c.status || "pending"),
      amountCents: Number(c.amountCents ?? c.valueCents ?? 0) || 0,
      createdAt: c.createdAt || c.updatedAt || null,
      expiresAt: c.expiresAt || null,
    }));

    return NextResponse.json({
      wallet,
      recentCharges,
    });
  } catch (error: any) {
    console.error("[Admin Finance error]:", error);
    return NextResponse.json({ error: "Erro interno do servidor" }, { status: 500 });
  }
}
