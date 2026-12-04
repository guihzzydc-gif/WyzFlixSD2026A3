import { AppResponse as NextResponse } from "@/server/lib/http-response";
import { getSession } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { ObjectId } from "mongodb";
import { isUserDev } from "@/lib/subscription";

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

    if (auth.session.id === id) {
      return NextResponse.json(
        { error: "Você não pode suspender sua própria conta de desenvolvedor" },
        { status: 400 }
      );
    }

    const targetUser = await auth.db.collection("users").findOne({ _id: new ObjectId(id) });
    if (!targetUser) {
      return NextResponse.json({ error: "Usuário não encontrado" }, { status: 404 });
    }

    const newSuspendedState = !targetUser["isSuspended"];

    await auth.db.collection("users").updateOne(
      { _id: new ObjectId(id) },
      {
        $set: {
          isSuspended: newSuspendedState,
          suspendedAt: newSuspendedState ? new Date() : null,
          suspendedBy: newSuspendedState ? auth.session.email : null,
          updatedAt: new Date(),
        },
      }
    );

    return NextResponse.json({
      success: true,
      isSuspended: newSuspendedState,
      message: newSuspendedState
        ? "Conta suspensa com sucesso. O usuário não poderá mais acessar a plataforma."
        : "Conta reativada com sucesso. O acesso do usuário foi restaurado.",
    });
  } catch (error: any) {
    console.error("[Admin Suspend User error]:", error);
    return NextResponse.json({ error: "Erro interno do servidor" }, { status: 500 });
  }
}
