import { ObjectId } from "mongodb";
import { AppResponse as NextResponse } from "@/server/lib/http-response";
import { getApiAuth } from "@/lib/api-auth";
import { getDb } from "@/lib/db";

export async function GET(request: Request) {
  try {
    const auth = await getApiAuth(request);
    if (!auth) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    const url = new URL(request.url);
    const channelId = url.searchParams.get("channelId");
    const instanceId = url.searchParams.get("instanceId");

    if (!channelId && !instanceId) {
      return NextResponse.json({ error: "channelId ou instanceId é necessário" }, { status: 400 });
    }

    if (!await canAccessChannel(auth.userId, channelId)) return NextResponse.json({ error: "Forbidden room" }, { status: 403 });
    const db = await getDb();
    const query: any = {};
    if (channelId) query.channelId = channelId;
    else if (instanceId) query.instanceId = instanceId;

    const activityRoom = await db.collection("discord_activity_rooms").findOne(query);

    return NextResponse.json({ room: activityRoom || null });
  } catch (error: any) {
    console.error("[Discord Activity Sync GET]", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const auth = await getApiAuth(request);
    if (!auth) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    const body = await request.json();
    const { channelId, guildId, instanceId, partyId, mediaInfo, playbackState, currentTime } = body;

    if (!channelId && !instanceId) {
      return NextResponse.json({ error: "channelId ou instanceId é necessário" }, { status: 400 });
    }

    if ((channelId && typeof channelId !== "string") || (instanceId && typeof instanceId !== "string")) return NextResponse.json({ error: "Invalid room" }, { status: 400 });
    if (!await canAccessChannel(auth.userId, channelId)) return NextResponse.json({ error: "Forbidden room" }, { status: 403 });
    const db = await getDb();
    if (typeof partyId !== "string") return NextResponse.json({ error: "Invalid party" }, { status: 400 });
    const party = await db.collection("watch_parties").findOne({ partyId, hostUserId: auth.userId, status: "active" });
    if (!party) return NextResponse.json({ error: "Forbidden party" }, { status: 403 });
    const query: any = channelId ? { channelId } : { instanceId };

    const updateDoc: any = {
      guildId: guildId || null,
      channelId: channelId || null,
      instanceId: instanceId || null,
      partyId: partyId || null,
      mediaInfo: mediaInfo || null,
      playbackState: playbackState || "playing",
      currentTime: typeof currentTime === "number" ? currentTime : 0,
      updatedAt: new Date(),
      updatedBy: {
        userId: auth?.userId || null,
        name: auth?.name || "Usuário Discord",
      },
    };

    await db.collection("discord_activity_rooms").updateOne(
      query,
      {
        $set: updateDoc,
        $setOnInsert: {
          createdAt: new Date(),
        },
      },
      { upsert: true }
    );

    return NextResponse.json({ success: true, room: updateDoc });
  } catch (error: any) {
    console.error("[Discord Activity Sync POST]", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

// Check current Discord membership server-side; instance IDs alone do not prove access.
async function canAccessChannel(userId: string, channelId: unknown): Promise<boolean> {
  if (typeof channelId !== "string" || !/^\d{17,20}$/.test(channelId)) return false;
  const botToken = process.env["DISCORD_BOT_TOKEN"];
  if (!botToken) return false;
  const db = await getDb();
  const user = await db.collection("users").findOne({ _id: new ObjectId(userId) });
  const token = user?.["discord"]?.accessToken;
  if (typeof token !== "string") return false;
  const channelResponse = await fetch("https://discord.com/api/v10/channels/" + channelId, {
    headers: { Authorization: "Bot " + botToken }, cache: "no-store", signal: AbortSignal.timeout(5000),
  });
  if (!channelResponse.ok) return false;
  const channel = await channelResponse.json();
  if (!channel.guild_id) return false;
  const guildResponse = await fetch("https://discord.com/api/v10/users/@me/guilds", {
    headers: { Authorization: "Bearer " + token }, cache: "no-store", signal: AbortSignal.timeout(5000),
  });
  if (!guildResponse.ok) return false;
  const guilds = await guildResponse.json();
  return Array.isArray(guilds) && guilds.some((guild: any) => {
    if (guild.id !== channel.guild_id) return false;
    const permissions = BigInt(guild.permissions || "0");
    return guild.owner || (permissions & BigInt(8)) !== BigInt(0) || (permissions & BigInt(32)) !== BigInt(0);
  });
}
