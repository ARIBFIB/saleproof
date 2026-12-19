"use client";

import { useEffect, useState } from "react";
import { SESSION_EVENT, getSession } from "@/lib/session";

export type AppRole = "Owner" | "Editor" | "Viewer";

// Pages that only an Owner can open (System group). Add or remove paths here.
export const OWNER_ONLY: string[] = ["/admin-users", "/integrations", "/backup", "/terminal"];

// Pages an Editor or Viewer is not allowed to open (set in Admin Users > Page access). Owners can always open everything.
export type Perms = Partial<Record<"Editor" | "Viewer", string[]>>;
export const PERMS_KEY = "sp-admin-permissions";

export function loadPerms(): Perms {
  try {
    const raw = localStorage.getItem(PERMS_KEY);
    if (raw) {
      const v = JSON.parse(raw) as Perms;
      if (v && typeof v === "object") return v;
    }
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
  const blocked = loadPerms()[role] ?? [];
  return !blocked.some((p) => pathname === p || pathname.startsWith(p + "/"));
}

export function canEdit(role: AppRole): boolean {
  return role !== "Viewer";
}

export function useRole(): AppRole {
  const [role, setRole] = useState<AppRole>(() => normalizeRole(getSession()?.role));
  useEffect(() => {
    const read = () => setRole(normalizeRole(getSession()?.role));
    read();
    // The server may correct the role after sign-in (see AuthGuard).
    window.addEventListener(SESSION_EVENT, read);
    return () => window.removeEventListener(SESSION_EVENT, read);
  }, []);
  return role;
}
