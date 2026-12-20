import type { DatasetOptions, Layout } from "@/lib/types";

export type Chip = { slot: string; suffix?: string };
export type FormDef = { slug: string; title: string; fields: string[]; button: string };
export type Cfg = {
  nav: string;
  view: "grid" | "list" | "table";
  title: string;
  lines: string[];
  chips: Chip[];
  price?: string;
  image?: string;
  call?: string;
  action?: string;
  form?: FormDef;
  cart?: boolean;
};

// One entry per format. Slot names match the admin Data Manager (src/lib/datasets.ts).
export const CFG: Record<Layout, Cfg> = {
  cards: { nav: "Home", view: "grid", title: "title", lines: ["subtitle"], chips: [{ slot: "badge" }], image: "image" },
  store: {
    nav: "Shop",
    view: "grid",
    title: "name",
    lines: ["category"],
    chips: [{ slot: "stock", suffix: " in stock" }],
    price: "price",
    image: "image",
    action: "Add to cart",
    cart: true,
    form: { slug: "checkout", title: "Checkout", fields: ["Full name", "Phone", "Delivery address"], button: "Place order" },
  },
  blog: { nav: "Blog", view: "list", title: "title", lines: ["excerpt", "author", "date"], chips: [], image: "image" },
  jobs: {
    nav: "Jobs",
    view: "list",
    title: "title",
    lines: ["company", "location"],
    chips: [{ slot: "salary" }, { slot: "type" }],
    action: "Apply now",
    form: { slug: "apply", title: "Apply", fields: ["Full name", "Phone", "Email"], button: "Submit application" },
  },
  contacts: { nav: "Directory", view: "list", title: "name", lines: ["phone", "email", "city"], chips: [], call: "phone", action: "Call" },
  property: {
    nav: "Listings",
    view: "grid",
    title: "title",
    lines: ["location"],
    chips: [{ slot: "beds", suffix: " beds" }, { slot: "area" }],
    price: "price",
    image: "image",
    action: "Contact agent",
    form: { slug: "enquiry", title: "Enquiry", fields: ["Full name", "Phone", "Message"], button: "Send enquiry" },
  },
  menu: {
    nav: "Menu",
    view: "list",
    title: "name",
    lines: ["description"],
    chips: [{ slot: "category" }],
    price: "price",
    image: "image",
    action: "Add to order",
    cart: true,
    form: { slug: "order", title: "Order", fields: ["Full name", "Phone", "Delivery address"], button: "Order now" },
  },
  events: {
    nav: "Events",
    view: "list",
    title: "title",
    lines: ["date", "venue"],
    chips: [],
    price: "price",
    image: "image",
    action: "Register",
    form: { slug: "register", title: "Register", fields: ["Full name", "Email", "Phone"], button: "Register" },
  },
  services: {
    nav: "Services",
    view: "list",
    title: "name",
    lines: ["category", "city", "phone"],
    chips: [{ slot: "rating" }],
    call: "phone",
    action: "Book",
    form: { slug: "booking", title: "Booking", fields: ["Full name", "Phone", "Preferred date"], button: "Book" },
  },
  courses: {
    nav: "Courses",
    view: "grid",
    title: "title",
    lines: ["instructor", "duration"],
    chips: [{ slot: "level" }],
    price: "price",
    image: "image",
    action: "Enroll",
    form: { slug: "enroll", title: "Enroll", fields: ["Full name", "Email", "Phone"], button: "Enroll now" },
  },
  gallery: { nav: "Gallery", view: "grid", title: "title", lines: ["category"], chips: [], image: "image" },
  // The admin picks the column for each place (title, 3 lines, 2 chips, price, image, phone); the view and button text come from the data set options.
  custom: {
    nav: "Items",
    view: "list",
    title: "title",
    lines: ["line1", "line2", "line3"],
    chips: [{ slot: "chip1" }, { slot: "chip2" }],
    price: "price",
    image: "image",
    call: "phone",
  },
  table: { nav: "Data", view: "table", title: "", lines: [], chips: [] },
};

// The look of one data set. Fixed formats use their entry as it is; "custom" takes its view and button text from its options.
export function cfgFor(layout: Layout, options?: DatasetOptions | null): Cfg {
  const base = CFG[layout];
  if (layout !== "custom" || !options) return base;
  return { ...base, view: options.view, ...(options.button ? { action: options.button } : {}) };
}
