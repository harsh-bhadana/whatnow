import { Db, MongoClient } from "mongodb";
import { env } from "@/env";

const globalWithMongo = globalThis as typeof globalThis & {
  _mongoClientPromise?: Promise<MongoClient>;
};

function getClientPromise(): Promise<MongoClient> {
  if (!env.MONGODB_URI) {
    throw new Error('Missing environment variable: "MONGODB_URI"');
  }

  if (!globalWithMongo._mongoClientPromise) {
    const client = new MongoClient(env.MONGODB_URI);
    globalWithMongo._mongoClientPromise = client.connect();
  }

  return globalWithMongo._mongoClientPromise;
}

export const DB_NAME = env.MONGODB_DB_NAME || "whatNow";

export async function getDb(): Promise<Db> {
  const client = await getClientPromise();
  return client.db(DB_NAME);
}

// Keep default export as a lazy proxy-compatible promise getter for MongoDBAdapter.
// Note: MongoDBAdapter resolves the promise on first DB call, not at module import time.
const clientPromise: Promise<MongoClient> = process.env.MONGODB_URI
  ? getClientPromise()
  : (new Promise<never>(() => {
      // Intentionally unresolved during build-time module evaluation without MONGODB_URI.
    }) as Promise<MongoClient>);

export default clientPromise;

