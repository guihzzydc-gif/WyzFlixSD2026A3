import { AppResponse as NextResponse } from "@/server/lib/http-response";
import { getApiAuth } from "@/lib/api-auth";
import { getDb } from "@/lib/db";
import { ObjectId } from "mongodb";

export async function GET(request: Request) {
  try {
    const auth = await getApiAuth(request);
    if (!auth || !auth.userId) {
      return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
    }

    const db = await getDb();
    const userDoc = await db.collection("users").findOne({ _id: new ObjectId(auth.userId) });
    if (!userDoc) {
      return NextResponse.json({ error: "Usuário não encontrado" }, { status: 404 });
    }

    const discord = userDoc["discord"] || {};
    return NextResponse.json({
      enabled: discord.activityStatusEnabled !== false,
      showTime: discord.showTime !== false,
      showButtons: discord.showButtons !== false,
    });
  } catch (error: any) {
    console.error("[Discord Preferences GET Error]", error);
    return NextResponse.json({ error: "Erro interno do servidor" }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const auth = await getApiAuth(request);
    if (!auth || !auth.userId) {
      return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
    }

    const body = await request.json().catch(() => ({}));
    const { enabled, showTime, showButtons } = body;

    const db = await getDb();
    const userDoc = await db.collection("users").findOne({ _id: new ObjectId(auth.userId) });
    if (!userDoc) {
      return NextResponse.json({ error: "Usuário não encontrado" }, { status: 404 });
    }

    const currentDiscord = userDoc["discord"] || {};
    const updatedDiscord = {
      ...currentDiscord,
      ...(typeof enabled === "boolean" ? { activityStatusEnabled: enabled } : {}),
      ...(typeof showTime === "boolean" ? { showTime } : {}),
      ...(typeof showButtons === "boolean" ? { showButtons } : {}),
    };

    const userProfiles = (userDoc["profiles"] as any[]) || [];
    const updatedProfiles = userProfiles.map((p: any) => {
      if (p.discord) {
        return {
          ...p,
          discord: {
            ...p.discord,
            ...(typeof enabled === "boolean" ? { activityStatusEnabled: enabled } : {}),
            ...(typeof showTime === "boolean" ? { showTime } : {}),
            ...(typeof showButtons === "boolean" ? { showButtons } : {}),
          },
        };
      }
      return p;
    });

    await db.collection("users").updateOne(
      { _id: new ObjectId(auth.userId) },
      {
        $set: {
          discord: updatedDiscord,
          profiles: updatedProfiles,
        },
      }
    );

    return NextResponse.json({
      success: true,
      preferences: {
        enabled: updatedDiscord.activityStatusEnabled !== false,
        showTime: updatedDiscord.showTime !== false,
        showButtons: updatedDiscord.showButtons !== false,
      },
    });
  } catch (error: any) {
    console.error("[Discord Preferences POST Error]", error);
    return NextResponse.json({ error: "Erro interno do servidor" }, { status: 500 });
  }
}

