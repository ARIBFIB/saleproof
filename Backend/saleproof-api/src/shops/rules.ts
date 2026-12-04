// Same rules as the admin screen (src/lib/shops.ts), so both sides give the same answer.
export const RESERVED = ["www", "admin", "api", "app", "mail", "dashboard", "login", "support"];

export const normalizeSub = (s: string) => s.trim().toLowerCase();

// Returns an error message, or "" when the format is fine. Whether it is free is checked in the database.
export function checkSubFormat(sub: string): string {
  if (sub.length < 3) return "Subdomain must be at least 3 characters.";
  if (sub.length > 30) return "Subdomain can be at most 30 characters.";
  if (!/^[a-z0-9]([a-z0-9-]*[a-z0-9])?$/.test(sub)) {
    return "Use lowercase letters, numbers and hyphens only (no hyphen at the start or end).";
  }
  if (RESERVED.includes(sub)) return "This name is reserved. Choose another.";
  return "";
}

// The admin screen stores "no city" as "-".
export const cleanCity = (c: string) => (c.trim() === "-" ? "" : c.trim());

// Icons are small square PNGs made by the admin screen (data URL). Real file upload comes with the Media Library.
export const ICON_PATTERN = "^data:image/png;base64,[A-Za-z0-9+/=]+$";
export const ICON_MAX_CHARS = 100_000;
