import { ObjectId } from "mongodb";
import { getClientPromise, getDb } from "@/lib/db";
import { getPlanById } from "@/lib/plans";

let ready: Promise<unknown> | undefined;
export async function ensurePaymentIndexes() {
  const db = await getDb();
  ready ??= Promise.all([
    db.collection("payments").createIndex({ paymentId: 1 }, { unique: true, partialFilterExpression: { paymentId: { $type: "string" } } }),
    db.collection("invoices").createIndex({ paymentId: 1 }, { unique: true }),
  ]).catch(error => { ready = undefined; throw error; });
  await ready;
}

// The provider response must come from a server-to-server authenticated lookup.
export async function applyApprovedPayment(payment: any, expectedUserId?: string) {
  const userId = payment.metadata?.user_id;
  const plan = getPlanById(payment.metadata?.plan_id);
  const paymentId = String(payment.id || "");
  const paidAt = new Date(payment.date_approved);
  const amount = Number(payment.transaction_amount);
  if (payment.status !== "approved" || typeof userId !== "string" || !ObjectId.isValid(userId) ||
      (expectedUserId && expectedUserId !== userId) || !/^\d+$/.test(paymentId) || !plan ||
      payment.currency_id !== "BRL" || !Number.isFinite(amount) ||
      Math.round(amount * 100) !== Math.round(plan.price * 100) || !Number.isFinite(paidAt.getTime())) {
    throw new Error("INVALID_PAYMENT");
  }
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
        amount, status: "paid", paymentMethod: payment.payment_method_id || "pix", paidAt, createdAt: new Date(),
      } }, { upsert: true, session });
      await db.collection("payments").updateOne({ paymentId }, { $set: {
        userId: new ObjectId(userId), planId: plan.id, status: "approved", paidAt,
        appliedAt: new Date(), updatedAt: new Date(),
      } }, { upsert: true, session });
    });
    return { planName: plan.name, expiresAt };
  } finally { await session.endSession(); }
}
