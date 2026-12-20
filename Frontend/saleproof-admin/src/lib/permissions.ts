"use client";

import { useEffect, useState } from "react";
import { cleanPerms, isBlocked, type Perms } from "@/lib/access";
import { AUTH_MODE } from "@/lib/auth";
import { SESSION_EVENT, getSession } from "@/lib/session";

export type { Perms };

export type AppRole = "Owner" | "Editor" | "Viewer";

// Pages that only an Owner can open (System group). Add or remove paths here.
export const OWNER_ONLY: string[] = ["/admin-users", "/integrations", "/backup", "/terminal"];

// Pages an Editor or Viewer is not allowed to open (set in Admin Users > Page access). Owners can always open everything.
export const PERMS_KEY = "sp-admin-permissions";
export const PERMS_EVENT = "sp-admin-perms-updated";

// With the backend (api mode) the rules come from GET /admin/permissions and live in this variable.
// null = not loaded yet. In demo mode the rules are in this browser (localStorage).
let remote: Perms | null = null;

export function setRemotePerms(p: unknown): void {
  remote = cleanPerms(p);
  if (typeof window !== "undefined") window.dispatchEvent(new Event(PERMS_EVENT));
}

// Loaded (or demo mode, where there is nothing to wait for).
export function permsReady(): boolean {
  return AUTH_MODE !== "api" || remote !== null;
}

export function loadPerms(): Perms {
  if (AUTH_MODE === "api") return remote ?? {};
  try {
    const raw = localStorage.getItem(PERMS_KEY);
    if (raw) return cleanPerms(JSON.parse(raw));
  } catch {
    /* nothing saved: everything is open */
  }
  return {};
}

export function savePerms(p: Perms): boolean {
  try {
    localStorage.setItem(PERMS_KEY, JSON.stringify(p));
    return true;
  } catch {
    return false;
  }
}

// Anything we do not recognise becomes Viewer (least access).
export function normalizeRole(role: string | null | undefined): AppRole {
  const r = (role ?? "").trim().toLowerCase();
  if (r === "owner" || r === "admin" || r === "superadmin" || r === "super admin") return "Owner";
  if (r === "editor") return "Editor";
  return "Viewer";
}

export function canOpen(role: AppRole, pathname: string): boolean {
  const restricted = OWNER_ONLY.some((p) => pathname === p || pathname.startsWith(p + "/"));
  if (restricted) return role === "Owner";
  if (role === "Owner" || pathname === "/") return true;
  // Until the rules arrive from the server, an Editor or Viewer sees only the Overview. No page flashes open.
  if (!permsReady()) return false;
  return !isBlocked(loadPerms(), role, pathname);
}

export function canEdit(role: AppRole): boolean {
  return role !== "Viewer";
}

export function useRole(): AppRole {
  const [role, setRole] = useState<AppRole>(() => normalizeRole(getSession()?.role));
  // The role itself may not change when the page rules do, so a counter makes React draw the screen again.
  const [, setTick] = useState(0);
  useEffect(() => {
    const read = () => setRole(normalizeRole(getSession()?.role));
    const rules = () => setTick((n) => n + 1);
    read();
    // The server may correct the role after sign-in (see AuthGuard).
    window.addEventListener(SESSION_EVENT, read);
    // Every screen that calls canOpen() also calls useRole(), so this one event refreshes them all
    // when the page rules arrive or an Owner changes them.
    window.addEventListener(PERMS_EVENT, rules);
    return () => {
      window.removeEventListener(SESSION_EVENT, read);
      window.removeEventListener(PERMS_EVENT, rules);
    };
  }, []);
  return role;
}