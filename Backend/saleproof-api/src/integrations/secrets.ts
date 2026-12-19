import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

// SECRETS_KEY in .env: 32 random bytes as 64 hex letters (or base64). Returns null when it is not set.
// Make one with:  node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
export function parseSecretsKey(raw: string | undefined | null): Buffer | null {
  const v = (raw ?? "").trim();
  if (!v) return null;
  const key = /^[0-9a-fA-F]{64}$/.test(v) ? Buffer.from(v, "hex") : Buffer.from(v, "base64");
  if (key.length !== 32) throw new Error("SECRETS_KEY must be 32 bytes (64 hex letters).");
  return key;
}

// AES-256-GCM. Result: v1:iv:tag:data (base64 parts). A changed value fails to decrypt.
export function encryptSecret(key: Buffer, text: string): string {
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", key, iv);
  const data = Buffer.concat([c.update(text, "utf8"), c.final()]);
  return "v1:" + [iv, c.getAuthTag(), data].map((b) => b.toString("base64")).join(":");
}

export function decryptSecret(key: Buffer, packed: string): string {
  const [v, iv, tag, data] = packed.split(":");
  if (v !== "v1" || !iv || !tag || data === undefined) throw new Error("Not an encrypted value.");
  const d = createDecipheriv("aes-256-gcm", key, Buffer.from(iv, "base64"));
  d.setAuthTag(Buffer.from(tag, "base64"));
  return Buffer.concat([d.update(Buffer.from(data, "base64")), d.final()]).toString("utf8");
}