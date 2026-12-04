import { randomBytes, scrypt, timingSafeEqual, type ScryptOptions } from "node:crypto";

const OPTS: ScryptOptions = { N: 32768, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };

function derive(password: string, salt: Buffer): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scrypt(password.normalize("NFKC"), salt, 64, OPTS, (err, key) => (err ? reject(err) : resolve(key)));
  });
}

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  return salt.toString("hex") + ":" + (await derive(password, salt)).toString("hex");
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const [salt, hash] = stored.split(":");
  if (!salt || !hash) return false;
  const want = Buffer.from(hash, "hex");
  const got = await derive(password, Buffer.from(salt, "hex"));
  return want.length === got.length && timingSafeEqual(want, got);
}
