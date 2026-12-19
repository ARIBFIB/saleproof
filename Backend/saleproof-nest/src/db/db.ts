import { promises as dns } from "node:dns";
import mongoose from "mongoose";
import type { Config } from "../config/config";

mongoose.set("strictQuery", true);
// Blocks query injection such as { "email": { "$ne": null } } coming from a request.
mongoose.set("sanitizeFilter", true);

// Some home and office DNS servers refuse the SRV lookup that mongodb+srv:// needs.
async function useWorkingDns(uri: string): Promise<void> {
  if (!uri.startsWith("mongodb+srv://")) return;
  const host = new URL(uri).hostname;
  try {
    await dns.resolveSrv("_mongodb._tcp." + host);
  } catch {
    dns.setServers(["8.8.8.8", "1.1.1.1"]);
  }
}

export async function connectDb(config: Config): Promise<void> {
  await useWorkingDns(config.mongoUri);
  await mongoose.connect(config.mongoUri, { dbName: config.mongoDb, serverSelectionTimeoutMS: 10000 });
}

export async function pingDb(): Promise<boolean> {
  try {
    if (mongoose.connection.readyState !== 1 || !mongoose.connection.db) return false;
    await mongoose.connection.db.admin().ping();
    return true;
  } catch {
    return false;
  }
}

export async function closeDb(): Promise<void> {
  await mongoose.disconnect();
}
