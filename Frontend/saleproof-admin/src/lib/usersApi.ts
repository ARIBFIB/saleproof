// Small pure helpers for the Admin Users screen in api mode. No imports, so they can be unit tested with `node --test`.

export const USERS_PAGE_SIZE = 20;
export type UsersTab = "All" | "Active" | "Invited" | "Disabled";

// GET /admin/users?page=..&limit=..&sort=name[&search=..][&status=..]
export function usersPath(page: number, search: string, tab: UsersTab, limit = USERS_PAGE_SIZE): string {
  const p = new URLSearchParams({ page: String(Math.max(1, Math.floor(page))), limit: String(limit), sort: "name" });
  const q = search.trim();
  if (q) p.set("search", q);
  if (tab !== "All") p.set("status", tab.toLowerCase());
  return "/admin/users?" + p.toString();
}

// The page a person opens to set a password. It takes invite links and reset links alike.
export function linkUrl(origin: string, token: string): string {
  return origin.replace(/\/+$/, "") + "/reset-password?token=" + encodeURIComponent(token);
}

// A sentence for a failed save. Uses the server's own words when it sent some (400 / 409), else the generic text.
export function errorText(err: unknown, fallback = "Something went wrong. Try again."): string {
  if (err instanceof Error) {
    const detail = (err as Error & { detail?: unknown }).detail;
    if (typeof detail === "string" && detail) return detail;
    if (err.message) return err.message;
  }
  return fallback;
}

// Only the fields that changed, so an edit that changed nothing sends nothing.
export function changedFields<T extends Record<string, unknown>>(before: T, after: Partial<T>): Partial<T> {
  const out: Partial<T> = {};
  for (const k of Object.keys(after) as (keyof T)[]) if (after[k] !== undefined && after[k] !== before[k]) out[k] = after[k];
  return out;
}
