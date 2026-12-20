// Pure rules for "Page access". No imports, so they can be unit tested with `node --test`.

export type Perms = Partial<Record<"Editor" | "Viewer", string[]>>;
export type Restricted = "Editor" | "Viewer";

const PAGE = /^\/[a-z0-9/-]{0,60}$/;

// Accepts whatever came from the server or from storage and keeps only what is safe to use:
// the Editor and Viewer lists, each a list of page paths (max 60, no duplicates).
export function cleanPerms(value: unknown): Perms {
  const out: Perms = {};
  if (!value || typeof value !== "object") return out;
  for (const role of ["Editor", "Viewer"] as const) {
    const list = (value as Record<string, unknown>)[role];
    if (!Array.isArray(list)) continue;
    out[role] = [...new Set(list.filter((p): p is string => typeof p === "string" && PAGE.test(p)))].slice(0, 60);
  }
  return out;
}

// True when this role may not open the page (the page or a page under it is on the role's blocked list).
export function isBlocked(perms: Perms, role: string, pathname: string): boolean {
  if (role !== "Editor" && role !== "Viewer") return false;
  return (perms[role] ?? []).some((p) => pathname === p || pathname.startsWith(p + "/"));
}

// Ticks or unticks one page for one role. Returns a new object, the old one is not changed.
export function togglePage(perms: Perms, role: Restricted, href: string): Perms {
  const cur = perms[role] ?? [];
  return { ...perms, [role]: cur.includes(href) ? cur.filter((x) => x !== href) : [...cur, href] };
}