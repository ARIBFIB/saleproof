import { isIP } from "node:net";
import { parseSecretsKey } from "./integrations/secrets.ts";

export type Config = {
  // Folder where uploaded files (Media Library, Downloads) are kept. Not in git.
  uploadDir: string;
  mongoUri: string;
  mongoDb: string;
  port: number;
  host: string;
  corsOrigins: string[];
  logLevel: string;
  // Which addresses are our own proxies (see parseTrustProxy). false = nobody is believed about the visitor's address.
  trustProxy: false | string[];
  // NODE_ENV=production: the server refuses to start half set up.
  production: boolean;
};

const LEVELS = ["fatal", "error", "warn", "info", "debug", "trace", "silent"];

const PROXY_NAMES = ["loopback", "linklocal", "uniquelocal"];

// TRUST_PROXY = which addresses are your own proxies, the only ones allowed to tell the server the visitor's real
// address (the X-Forwarded-For header). A comma list of addresses, networks or names:
//   127.0.0.1,10.0.0.0/8   or   loopback   or   uniquelocal   (loopback, linklocal, uniquelocal = private networks)
//   empty or false         nobody. Right for your own PC, and for a server that visitors reach directly.
// Not allowed, on purpose: "true" (believes every X-Forwarded-For, so any visitor could fake an address and escape
// the login and order rate limits) and a number of proxies (this Fastify version silently trusts nobody then, so the
// setting would look right and do nothing).
export function parseTrustProxy(raw: string | undefined): false | string[] {
  const v = (raw ?? "").trim();
  if (v === "" || v === "0" || v.toLowerCase() === "false") return false;
  if (v.toLowerCase() === "true") {
    throw new Error("TRUST_PROXY=true is not allowed (any visitor could fake their address). List your proxy addresses, for example loopback or 10.0.0.0/8.");
  }
  if (/^\d+$/.test(v)) {
    throw new Error(
      "TRUST_PROXY as a number of proxies is not supported (it would silently trust nobody). List your proxy addresses, for example loopback or 10.0.0.0/8.",
    );
  }
  const parts = v
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  const good = (p: string) => {
    if (PROXY_NAMES.includes(p.toLowerCase())) return true;
    const [ip, mask, extra] = p.split("/");
    const kind = isIP(ip ?? "");
    if (kind === 0 || extra !== undefined) return false;
    return mask === undefined || (/^\d{1,3}$/.test(mask) && Number(mask) <= (kind === 4 ? 32 : 128));
  };
  if (parts.length === 0 || !parts.every(good)) {
    throw new Error("TRUST_PROXY must be empty or a comma separated list of proxy addresses (for example loopback, 127.0.0.1 or 10.0.0.0/8).");
  }
  return parts;
}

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
  const trustProxy = parseTrustProxy(env.TRUST_PROXY);
  // A real server must not start half set up. On your own PC (NODE_ENV not "production") none of this applies.
  const production = env.NODE_ENV === "production";
  if (production) {
    if (!parseSecretsKey(env.SECRETS_KEY))
      throw new Error("SECRETS_KEY is required when NODE_ENV=production (saved Integration secrets cannot be locked without it).");
    const origins = (env.CORS_ORIGINS ?? "")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    if (origins.length === 0) throw new Error("CORS_ORIGINS must be set when NODE_ENV=production (the address of the admin and client sites).");
    if (origins.includes("*")) throw new Error("CORS_ORIGINS must not contain * when NODE_ENV=production. List the real sites.");
  }
  return {
    uploadDir: env.UPLOAD_DIR?.trim() || "uploads",
    mongoUri,
    mongoDb: env.MONGODB_DB?.trim() || "saleproof",
    port,
    host: env.HOST?.trim() || "127.0.0.1",
    corsOrigins: (env.CORS_ORIGINS ?? "http://localhost:3001,http://localhost:3002")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean),
    logLevel,
    trustProxy,
    production,
  };
}
