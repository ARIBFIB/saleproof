import { clearSession, getSession } from "@/lib/session";

const BASE = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000";

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

const TIMEOUT_MS = 15000;

export async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const token = getSession()?.token;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(BASE + path, {
      ...init,
      signal: init?.signal ?? ctrl.signal,
      headers: {
        // Only sent with a body, so plain GET calls do not need a CORS preflight.
        ...(init?.body ? { "Content-Type": "application/json" } : {}),
        ...(token && token !== "demo" ? { Authorization: "Bearer " + token } : {}),
        ...(init?.headers ?? {}),
      },
    });
    if (res.status === 401 && typeof window !== "undefined" && path !== "/auth/login") {
      clearSession();
      window.location.assign("/login");
    }
    if (!res.ok) throw new ApiError(res.status, "API " + res.status + " " + path);
    if (res.status === 204) return undefined as T;
    const text = await res.text();
    return (text ? JSON.parse(text) : undefined) as T;
  } catch (err) {
    if (err instanceof DOMException && err.name === "AbortError") {
      throw new ApiError(0, "Request timed out: " + path);
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}