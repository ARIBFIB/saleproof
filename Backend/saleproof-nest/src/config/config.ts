export type Config = {
  // Folder where uploaded files (Media Library, Downloads) are kept. Not in git.
  uploadDir: string;
  mongoUri: string;
  mongoDb: string;
  port: number;
  host: string;
  corsOrigins: string[];
  logLevel: string;
};

const LEVELS = ["fatal", "error", "warn", "info", "debug", "trace", "silent"];

// Reads settings from the environment and stops early with a clear message when one is wrong.
export function loadConfig(env: Record<string, string | undefined> = process.env): Config {
  const mongoUri = (env.MONGODB_URI ?? "").trim();
  if (!/^mongodb(\+srv)?:\/\//.test(mongoUri) || mongoUri.includes("<")) {
    throw new Error("MONGODB_URI is missing or not complete. Put your Atlas connection string in .env");
  }
  const port = Number(env.PORT ?? 4000);
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error("PORT must be a number from 1 to 65535");
  const logLevel = env.LOG_LEVEL ?? "info";
  if (!LEVELS.includes(logLevel)) throw new Error("LOG_LEVEL must be one of: " + LEVELS.join(", "));
  return {
    uploadDir: env.UPLOAD_DIR?.trim() || "uploads",
    mongoUri,
    mongoDb: env.MONGODB_DB?.trim() || "saleproof",
    port,
    host: env.HOST?.trim() || "127.0.0.1",
    corsOrigins: (env.CORS_ORIGINS ?? "http://localhost:3001,http://localhost:3002").split(",").map((s) => s.trim()).filter(Boolean),
    logLevel,
  };
}
