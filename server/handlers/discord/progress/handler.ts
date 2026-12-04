import { getDb } from "@/lib/db";
import { ObjectId } from "mongodb";
import { isUserDev } from "@/lib/subscription";
import { AppResponse as NextResponse } from "@/server/lib/http-response";
import { getApiAuth } from "@/lib/api-auth";
import {
  getPlaybackProgress,
  savePlaybackProgress,
  clearPlaybackProgress,
  getAllPlaybackProgress,
} from "@/lib/playback-progress";

export async function GET(request: Request) {
  try {
    const auth = await getApiAuth(request);
    const user = auth ? await (await getDb()).collection("users").findOne({ _id: new ObjectId(auth.userId) }) : null;
    if (!auth || !isUserDev(user)) {
      return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const streamId = searchParams.get("streamId");

    if (streamId) {
      const progress = getPlaybackProgress(streamId);
      return NextResponse.json({ progress });
    }

    const allProgress = getAllPlaybackProgress();
    return NextResponse.json({ progress: allProgress });
  } catch (error: any) {
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const auth = await getApiAuth(request);
    const user = auth ? await (await getDb()).collection("users").findOne({ _id: new ObjectId(auth.userId) }) : null;
    if (!auth || !isUserDev(user)) {
      return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
    }

    const body = await request.json();
    const { streamId, currentTime, duration, title } = body;

    if (!streamId || typeof currentTime !== "number") {
      return NextResponse.json(
        { error: "streamId e currentTime são obrigatórios" },
        { status: 400 }
      );
    }

    const progress = savePlaybackProgress(streamId, currentTime, duration, title);
    return NextResponse.json({ success: true, progress });
  } catch (error: any) {
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

export async function DELETE(request: Request) {
  try {
    const auth = await getApiAuth(request);
    const user = auth ? await (await getDb()).collection("users").findOne({ _id: new ObjectId(auth.userId) }) : null;
    if (!auth || !isUserDev(user)) {
      return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const streamId = searchParams.get("streamId");

    if (!streamId) {
      return NextResponse.json({ error: "streamId é obrigatório" }, { status: 400 });
    }

    clearPlaybackProgress(streamId);
    return NextResponse.json({ success: true });
  } catch (error: any) {
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
