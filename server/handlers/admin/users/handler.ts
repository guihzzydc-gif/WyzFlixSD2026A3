import { isValidPassword } from "@/lib/password-policy";
import { ensureUserEmailIndex } from "@/lib/user-indexes";
import { AppResponse as NextResponse } from "@/server/lib/http-response";
import { getSession } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { ObjectId } from "mongodb";
import { isUserDev, getSubscriptionInfo } from "@/lib/subscription";
import bcrypt from "bcryptjs";
import { getPlanById } from "@/lib/plans";

// Middleware interno para validar se quem está requisitando é DEV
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

export async function GET(request: Request) {
  try {
    const auth = await getAuthenticatedDev();
    if (!auth) {
      return NextResponse.json({ error: "Acesso restrito a desenvolvedores" }, { status: 403 });
    }

    const { searchParams } = new URL(request.url);
    const q = searchParams.get("q") || "";
    const filterPlan = searchParams.get("plan");
    const filterStatus = searchParams.get("status");

    const query: any = {};

    if (q.trim()) {
      const regex = new RegExp(q.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
      query.$or = [
        { name: regex },
        { email: regex },
        { "discord.username": regex },
        { "discord.id": regex },
        { "profiles.name": regex },
        { "profiles.discord.username": regex },
        { "profiles.discord.id": regex },
      ];
    }

    if (filterStatus === "suspended") {
      query.isSuspended = true;
    } else if (filterStatus === "active") {
      query.isSuspended = { $ne: true };
    }

    const users = await auth.db
      .collection("users")
      .find(query)
      .sort({ createdAt: -1 })
      .toArray();

    const formattedUsers = users.map((u) => {
      const subInfo = getSubscriptionInfo(u);
      const isDev = isUserDev(u);

      // Extract discord info from user level or profile level
      let discordInfo = u["discord"] || null;
      if (!discordInfo && Array.isArray(u["profiles"])) {
        const found = u["profiles"].find((p: any) => p.discord?.id);
        if (found) discordInfo = found.discord;
      }

      return {
        id: u._id.toString(),
        name: u["name"] || "Sem nome",
        email: u["email"],
        role: u["role"] || "user",
        isDev,
        isSuspended: Boolean(u["isSuspended"]),
        createdAt: u["createdAt"] || null,
        profilesCount: Array.isArray(u["profiles"]) ? u["profiles"].length : 1,
        discord: discordInfo
          ? {
              id: discordInfo.id,
              username: discordInfo.username,
              globalName: discordInfo.globalName || discordInfo.username,
              avatar: discordInfo.avatar,
            }
          : null,
        subscription: subInfo,
      };
    });

    // Client-side plan filtering if specified
    let result = formattedUsers;
    if (filterPlan) {
      if (filterPlan === "none") {
        result = result.filter((u) => !u.subscription.hasActiveSubscription && !u.isDev);
      } else if (filterPlan === "dev") {
        result = result.filter((u) => u.isDev);
      } else {
        result = result.filter((u) => u.subscription.planId === filterPlan);
      }
    }

    return NextResponse.json({ users: result });
  } catch (error: any) {
    if (error?.code === 11000) return NextResponse.json({ error: "E-mail ja cadastrado." }, { status: 409 });
    console.error("[Admin Users List error]:", error);
    return NextResponse.json({ error: "Erro interno do servidor" }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const auth = await getAuthenticatedDev();
    if (!auth) {
      return NextResponse.json({ error: "Acesso restrito a desenvolvedores" }, { status: 403 });
    }

    const { name, email, password, role, planId, durationDays } = await request.json();

    if (typeof email !== "string" || !isValidPassword(password)) {
      return NextResponse.json({ error: "E-mail e senha são obrigatórios" }, { status: 400 });
    }

    await ensureUserEmailIndex();
    const cleanEmail = email.trim().toLowerCase();
    const existing = await auth.db.collection("users").findOne({ email: cleanEmail });
    if (existing) {
      return NextResponse.json({ error: "Este e-mail já está cadastrado" }, { status: 400 });
    }

    const hashedPassword = await bcrypt.hash(password, 10);
    const profileId = crypto.randomUUID();

    let initialSubscription: any = {
      status: "inactive",
      planId: null,
      planName: null,
      screens: 0,
      expiresAt: null,
    };

    if (planId) {
      if (planId === "vitalicio" || planId === "vitalicio_dev") {
        initialSubscription = {
          planId: "vitalicio",
          planName: "Acesso Vitalício VIP",
          status: "active",
          screens: 5,
          isLifetime: true,
          expiresAt: null,
          updatedAt: new Date(),
        };
      } else {
        const plan = getPlanById(planId);
        const days = durationDays || plan?.durationDays || 30;
        const expiresAt = new Date(Date.now() + days * 24 * 60 * 60 * 1000);

        initialSubscription = {
          planId: plan?.id || planId,
          planName: plan?.name || "Plano WyzFlix",
          status: "active",
          screens: plan?.screens || 2,
          price: plan?.price || 16.90,
          expiresAt,
          updatedAt: new Date(),
        };
      }
    }

    const newUser = {
      name: name || "",
      email: cleanEmail,
      password: hashedPassword,
      role: role === "admin" ? "admin" : "user",
      isSuspended: false,
      subscription: initialSubscription,
      createdAt: new Date(),
      profiles: [
        {
          id: profileId,
          name: name || "Visitante",
          avatarUrl: "https://i.pinimg.com/736x/c0/27/be/c027bec07c2dc08b9df60921dfd539bd.jpg",
        },
      ],
    };

    const insertResult = await auth.db.collection("users").insertOne(newUser);

    return NextResponse.json({
      success: true,
      message: "Conta criada com sucesso",
      userId: insertResult.insertedId.toString(),
    });
  } catch (error: any) {
    console.error("[Admin Create User error]:", error);
    return NextResponse.json({ error: "Erro interno do servidor" }, { status: 500 });
  }
}
