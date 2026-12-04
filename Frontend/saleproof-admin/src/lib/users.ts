// Placeholder data (saved in localStorage). Replace with api() calls (src/lib/api.ts) when the backend is ready.

export type Role = "Owner" | "Editor" | "Viewer";
export type UserStatus = "active" | "invited" | "disabled";
export type User = { id: string; name: string; email: string; role: Role; status: UserStatus; last: string };

export const USERS_KEY = "sp-admin-users";
export const ROLES: Role[] = ["Owner", "Editor", "Viewer"];

export const ROLE_INFO: Record<Role, string> = {
  Owner: "Full access, including admin users and publishing.",
  Editor: "Edits content, theme, media and data. Can publish. Cannot open Integrations or Admin Users.",
  Viewer: "Can look at the content pages but cannot change anything.",
};

export const STATUS_LABEL: Record<UserStatus, string> = { active: "Active", invited: "Invited", disabled: "Disabled" };
export const STATUS_BADGE: Record<UserStatus, string> = {
  active: "badge-published",
  invited: "badge-review",
  disabled: "badge-draft",
};

export const SEED: User[] = [
  { id: "u1", name: "Admin", email: "admin@getsaleproof.com", role: "Owner", status: "active", last: "Today" },
  { id: "u2", name: "Sara Khan", email: "sara@getsaleproof.com", role: "Editor", status: "active", last: "Yesterday" },
  { id: "u3", name: "Bilal Ahmed", email: "bilal@getsaleproof.com", role: "Editor", status: "active", last: "28 Nov 2026" },
  { id: "u4", name: "Hina Malik", email: "hina@getsaleproof.com", role: "Viewer", status: "invited", last: "-" },
  { id: "u5", name: "Usman Tariq", email: "usman@getsaleproof.com", role: "Viewer", status: "disabled", last: "02 Nov 2026" },
];

export function checkEmail(email: string, users: User[]): string {
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return "Enter a valid email address.";
  if (users.some((u) => u.email.toLowerCase() === email.toLowerCase())) return "This email is already in the list.";
  return "";
}

export function nameFromEmail(email: string): string {
  const base = email.split("@")[0].replace(/[._-]+/g, " ").trim();
  return base ? base.charAt(0).toUpperCase() + base.slice(1) : "New user";
}

export function activeOwners(users: User[]): number {
  return users.filter((u) => u.role === "Owner" && u.status === "active").length;
}

export function loadUsers(): User[] {
  try {
    const raw = localStorage.getItem(USERS_KEY);
    if (raw) {
      const list = JSON.parse(raw) as User[];
      if (Array.isArray(list)) return list;
    }
  } catch {
    /* no saved users: use the seed */
  }
  return SEED;
}

export function saveUsers(list: User[]): boolean {
  try {
    localStorage.setItem(USERS_KEY, JSON.stringify(list));
    return true;
  } catch {
    return false;
  }
}