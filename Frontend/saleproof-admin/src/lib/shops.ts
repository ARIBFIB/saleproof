// Placeholder data (saved in localStorage). Replace with api() calls (src/lib/api.ts) when the backend is ready.

export type ShopStatus = "live" | "pending" | "paused";
export type Shop = { id: string; name: string; city: string; sub: string; status: ShopStatus; created: string; icon?: string };

export const BASE_DOMAIN = "getsaleproof.com";
export const SHOPS_KEY = "sp-admin-shops";
export const RESERVED = ["www", "admin", "api", "app", "mail", "dashboard", "login", "support"];

export const STATUS_LABEL: Record<ShopStatus, string> = { live: "Live", pending: "Pending", paused: "Paused" };
export const STATUS_BADGE: Record<ShopStatus, string> = {
  live: "badge-published",
  pending: "badge-review",
  paused: "badge-draft",
};

export const SEED: Shop[] = [
  { id: "s1", name: "Ali Traders", city: "Rawalpindi", sub: "ali-traders", status: "live", created: "12 Sep 2026" },
  { id: "s2", name: "Noor General Store", city: "Islamabad", sub: "noor-general", status: "live", created: "28 Sep 2026" },
  { id: "s3", name: "Bismillah Kiryana", city: "Lahore", sub: "bismillah-kiryana", status: "live", created: "05 Oct 2026" },
  { id: "s4", name: "Khan Mobile Corner", city: "Peshawar", sub: "khan-mobile", status: "live", created: "19 Oct 2026" },
  { id: "s5", name: "Al-Madina Mart", city: "Multan", sub: "al-madina-mart", status: "paused", created: "02 Nov 2026" },
  { id: "s6", name: "City Pharmacy", city: "Karachi", sub: "city-pharmacy", status: "pending", created: "29 Nov 2026" },
];

export function slugify(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 30);
}

// Returns an error message, or "" when the subdomain is valid and free.
export function checkSub(sub: string, shops: Shop[]): string {
  if (sub.length < 3) return "Subdomain must be at least 3 characters.";
  if (sub.length > 30) return "Subdomain can be at most 30 characters.";
  if (!/^[a-z0-9]([a-z0-9-]*[a-z0-9])?$/.test(sub)) {
    return "Use lowercase letters, numbers and hyphens only (no hyphen at the start or end).";
  }
  if (RESERVED.includes(sub)) return "This name is reserved. Choose another.";
  if (shops.some((s) => s.sub === sub)) return "This subdomain is already taken.";
  return "";
}

export function loadShops(): Shop[] {
  try {
    const raw = localStorage.getItem(SHOPS_KEY);
    if (raw) {
      const list = JSON.parse(raw) as Shop[];
      if (Array.isArray(list)) return list;
    }
  } catch {
    /* no saved shops: use the seed */
  }
  return SEED;
}

export function saveShops(list: Shop[]): boolean {
  try {
    localStorage.setItem(SHOPS_KEY, JSON.stringify(list));
    return true;
  } catch {
    return false;
  }
}

export function dateLabel(): string {
  return new Date().toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
}

// ---- Shop icon ----
// The icon is shrunk to a small square PNG (data URL) and saved inside the shop record,
// so it works without a backend. Replace with a real upload when the backend is ready.
export const ICON_SOURCE_MAX = 3 * 1024 * 1024;
export const ICON_SIZE = 128;

export function readShopIcon(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!file.type.startsWith("image/") && !/\.(png|jpe?g|gif|webp|svg)$/i.test(file.name)) {
      reject(new Error("Choose an image file (PNG, JPG, SVG or WebP)."));
      return;
    }
    if (file.size > ICON_SOURCE_MAX) {
      reject(new Error("This image is too large. Use one under 3 MB."));
      return;
    }
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      const canvas = document.createElement("canvas");
      canvas.width = ICON_SIZE;
      canvas.height = ICON_SIZE;
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        reject(new Error("This browser cannot process images."));
        return;
      }
      const w = img.naturalWidth;
      const h = img.naturalHeight;
      if (w > 0 && h > 0) {
        // Centre-crop to a square, then scale down.
        const side = Math.min(w, h);
        ctx.drawImage(img, (w - side) / 2, (h - side) / 2, side, side, 0, 0, ICON_SIZE, ICON_SIZE);
      } else {
        ctx.drawImage(img, 0, 0, ICON_SIZE, ICON_SIZE);
      }
      resolve(canvas.toDataURL("image/png"));
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("Could not read this image. Try another file."));
    };
    img.src = url;
  });
}