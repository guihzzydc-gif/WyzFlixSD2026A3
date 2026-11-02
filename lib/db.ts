import crypto from "crypto";
import { MongoClient, Db } from "mongodb";

if (typeof globalThis.crypto === "undefined") {
  // @ts-ignore
  globalThis.crypto = crypto;
}

function getMongoUri(): string {
  const uri = process.env["MONGODB_URI"] || process.env["MONGO_URI"];
  if (!uri) throw new Error("MONGODB_URI must be configured.");
  return uri;
}
const options = {
  maxPoolSize: 10,
  serverSelectionTimeoutMS: 5000,
  socketTimeoutMS: 45000,
};

declare global {
  var _mongoClientPromise: Promise<MongoClient> | undefined;
  var _mongoClientInstance: MongoClient | undefined;
}

export function getClientPromise(): Promise<MongoClient> {
  if (global._mongoClientInstance) {
    return Promise.resolve(global._mongoClientInstance);
  }

  if (!global._mongoClientPromise) {
    const client = new MongoClient(getMongoUri(), options);
    global._mongoClientPromise = client
      .connect()
      .then((connectedClient) => {
        global._mongoClientInstance = connectedClient;
        return connectedClient;
      })
      .catch((err) => {
        console.warn("[MongoDB] Connection warning (will retry on next request):", err?.message || err);
        global._mongoClientPromise = undefined;
        global._mongoClientInstance = undefined;
        throw err;
      });
  }

  return global._mongoClientPromise;
}

export default getClientPromise;

export async function getDb(): Promise<Db> {
  try {
    const client = await getClientPromise();
    return client.db(process.env["MONGODB_DB"] || undefined);
  } catch (error) {
    // Reset client promise so next call tries to reconnect
    global._mongoClientPromise = undefined;
    global._mongoClientInstance = undefined;
    throw error;
  }
}

