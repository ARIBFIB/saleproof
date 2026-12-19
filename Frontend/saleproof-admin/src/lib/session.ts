export type Session = { token: string; email: string; name: string; role: string; exp?: number };

export const SESSION_KEY = "sp-admin-session";

// "Keep me logged in" lasts 7 days. Otherwise the session ends after 12 hours or when the tab closes.
export const KEEP_MS = 7 * 24 * 60 * 60 * 1000;
export const TAB_MS = 12 * 60 * 60 * 1000;

function isExpired(s: Session): boolean {
  return typeof s.exp === "number" && Date.now() > s.exp;
}

export function getSession(): Session | null {
  try {
    const raw = sessionStorage.getItem(SESSION_KEY) ?? localStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const s = JSON.parse(raw) as Session;
    if (!s || typeof s.token !== "string" || typeof s.email !== "string") return null;
    // A demo session must not open the admin once real sign-in is on.
    if (isExpired(s) || (process.env.NEXT_PUBLIC_AUTH_MODE === "api" && s.token === "demo")) {
      clearSession();
      return null;
    }
    return s;
  } catch {
    return null;
  }
}

export function clearSession(): void {
  try {
    sessionStorage.removeItem(SESSION_KEY);
    localStorage.removeItem(SESSION_KEY);
    // Admin Assistant chat must not survive sign-out or a role change.
    sessionStorage.removeItem("sp-admin-assistant-chat");
  } catch {
    /* ignore */
  }
}

// keep = true: stays signed in after the browser closes (up to 7 days). false: this tab only (up to 12 hours).
export function setSession(s: Session, keep: boolean): void {
  clearSession();
  const withExpiry: Session = { ...s, exp: Date.now() + (keep ? KEEP_MS : TAB_MS) };
  try {
    (keep ? localStorage : sessionStorage).setItem(SESSION_KEY, JSON.stringify(withExpiry));
  } catch {
    /* ignore */
  }
}

export const SESSION_EVENT = "sp-admin-session-updated";

// Pure: what the saved session should look like after the server told us who the user really is.
// Returns null when nothing changed.
export function mergeUser(s: Session, user: { name?: string; email?: string; role?: string }): Session | null {
  const next: Session = {
    ...s,
    name: typeof user.name === "string" && user.name ? user.name : s.name,
    email: typeof user.email === "string" && user.email ? user.email : s.email,
    role: typeof user.role === "string" && user.role ? user.role : s.role,
  };
  return next.name === s.name && next.email === s.email && next.role === s.role ? null : next;
}

// Writes the server's view of the user (role, name, email) back into the saved session.
// The expiry and the storage (this tab or 7 days) stay as they were.
export function syncSessionUser(user: { name?: string; email?: string; role?: string }): boolean {
  try {
    const store = sessionStorage.getItem(SESSION_KEY) ? sessionStorage : localStorage.getItem(SESSION_KEY) ? localStorage : null;
    const current = getSession();
    if (!store || !current) return false;
    const next = mergeUser(current, user);
    if (!next) return false;
    store.setItem(SESSION_KEY, JSON.stringify(next));
    window.dispatchEvent(new Event(SESSION_EVENT));
    return true;
  } catch {
    return false;
  }
}

