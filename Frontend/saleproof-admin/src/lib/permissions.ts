"use client";

import { useEffect, useState } from "react";
import { getSession } from "@/lib/session";

export type AppRole = "Owner" | "Editor" | "Viewer";

// Pages that only an Owner can open (System group). Add or remove paths here.
export const OWNER_ONLY: string[] = ["/admin-users", "/integrations", "/backup"];

// Anything we do not recognise becomes Viewer (least access).
export function normalizeRole(role: string | null | undefined): AppRole {
  const r = (role ?? "").trim().toLowerCase();
  if (r === "owner" || r === "admin" || r === "superadmin" || r === "super admin") return "Owner";
  if (r === "editor") return "Editor";
  return "Viewer";
}

export function canOpen(role: AppRole, pathname: string): boolean {
  const restricted = OWNER_ONLY.some((p) => pathname === p || pathname.startsWith(p + "/"));
  return restricted ? role === "Owner" : true;
}

export function canEdit(role: AppRole): boolean {
  return role !== "Viewer";
}

export function useRole(): AppRole {
  const [role, setRole] = useState<AppRole>(() => normalizeRole(getSession()?.role));
  useEffect(() => {
    setRole(normalizeRole(getSession()?.role));
  }, []);
  return role;
}