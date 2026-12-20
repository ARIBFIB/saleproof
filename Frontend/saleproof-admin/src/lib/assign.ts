import { LAYOUT_ORDER, type Layout } from "@/lib/datasets";

// Which saved data set each shop shows. Replace with api() calls when the backend is ready.
export const ASSIGN_KEY = "sp-admin-shop-data";

// kind: list = main page, detail = one record, form = visitor fills a form, info = explained only.
export type PageKind = "list" | "detail" | "form" | "info";
export type PageDef = { name: string; kind: PageKind; fields?: string[]; button?: string; note?: string };

// Pages the client site gets for each format (this is the plan the client frontend will follow).
export const PAGE_DEFS: Record<Layout, PageDef[]> = {
  store: [
    { name: "Shop", kind: "list" },
    { name: "Product page", kind: "detail", button: "Add to cart" },
    { name: "Cart", kind: "info", note: "Visitor reviews chosen items, quantity and total, then goes to Checkout." },
    { name: "Checkout", kind: "form", fields: ["Full name", "Phone", "Delivery address"], button: "Place order" },
  ],
  blog: [
    { name: "Blog", kind: "list" },
    { name: "Post page", kind: "detail" },
  ],
  jobs: [
    { name: "Jobs", kind: "list" },
    { name: "Job page", kind: "detail", button: "Apply now" },
    { name: "Apply form", kind: "form", fields: ["Full name", "Phone", "Email", "CV (file)"], button: "Submit application" },
  ],
  contacts: [
    { name: "Directory", kind: "list" },
    { name: "Contact page", kind: "detail", button: "Call" },
  ],
  property: [
    { name: "Listings", kind: "list" },
    { name: "Property page", kind: "detail", button: "Contact agent" },
    { name: "Enquiry form", kind: "form", fields: ["Full name", "Phone", "Message"], button: "Send enquiry" },
  ],
  menu: [
    { name: "Menu", kind: "list" },
    { name: "Dish page", kind: "detail", button: "Add to order" },
    { name: "Order form", kind: "form", fields: ["Full name", "Phone", "Delivery address"], button: "Order now" },
  ],
  events: [
    { name: "Events", kind: "list" },
    { name: "Event page", kind: "detail", button: "Register" },
    { name: "Register form", kind: "form", fields: ["Full name", "Email", "Phone"], button: "Register" },
  ],
  services: [
    { name: "Services", kind: "list" },
    { name: "Profile page", kind: "detail", button: "Call now" },
    { name: "Booking form", kind: "form", fields: ["Full name", "Phone", "Preferred date"], button: "Book" },
  ],
  courses: [
    { name: "Courses", kind: "list" },
    { name: "Course page", kind: "detail", button: "Enroll" },
    { name: "Enroll form", kind: "form", fields: ["Full name", "Email", "Phone"], button: "Enroll now" },
  ],
  gallery: [
    { name: "Gallery", kind: "list" },
    { name: "Photo page", kind: "detail" },
  ],
  cards: [
    { name: "Home", kind: "list" },
    { name: "Detail page", kind: "detail" },
  ],
  custom: [
    { name: "Items", kind: "list" },
    { name: "Item page", kind: "detail" },
  ],
  table: [{ name: "Data table", kind: "list" }],
};

function pageNames(): Record<Layout, string[]> {
  const out = {} as Record<Layout, string[]>;
  for (const l of LAYOUT_ORDER) out[l] = PAGE_DEFS[l].map((p) => p.name);
  return out;
}

// Names only (used by the Subdomain Manager).
export const PAGES: Record<Layout, string[]> = pageNames();

export function loadAssign(): Record<string, string> {
  try {
    const raw = localStorage.getItem(ASSIGN_KEY);
    if (raw) {
      const v = JSON.parse(raw) as Record<string, string>;
      if (v && typeof v === "object" && !Array.isArray(v)) return v;
    }
  } catch {
    /* no saved links */
  }
  return {};
}

export function saveAssign(a: Record<string, string>): boolean {
  try {
    localStorage.setItem(ASSIGN_KEY, JSON.stringify(a));
    return true;
  } catch {
    return false;
  }
}
