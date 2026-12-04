import type { IconName } from "@/components/Icon";

// Placeholder data. Replace with api() calls (src/lib/api.ts) in a later change.

export type Stat = {
  label: string;
  value: string;
  delta?: string;
  icon: IconName;
  variant: "purple" | "blue" | "plain";
};

export type Status = "published" | "draft" | "review";

export const STATUS_LABEL: Record<Status, string> = {
  published: "Published",
  draft: "Draft",
  review: "In review",
};

export const STATS: Stat[] = [
  { label: "Active Shops", value: "128", delta: "12 this month", icon: "store", variant: "purple" },
  { label: "Live Subdomains", value: "96", delta: "8 this month", icon: "globe", variant: "blue" },
  { label: "Pending Drafts", value: "14", icon: "clock", variant: "plain" },
  { label: "Media Files", value: "1,284", delta: "46 this week", icon: "image", variant: "plain" },
];

export const ACTIVITY: { id: number; icon: IconName; title: string; meta: string; status: Status }[] = [
  { id: 1, icon: "type", title: "Urdu translations updated", meta: "Content Manager - 12 min ago", status: "draft" },
  { id: 2, icon: "palette", title: "Primary color changed", meta: "Theme Manager - 1 hr ago", status: "review" },
  { id: 3, icon: "globe", title: "ali-traders subdomain mapped", meta: "Subdomain Manager - 3 hrs ago", status: "published" },
  { id: 4, icon: "toggle", title: "Invoice export enabled", meta: "Feature Toggles - Yesterday", status: "published" },
  { id: 5, icon: "image", title: "12 product images uploaded", meta: "Media Library - Yesterday", status: "published" },
];

export const RELEASES: { version: string; scope: string; author: string; date: string; status: Status }[] = [
  { version: "v1.0.24", scope: "Content: Urdu translations", author: "Admin", date: "01 Dec 2026", status: "draft" },
  { version: "v1.0.23", scope: "Theme: primary color", author: "Admin", date: "30 Nov 2026", status: "review" },
  { version: "v1.0.22", scope: "Subdomain: ali-traders", author: "Admin", date: "29 Nov 2026", status: "published" },
  { version: "v1.0.21", scope: "Feature: invoice export", author: "Admin", date: "28 Nov 2026", status: "published" },
  { version: "v1.0.20", scope: "Media: product images", author: "Admin", date: "27 Nov 2026", status: "published" },
];

export const SUBDOMAIN_SPARK = {
  month: [62, 68, 71, 79, 84, 90, 96],
  year: [18, 30, 41, 52, 64, 79, 96],
};

export const TOP_SHOPS: { name: string; city: string; value: string; change: number }[] = [
  { name: "Ali Traders", city: "Rawalpindi", value: "482,000", change: 8.2 },
  { name: "Noor General Store", city: "Islamabad", value: "355,500", change: 5.4 },
  { name: "Bismillah Kiryana", city: "Lahore", value: "298,200", change: -2.1 },
  { name: "Khan Mobile Corner", city: "Peshawar", value: "241,900", change: 3.7 },
  { name: "Al-Madina Mart", city: "Multan", value: "187,300", change: -4.6 },
];