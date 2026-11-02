import { createHash } from "node:crypto";
import { getDb } from "@/lib/db";

let indexReady: Promise<unknown> | undefined;
export async function consumeRateLimit(key: string, maximum: number, windowMs = 15 * 60 * 1000): Promise<boolean> {
  const db = await getDb();
  const collection = db.collection<{ _id: string; count: number; expiresAt: Date }>("security_rate_limits");
  indexReady ??= collection.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 }).catch(error => {
    indexReady = undefined;
    throw error;
  });
  await indexReady;
  const bucket = Math.floor(Date.now() / windowMs);
  const id = createHash("sha256").update(`${key}:${bucket}`).digest("hex");
  const result = await collection.findOneAndUpdate(
    { _id: id },
    { $inc: { count: 1 }, $setOnInsert: { expiresAt: new Date((bucket + 2) * windowMs) } },
    { upsert: true, returnDocument: "after", includeResultMetadata: false }
  );
  return Boolean(result && result.count <= maximum);
}
