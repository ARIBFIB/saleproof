import { ApiError, api } from "@/lib/api";
import { COOKIE_TOKEN, setSession } from "@/lib/session";
import { loadUsers, saveUsers } from "@/lib/users";

// "demo": checks the Admin Users list in this browser (testing only, not real security).
// "api": calls POST /auth/login on the backend and expects { token, user: { name, email, role } }.
export const AUTH_MODE: "demo" | "api" = process.env.NEXT_PUBLIC_AUTH_MODE === "api" ? "api" : "demo";

// Demo sign-in does NOT check passwords. In a production build it is refused,
// unless you deliberately set NEXT_PUBLIC_ALLOW_DEMO=1 (for example to test "npm run start" on your own PC).
export const DEMO_BLOCKED: boolean = AUTH_MODE === "demo" && process.env.NODE_ENV === "production" && process.env.NEXT_PUBLIC_ALLOW_DEMO !== "1";

export type LoginResult = { ok: true } | { ok: false; error: string };

const EMAIL_OK = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// ---- Too many wrong attempts: lock the form for a minute ----
// This is a convenience for honest users in this browser. Real protection must be on the backend.
const LOCK_KEY = "sp-admin-login-lock";
const MAX_FAILS = 5;
const LOCK_SECONDS = 60;
type Lock = { fails: number; until: number };

function readLock(): Lock {
  try {
    const raw = localStorage.getItem(LOCK_KEY);
    if (raw) {
      const v = JSON.parse(raw) as Lock;
      if (typeof v.fails === "number" && typeof v.until === "number") return v;
    }
  } catch {
    /* no saved lock */
  }
  return { fails: 0, until: 0 };
}

function writeLock(l: Lock): void {
  try {
    localStorage.setItem(LOCK_KEY, JSON.stringify(l));
  } catch {
    /* ignore */
  }
}

function clearLock(): void {
  try {
    localStorage.removeItem(LOCK_KEY);
  } catch {
    /* ignore */
  }
}

export function secondsLeft(): number {
  const left = readLock().until - Date.now();
  return left > 0 ? Math.ceil(left / 1000) : 0;
}

// Counts one wrong attempt. Returns the lock time in seconds if this attempt locked the form, else 0.
function recordFail(): number {
  const l = readLock();
  const base = l.until > 0 && l.until <= Date.now() ? 0 : l.fails;
  const fails = base + 1;
  if (fails >= MAX_FAILS) {
    writeLock({ fails: 0, until: Date.now() + LOCK_SECONDS * 1000 });
    return LOCK_SECONDS;
  }
  writeLock({ fails, until: 0 });
  return 0;
}

function lockedMessage(seconds: number): string {
  return "Too many attempts. Try again in " + seconds + " seconds.";
}

function wrong(message: string): LoginResult {
  const locked = recordFail();
  return { ok: false, error: locked > 0 ? lockedMessage(locked) : message };
}

export async function login(email: string, password: string, keep: boolean): Promise<LoginResult> {
  const wait = secondsLeft();
  if (wait > 0) return { ok: false, error: lockedMessage(wait) };

  const e = email.trim().toLowerCase();
  if (!EMAIL_OK.test(e)) return { ok: false, error: "Enter a valid email address." };
  if (password.length < 6) return { ok: false, error: "Password must be at least 6 characters." };

  if (AUTH_MODE === "api") {
    try {
      const res = await api<{ user: { name: string; email: string; role: string } }>("/auth/login", {
        method: "POST",
        body: JSON.stringify({ email: e, password, keep }),
      });
      clearLock();
      setSession({ token: COOKIE_TOKEN, email: res.user.email, name: res.user.name, role: res.user.role }, keep);
      return { ok: true };
    } catch (err) {
      // 429: this email is locked on the server for a while (many wrong passwords). Not counted as one more wrong try here.
      if (err instanceof ApiError && err.status === 429) return { ok: false, error: "Too many attempts. Please wait a few minutes and try again." };
      if (err instanceof ApiError && err.status >= 400 && err.status < 500) return wrong("Wrong email or password.");
      return { ok: false, error: "Could not reach the server. Check your connection and try again." };
    }
  }

  if (DEMO_BLOCKED) {
    return { ok: false, error: "Demo sign-in is turned off in production. Set NEXT_PUBLIC_AUTH_MODE=api and connect the backend." };
  }

  const u = loadUsers().find((x) => x.email.toLowerCase() === e);
  if (!u || u.status !== "active") return wrong("No active admin account with this email.");
  clearLock();
  try {
    saveUsers(
      loadUsers().map((x) => (x.id === u.id ? { ...x, last: new Date().toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" }) } : x)),
    );
  } catch {
    /* last login is only for display */
  }
  setSession({ token: "demo", email: u.email, name: u.name, role: u.role }, keep);
  return { ok: true };
}

// Forgot password. The answer is always the same, so nobody can find out which emails have accounts.
// Backend (api mode) is expected to offer: POST /auth/forgot-password  { email }
export async function requestReset(email: string): Promise<LoginResult> {
  const e = email.trim().toLowerCase();
  if (!EMAIL_OK.test(e)) return { ok: false, error: "Enter a valid email address." };
  if (AUTH_MODE === "api") {
    try {
      await api<void>("/auth/forgot-password", { method: "POST", body: JSON.stringify({ email: e }) });
    } catch (err) {
      if (err instanceof ApiError && err.status === 429) return { ok: false, error: "Too many requests. Please wait a minute and try again." };
      if (!(err instanceof ApiError && err.status >= 400 && err.status < 500)) {
        return { ok: false, error: "Could not reach the server. Check your connection and try again." };
      }
    }
  }
  return { ok: true };
}

// Set a new password with the token from the reset email.  POST /auth/reset-password  { token, password }
export async function resetPassword(token: string, password: string): Promise<LoginResult> {
  if (AUTH_MODE !== "api") return { ok: false, error: "Password reset needs the backend (NEXT_PUBLIC_AUTH_MODE=api)." };
  try {
    await api<void>("/auth/reset-password", { method: "POST", body: JSON.stringify({ token, password }) });
    return { ok: true };
  } catch (err) {
    if (err instanceof ApiError && err.status === 400)
      return { ok: false, error: err.detail ?? "This reset link is not valid or has expired. Ask for a new one." };
    return { ok: false, error: err instanceof ApiError ? err.message : "Something went wrong. Try again." };
  }
}

// Signed-in user changes their own password.  POST /auth/change-password  { current, password }
export async function changePassword(current: string, password: string): Promise<LoginResult> {
  if (AUTH_MODE !== "api") return { ok: false, error: "Changing the password needs the backend (NEXT_PUBLIC_AUTH_MODE=api)." };
  try {
    await api<void>("/auth/change-password", { method: "POST", body: JSON.stringify({ current, password }) });
    return { ok: true };
  } catch (err) {
    if (err instanceof ApiError && err.status === 400) return { ok: false, error: err.detail ?? "The current password is wrong." };
    return { ok: false, error: err instanceof ApiError ? err.message : "Something went wrong. Try again." };
  }
}
