import type { IconName } from "@/components/Icon";

// Placeholder storage (localStorage). Replace with api() calls (src/lib/api.ts) when the backend is ready.

export type Feature = { key: string; label: string; desc: string; group: string; on: boolean };
export type Group = { key: string; icon: IconName; desc: string };

export const GROUPS: Group[] = [
  { key: "Billing", icon: "database", desc: "Invoices and credit tracking." },
  { key: "Language", icon: "type", desc: "English and Urdu options." },
  { key: "Storefront", icon: "store", desc: "What customers can do on the shop." },
  { key: "Ad slots", icon: "image", desc: "Where ads may appear on the client site." },
  { key: "Experience", icon: "palette", desc: "Look and feel on customer devices." },
];

export const FEATURES: Feature[] = [
  { key: "invoice-export", label: "Invoice export", desc: "Let shops download invoices as PDF.", group: "Billing", on: true },
  { key: "udhaar", label: "Udhaar tracking", desc: "Track customer credit and payments.", group: "Billing", on: true },
  { key: "barcode", label: "Barcode scanning", desc: "Add products to a bill by scanning.", group: "Billing", on: false },
  { key: "thermal", label: "Thermal receipt printing", desc: "Print 80mm receipts from the browser.", group: "Billing", on: true },

  { key: "urdu", label: "Urdu language", desc: "Show Urdu texts from Content Manager.", group: "Language", on: true },
  { key: "rtl", label: "Right-to-left layout", desc: "Flip the layout when Urdu is selected.", group: "Language", on: true },
  { key: "lang-switch", label: "Language switcher", desc: "Show an English / Urdu button in the header.", group: "Language", on: true },

  { key: "ordering", label: "Online ordering", desc: "Customers can place orders on the site.", group: "Storefront", on: false },
  { key: "whatsapp", label: "WhatsApp order button", desc: "Send the cart to the shop on WhatsApp.", group: "Storefront", on: true },
  { key: "reviews", label: "Product reviews", desc: "Customers can rate and review products.", group: "Storefront", on: false },
  { key: "shop-search", label: "Search on shop page", desc: "Search bar above the product list.", group: "Storefront", on: true },

  { key: "ad-top", label: "Top banner ad", desc: "One wide banner above the page content.", group: "Ad slots", on: false },
  { key: "ad-list", label: "Ad between list items", desc: "An ad card after every few items.", group: "Ad slots", on: false },
  { key: "ad-detail", label: "Ad on item page", desc: "An ad at the bottom of every item page.", group: "Ad slots", on: true },
  { key: "ad-side", label: "Sidebar ad", desc: "A tall ad beside the list on large screens.", group: "Ad slots", on: false },

  { key: "dark", label: "Dark mode on client site", desc: "Follow the visitor's device setting.", group: "Experience", on: true },
  { key: "downloads", label: "Downloads page", desc: "Show the App Downloads page and its links on the client site.", group: "Experience", on: true },
  { key: "pwa", label: "Install app prompt", desc: "Offer Add to Home screen on phones.", group: "Experience", on: false },
];

export const LIVE_KEY = "sp-admin-features";
export const DRAFT_KEY = "sp-admin-features-draft";

export function defaults(): Record<string, boolean> {
  const d: Record<string, boolean> = {};
  for (const f of FEATURES) d[f.key] = f.on;
  return d;
}

function readMap(key: string): Record<string, boolean> {
  const out: Record<string, boolean> = {};
  try {
    const raw = localStorage.getItem(key);
    if (raw) {
      const v = JSON.parse(raw) as Record<string, unknown>;
      if (v && typeof v === "object" && !Array.isArray(v)) {
        for (const f of FEATURES) {
          if (typeof v[f.key] === "boolean") out[f.key] = v[f.key] as boolean;
        }
      }
    }
  } catch {
    /* ignore a broken value */
  }
  return out;
}

export function loadLive(): Record<string, boolean> {
  return { ...defaults(), ...readMap(LIVE_KEY) };
}

export function loadDraft(): Record<string, boolean> {
  return readMap(DRAFT_KEY);
}

export function saveDraft(d: Record<string, boolean>): boolean {
  try {
    localStorage.setItem(DRAFT_KEY, JSON.stringify(d));
    return true;
  } catch {
    return false;
  }
}

export function removeDraft(): void {
  try {
    localStorage.removeItem(DRAFT_KEY);
  } catch {
    /* ignore */
  }
}

// Features whose saved draft value differs from the live value.
export function pendingChanges(): Feature[] {
  const live = loadLive();
  const draft = loadDraft();
  return FEATURES.filter((f) => f.key in draft && draft[f.key] !== live[f.key]);
}

// Publish: draft values become live.
export function commitDraft(): void {
  const next = { ...loadLive(), ...loadDraft() };
  try {
    localStorage.setItem(LIVE_KEY, JSON.stringify(next));
  } catch {
    /* ignore */
  }
  removeDraft();
}