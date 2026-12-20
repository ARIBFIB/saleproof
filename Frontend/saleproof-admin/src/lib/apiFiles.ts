import { clearSession, getSession } from "@/lib/session";
import { ApiError, detailFrom, friendlyMessage, parseBody } from "@/lib/http";

// Calls that api() in src/lib/api.ts cannot make: sending a real file as the body, and reading a file back as a Blob.
// Same sign-in header, same friendly errors, longer time limits.
const BASE = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000";
const UPLOAD_TIMEOUT_MS = 5 * 60 * 1000;
const READ_TIMEOUT_MS = 60 * 1000;

let leaving = false;

async function call(method: string, path: string, body: Blob | undefined, headers: Record<string, string>, timeoutMs: number): Promise<Response> {
  const token = getSession()?.token;
  const timeout = new AbortController();
  const timer = setTimeout(() => timeout.abort(), timeoutMs);
  try {
    const res = await fetch(BASE + path, {
      method,
      body,
      signal: timeout.signal,
      headers: { ...(token && token !== "demo" ? { Authorization: "Bearer " + token } : {}), ...headers },
    });
    if (res.status === 401 && typeof window !== "undefined" && !leaving) {
      leaving = true;
      clearSession();
      window.location.assign("/login?expired=1");
    }
    if (!res.ok) {
      console.warn("API " + res.status + " " + path);
      const text = await res.text().catch(() => "");
      throw new ApiError(res.status, friendlyMessage(res.status), detailFrom(res.status, text));
    }
    return res;
  } catch (err) {
    if (err instanceof ApiError) throw err;
    if (err instanceof DOMException && err.name === "AbortError") throw new ApiError(0, friendlyMessage(0));
    throw new ApiError(-1, friendlyMessage(-1));
  } finally {
    clearTimeout(timer);
  }
}

// The request body IS the file (see POST /media in saleproof-api).
export async function apiUpload<T>(method: "POST" | "PUT", path: string, file: Blob, headers: Record<string, string>): Promise<T> {
  const res = await call(method, path, file, headers, UPLOAD_TIMEOUT_MS);
  return parseBody<T>(await res.text());
}

export async function apiBlob(path: string): Promise<Blob> {
  const res = await call("GET", path, undefined, {}, READ_TIMEOUT_MS);
  return res.blob();
}
