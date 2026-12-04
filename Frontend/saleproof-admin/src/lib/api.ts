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

// Plain-language text for each kind of failure. The technical detail goes to the console only.
export function friendlyMessage(status: number): string {
  if (status === 0) return "The server did not answer in time. Check your connection and try again.";
  if (status === 401) return "Your session ended. Please sign in again.";
  if (status === 403) return "Your account does not have permission to do this.";
  if (status === 404) return "We could not find what you asked for.";
  if (status === 429) return "Too many requests. Please wait a moment and try again.";
  if (status >= 500) return "Something went wrong on our side. Please try again in a moment.";
  return "The request could not be completed. Check the details and try again.";
}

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
    if (!res.ok) {
      console.warn("API " + res.status + " " + path);
      throw new ApiError(res.status, friendlyMessage(res.status));
    }
    if (res.status === 204) return undefined as T;
    const text = await res.text();
    return (text ? JSON.parse(text) : undefined) as T;
  } catch (err) {
    if (err instanceof DOMException && err.name === "AbortError") {
      throw new ApiError(0, friendlyMessage(0));
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}