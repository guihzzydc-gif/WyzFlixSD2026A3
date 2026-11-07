import { ObjectId } from "mongodb";
import { getClientPromise, getDb } from "@/lib/db";
import { getPlanById } from "@/lib/plans";
import { PURINCASH_ID_PATTERN, parseMetadata } from "@/lib/purincash";

let ready: Promise<unknown> | undefined;
export async function ensurePaymentIndexes() {
  const db = await getDb();
  ready ??= Promise.all([
    db.collection("payments").createIndex({ paymentId: 1 }, { unique: true, partialFilterExpression: { paymentId: { $type: "string" } } }),
    db.collection("invoices").createIndex({ paymentId: 1 }, { unique: true }),
    // Deduplicação de webhooks do PurinCash (X-Webhook-Id)
    db.collection("webhook_events").createIndex({ webhookId: 1 }, { unique: true }),
  ]).catch(error => { ready = undefined; throw error; });
  await ready;
}

// The provider response must come from a server-to-server authenticated lookup.
// Formato PurinCash: { paymentId: "psc_...", status: "paid", amountCents, paidAt, metadata: string JSON }
export async function applyApprovedPayment(payment: any, expectedUserId?: string) {
  const metadata = parseMetadata(payment);
  const userId = metadata.user_id;
  const planId = metadata.plan_id;
  const plan = typeof planId === "string" ? getPlanById(planId) : undefined;
  const paymentId = String(payment.paymentId || payment.id || "");
  const paidAt = new Date(payment.paidAt || payment.updatedAt || payment.createdAt);
  const amountCents = Number(payment.amountCents);
  if (payment.status !== "paid" || typeof userId !== "string" || !ObjectId.isValid(userId) ||
      (expectedUserId && expectedUserId !== userId) || !PURINCASH_ID_PATTERN.test(paymentId) || !plan ||
      !Number.isFinite(amountCents) ||
      amountCents !== Math.round(plan.price * 100) || !Number.isFinite(paidAt.getTime())) {
    throw new Error("INVALID_PAYMENT");
  }
  const amount = amountCents / 100;
  await ensurePaymentIndexes();
  const db = await getDb();
  const client = await getClientPromise();
  const session = client.startSession();
  const expiresAt = new Date(paidAt.getTime() + plan.durationDays * 86400000);
  try {
    await session.withTransaction(async () => {
      const user = await db.collection("users").findOne({ _id: new ObjectId(userId) }, { session });
      if (!user) throw new Error("INVALID_PAYMENT_USER");
      const existing = await db.collection("payments").findOne({ paymentId }, { session });
      if (existing?.["userId"] && String(existing["userId"]) !== userId) throw new Error("PAYMENT_OWNER_MISMATCH");
      // The same approved payment never changes its expiration on retries.
      if (existing?.["appliedAt"]) return;
      await db.collection("users").updateOne({
        _id: new ObjectId(userId), $or: [
          { "subscription.paymentApprovedAt": { $exists: false } },
          { "subscription.paymentApprovedAt": { $lte: paidAt } },
        ],
      }, { $set: { subscription: {
        planId: plan.id, planName: plan.name, status: "active", screens: plan.screens,
        price: plan.price, expiresAt, paymentId, paymentApprovedAt: paidAt, updatedAt: new Date(),
      } } }, { session });
      await db.collection("invoices").updateOne({ paymentId }, { $setOnInsert: {
        userId: new ObjectId(userId), paymentId, planId: plan.id, planName: plan.name,
        amount, status: "paid", paymentMethod: "pix", paidAt, createdAt: new Date(),
      } }, { upsert: true, session });
      await db.collection("payments").updateOne({ paymentId }, { $set: {
        userId: new ObjectId(userId), planId: plan.id, status: "approved", paidAt,
        appliedAt: new Date(), updatedAt: new Date(),
      } }, { upsert: true, session });
    });
    return { planName: plan.name, expiresAt };
  } finally { await session.endSession(); }
}
