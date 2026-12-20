import { createHash } from "node:crypto";
import type { FastifyRequest } from "fastify";
import type { AuthStore, UserRecord } from "./store.ts";

export const sha = (token: string) => createHash("sha256").update(token).digest("hex");

export function bearer(req: FastifyRequest): string {
  const h = req.headers.authorization ?? "";
  return h.startsWith("Bearer ") ? h.slice(7) : "";
}

// Sign-in by cookie: the browser keeps the token in an HttpOnly cookie, so a script on the page can never read it.
export const SESSION_COOKIE = "sp_session";
// A cookie is sent by the browser on any request, even one started by another site. So a cookie session that changes
// something must also carry this header. A cross-site form cannot add it, and a cross-site script is stopped by CORS.
export const CSRF_HEADER = "x-sp-csrf";
const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

export function cookieValue(req: FastifyRequest, name: string): string {
  for (const part of (req.headers.cookie ?? "").split(";")) {
    const i = part.indexOf("=");
    if (i < 0 || part.slice(0, i).trim() !== name) continue;
    try {
      return decodeURIComponent(part.slice(i + 1).trim());
    } catch {
      return "";
    }
  }
  return "";
}

// The token that signs this request in: the Bearer header first, else the cookie (a cookie that changes something needs the CSRF header).
export function sessionToken(req: FastifyRequest): string {
  const b = bearer(req);
  if (b) return b;
  const c = cookieValue(req, SESSION_COOKIE);
  if (!c) return "";
  if (!SAFE_METHODS.has(req.method) && req.headers[CSRF_HEADER] !== "1") return "";
  return c;
}

export function sessionCookie(token: string, opts: { secure: boolean; maxAgeSec?: number }): string {
  const p = [SESSION_COOKIE + "=" + encodeURIComponent(token), "Path=/", "HttpOnly", "SameSite=Lax"];
  if (opts.secure) p.push("Secure");
  if (opts.maxAgeSec) p.push("Max-Age=" + Math.floor(opts.maxAgeSec));
  return p.join("; ");
}

export function clearedCookie(secure: boolean): string {
  return SESSION_COOKIE + "=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0" + (secure ? "; Secure" : "");
}

// The signed-in user of a request, or null.
export async function currentUser(store: AuthStore, req: FastifyRequest): Promise<UserRecord | null> {
  const token = sessionToken(req);
  if (!token) return null;
  const session = await store.findSession(sha(token));
  if (!session || session.expiresAt.getTime() <= Date.now()) return null;
  const user = await store.findUserById(session.userId);
  return user && user.active ? user : null;
}
