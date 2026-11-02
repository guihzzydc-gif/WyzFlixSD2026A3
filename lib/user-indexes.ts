import { getDb } from "@/lib/db";
let ready: Promise<unknown> | undefined;
export async function ensureUserEmailIndex() {
  const db = await getDb();
  ready ??= db.collection("users").createIndex({ email: 1 }, {
    name: "email_unique_case_insensitive", unique: true,
    collation: { locale: "en", strength: 2 }, partialFilterExpression: { email: { $type: "string" } },
  }).catch(error => { ready = undefined; throw error; });
  await ready;
}
