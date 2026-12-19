import { clearSession, getSession } from "@/lib/session";
import { ApiError, detailFrom, friendlyMessage, isAuthPath, joinSignals, parseBody } from "@/lib/http";

export { ApiError, friendlyMessage };

const BASE = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000";

const TIMEOUT_MS = 15000;

let leaving = false;

export async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const token = getSession()?.token;
  const timeout = new AbortController();
  const timer = setTimeout(() => timeout.abort(), TIMEOUT_MS);
  // The caller's own signal (TanStack Query cancels stale requests with it) and our timeout both apply.
  const signal = joinSignals(init?.signal, timeout.signal);
  try {
    const res = await fetch(BASE + path, {
      ...init,
      signal,
      headers: {
        // Only sent with a body, so plain GET calls do not need a CORS preflight.
        ...(init?.body ? { "Content-Type": "application/json" } : {}),
        ...(token && token !== "demo" ? { Authorization: "Bearer " + token } : {}),
        ...(init?.headers ?? {}),
      },
    });
    if (res.status === 401 && typeof window !== "undefined" && !isAuthPath(path) && !leaving) {
      // Only one redirect, even when several requests fail together.
      leaving = true;
      clearSession();
      window.location.assign("/login?expired=1");
    }
    if (!res.ok) {
      console.warn("API " + res.status + " " + path);
      const body = await res.text().catch(() => "");
      throw new ApiError(res.status, friendlyMessage(res.status), detailFrom(res.status, body));
    }
    if (res.status === 204) return undefined as T;
    return parseBody<T>(await res.text());
  } catch (err) {
    if (err instanceof ApiError) throw err;
    if (init?.signal?.aborted) throw err; // cancelled by the caller on purpose
    if (err instanceof DOMException && err.name === "AbortError") throw new ApiError(0, friendlyMessage(0));
    throw new ApiError(-1, friendlyMessage(-1));
  } finally {
    clearTimeout(timer);
  }
}
