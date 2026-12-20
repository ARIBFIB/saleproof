// Placeholder logic (saved in localStorage). Replace with api() calls (src/lib/api.ts) when the backend is ready.

export type Layout =
  "cards" | "store" | "blog" | "jobs" | "contacts" | "property" | "menu" | "events" | "services" | "courses" | "gallery" | "custom" | "table";
export type Row = Record<string, unknown>;
export type FieldType = "text" | "number" | "boolean" | "url" | "image" | "email" | "phone" | "date" | "list" | "object";
export type FieldInfo = { key: string; type: FieldType; sample: string; filled: number };
export type Dataset = {
  id: string;
  name: string;
  layout: Layout;
  map: Record<string, string>;
  rows: Row[];
  fields: number;
  created: string;
  published: boolean;
};

export const DATASETS_KEY = "sp-admin-datasets";
export const MAX_BYTES = 1024 * 1024;
export const MAX_ROWS = 2000;

type Slot = { key: string; label: string; hints: string[] };

export const LAYOUT_ORDER: Layout[] = [
  "cards",
  "store",
  "blog",
  "jobs",
  "contacts",
  "property",
  "menu",
  "events",
  "services",
  "courses",
  "gallery",
  "custom",
  "table",
];

export const LAYOUTS: Record<Layout, { label: string; desc: string; slots: Slot[] }> = {
  cards: {
    label: "Cards grid",
    desc: "Simple cards with image, title and a short line.",
    slots: [
      { key: "title", label: "Title", hints: ["name", "title", "label", "heading"] },
      { key: "subtitle", label: "Short line", hints: ["description", "desc", "category", "city", "summary"] },
      { key: "image", label: "Image", hints: ["image", "img", "photo", "thumbnail", "logo", "picture"] },
      { key: "badge", label: "Badge", hints: ["status", "type", "tag", "brand"] },
    ],
  },
  store: {
    label: "Store catalog",
    desc: "Products with price, stock and Add to cart.",
    slots: [
      { key: "name", label: "Product name", hints: ["name", "title", "product", "item", "model"] },
      { key: "price", label: "Price", hints: ["price", "cost", "rate", "amount", "mrp"] },
      { key: "image", label: "Image", hints: ["image", "img", "photo", "thumbnail", "picture"] },
      { key: "category", label: "Category", hints: ["category", "brand", "type", "group"] },
      { key: "stock", label: "Stock", hints: ["stock", "qty", "quantity", "available", "inventory"] },
    ],
  },
  blog: {
    label: "Blog posts",
    desc: "Articles with image, excerpt, author and date.",
    slots: [
      { key: "title", label: "Title", hints: ["title", "headline", "name", "subject"] },
      { key: "excerpt", label: "Excerpt", hints: ["excerpt", "summary", "content", "body", "description", "text"] },
      { key: "image", label: "Image", hints: ["image", "cover", "thumbnail", "photo", "banner"] },
      { key: "author", label: "Author", hints: ["author", "writer", "by", "posted"] },
      { key: "date", label: "Date", hints: ["date", "published", "created", "time"] },
    ],
  },
  jobs: {
    label: "Job listings",
    desc: "Jobs with company, location, salary and Apply.",
    slots: [
      { key: "title", label: "Job title", hints: ["title", "role", "position", "job"] },
      { key: "company", label: "Company", hints: ["company", "employer", "organization", "org"] },
      { key: "location", label: "Location", hints: ["location", "city", "place"] },
      { key: "salary", label: "Salary", hints: ["salary", "pay", "wage", "package"] },
      { key: "type", label: "Job type", hints: ["type", "jobtype", "employment", "shift"] },
    ],
  },
  contacts: {
    label: "Contact list",
    desc: "People or numbers with phone, email and Call.",
    slots: [
      { key: "name", label: "Name", hints: ["name", "title", "person", "contact"] },
      { key: "phone", label: "Phone", hints: ["phone", "mobile", "number", "cell", "tel"] },
      { key: "email", label: "Email", hints: ["email", "mail"] },
      { key: "city", label: "City", hints: ["city", "address", "location", "area"] },
    ],
  },
  property: {
    label: "Real estate",
    desc: "Houses, plots and shops for sale or rent, with price and location.",
    slots: [
      { key: "title", label: "Title", hints: ["title", "name", "property", "headline"] },
      { key: "price", label: "Price", hints: ["price", "rent", "cost", "amount"] },
      { key: "location", label: "Location", hints: ["location", "city", "area", "address", "society"] },
      { key: "beds", label: "Bedrooms", hints: ["beds", "bedrooms", "bedroom", "rooms"] },
      { key: "area", label: "Size", hints: ["size", "sqft", "marla", "area_size", "kanal"] },
      { key: "image", label: "Image", hints: ["image", "img", "photo", "thumbnail", "picture"] },
    ],
  },
  menu: {
    label: "Restaurant menu",
    desc: "Dishes with price, category and an Add to order button.",
    slots: [
      { key: "name", label: "Dish name", hints: ["name", "dish", "item", "title"] },
      { key: "price", label: "Price", hints: ["price", "cost", "rate", "amount"] },
      { key: "category", label: "Category", hints: ["category", "type", "section", "group"] },
      { key: "description", label: "Description", hints: ["description", "desc", "details", "ingredients"] },
      { key: "image", label: "Image", hints: ["image", "img", "photo", "thumbnail", "picture"] },
    ],
  },
  events: {
    label: "Events",
    desc: "Upcoming events with date, venue and a Register button.",
    slots: [
      { key: "title", label: "Event title", hints: ["title", "event", "name", "headline"] },
      { key: "date", label: "Date", hints: ["date", "when", "start", "day", "time"] },
      { key: "venue", label: "Venue", hints: ["venue", "location", "place", "city", "hall"] },
      { key: "price", label: "Ticket price", hints: ["price", "ticket", "fee", "cost"] },
      { key: "image", label: "Image", hints: ["image", "img", "poster", "banner", "photo"] },
    ],
  },
  services: {
    label: "Services directory",
    desc: "Plumbers, doctors, tutors and more, each with a Call or Book button.",
    slots: [
      { key: "name", label: "Name", hints: ["name", "title", "provider", "business"] },
      { key: "category", label: "Service type", hints: ["category", "service", "profession", "speciality", "type"] },
      { key: "phone", label: "Phone", hints: ["phone", "mobile", "number", "cell", "tel"] },
      { key: "city", label: "City", hints: ["city", "location", "area", "address"] },
      { key: "rating", label: "Rating", hints: ["rating", "stars", "score", "review"] },
    ],
  },
  courses: {
    label: "Courses",
    desc: "Classes with instructor, duration, fee and an Enroll button.",
    slots: [
      { key: "title", label: "Course title", hints: ["title", "course", "name", "subject"] },
      { key: "instructor", label: "Instructor", hints: ["instructor", "teacher", "tutor", "trainer", "author"] },
      { key: "duration", label: "Duration", hints: ["duration", "length", "weeks", "months", "hours"] },
      { key: "price", label: "Fee", hints: ["price", "fee", "cost", "amount"] },
      { key: "level", label: "Level", hints: ["level", "difficulty", "grade"] },
      { key: "image", label: "Image", hints: ["image", "img", "cover", "thumbnail", "photo"] },
    ],
  },
  gallery: {
    label: "Photo gallery",
    desc: "Image grid with a caption, good for portfolios and lookbooks.",
    slots: [
      { key: "image", label: "Image", hints: ["image", "img", "photo", "picture", "url", "src"] },
      { key: "title", label: "Caption", hints: ["title", "caption", "name", "label"] },
      { key: "category", label: "Category", hints: ["category", "album", "type", "tag"] },
    ],
  },
  custom: {
    label: "Custom design",
    desc: "Your own design: pick the column for each place, and grid, list or table.",
    slots: [
      { key: "title", label: "Title", hints: ["title", "name", "label", "heading"] },
      { key: "line1", label: "Line 1", hints: ["description", "desc", "subtitle", "summary", "category"] },
      { key: "line2", label: "Line 2", hints: ["city", "location", "address", "area"] },
      { key: "line3", label: "Line 3", hints: ["date", "email", "company", "author"] },
      { key: "chip1", label: "Tag 1", hints: ["status", "type", "tag", "brand", "level"] },
      { key: "chip2", label: "Tag 2", hints: ["stock", "rating", "size", "duration"] },
      { key: "price", label: "Price", hints: ["price", "cost", "rate", "amount", "fee"] },
      { key: "image", label: "Image", hints: ["image", "img", "photo", "thumbnail", "picture"] },
      { key: "phone", label: "Phone (Call button)", hints: ["phone", "mobile", "number", "cell", "tel"] },
    ],
  },
  table: {
    label: "Data table",
    desc: "Plain table of the first fields. Works for anything.",
    slots: [],
  },
};

export const SAMPLE_JSON = JSON.stringify(
  [
    { name: "Galaxy A15", brand: "Samsung", price: 52000, stock: 14, category: "Smartphone" },
    { name: "Redmi Note 13", brand: "Xiaomi", price: 48500, stock: 22, category: "Smartphone" },
    { name: "iPhone 13", brand: "Apple", price: 189000, stock: 5, category: "Smartphone" },
    { name: "Tecno Spark 20", brand: "Tecno", price: 31000, stock: 30, category: "Smartphone" },
    { name: "Infinix Hot 40", brand: "Infinix", price: 36500, stock: 18, category: "Smartphone" },
    { name: "Fast Charger 33W", brand: "Anker", price: 2800, stock: 60, category: "Accessory" },
    { name: "Phone Case Clear", brand: "Generic", price: 650, stock: 120, category: "Accessory" },
    { name: "Earbuds Pro", brand: "QCY", price: 4200, stock: 40, category: "Audio" },
  ],
  null,
  2,
);

function isRow(v: unknown): v is Row {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

export function show(v: unknown, max = 120): string {
  let s: string;
  if (v === null || v === undefined) s = "";
  else if (Array.isArray(v)) s = v.map((x) => (typeof x === "object" && x !== null ? JSON.stringify(x) : String(x))).join(", ");
  else if (typeof v === "object") s = JSON.stringify(v);
  else s = String(v);
  return s.length > max ? s.slice(0, max - 3) + "..." : s;
}

export function parseJson(text: string): { rows: Row[]; note: string } | { error: string } {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return { error: "This file is not valid JSON." };
  }

  let items: unknown[] = [];
  let note = "";

  if (Array.isArray(data)) {
    items = data;
    note = "Top-level list";
  } else if (isRow(data)) {
    let best = "";
    let len = 0;
    for (const [k, v] of Object.entries(data)) {
      if (Array.isArray(v) && v.length > len && v.some(isRow)) {
        best = k;
        len = v.length;
      }
    }
    if (best) {
      items = data[best] as unknown[];
      note = 'Using the list "' + best + '"';
    } else {
      const entries = Object.entries(data);
      if (entries.length > 0 && entries.every(([, v]) => isRow(v))) {
        items = entries.map(([k, v]) => ({ id: k, ...(v as Row) }));
        note = "Object keyed by id";
      } else {
        items = [data];
        note = "Single object";
      }
    }
  } else {
    return { error: "JSON must be a list or an object." };
  }

  if (items.length === 0) return { error: "No records found in this file." };
  const rows = items.slice(0, MAX_ROWS).map((it) => (isRow(it) ? it : { value: it }));
  return { rows, note: note + (items.length > MAX_ROWS ? " (first " + MAX_ROWS + " records kept)" : "") };
}

function inferType(key: string, v: unknown): FieldType {
  if (typeof v === "boolean") return "boolean";
  if (/phone|mobile|cell/i.test(key)) return "phone";
  if (typeof v === "number") return "number";
  if (Array.isArray(v)) return "list";
  if (typeof v === "object" && v !== null) return "object";
  const s = String(v).trim();
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s)) return "email";
  if (/^https?:\/\//i.test(s)) return /\.(png|jpe?g|gif|webp|svg)(\?.*)?$/i.test(s) ? "image" : "url";
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) return "date";
  if (/^\+?[\d\s\-()]{7,}$/.test(s) && s.replace(/\D/g, "").length >= 7) return "phone";
  return "text";
}

export function analyze(rows: Row[]): FieldInfo[] {
  const keys: string[] = [];
  for (const r of rows.slice(0, 50)) {
    for (const k of Object.keys(r)) {
      if (!keys.includes(k) && keys.length < 30) keys.push(k);
    }
  }
  return keys.map((key) => {
    const present = rows.map((r) => r[key]).filter((v) => v !== null && v !== undefined && v !== "");
    const first = present[0];
    return {
      key,
      type: first === undefined ? "text" : inferType(key, first),
      sample: first === undefined ? "" : show(first, 40),
      filled: Math.round((present.length / rows.length) * 100),
    };
  });
}

// Column names are split into words (Product_Name, productName and "Product Name" all become "product name"),
// so a short hint such as "by" only matches a whole word and never the inside of "nearby".
function words(s: string): string[] {
  return s
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean);
}

type Cand = { key: string; norm: string; joined: string; padded: string };

function hintHits(c: Cand, hint: string, pass: 1 | 2 | 3): boolean {
  const h = words(hint).join(" ");
  if (!h) return false;
  if (pass === 1) return c.norm === h;
  if (pass === 2) return c.padded.includes(" " + h + " ");
  const flat = h.replace(/ /g, "");
  return flat.length >= 4 && c.joined.includes(flat);
}

// Slots that can also be found by looking at the values, when no column name matches.
const SLOT_BY_TYPE: Record<string, FieldType> = { image: "image", phone: "phone", email: "email", date: "date" };

export function autoMap(layout: Layout, fields: FieldInfo[]): Record<string, string> {
  const map: Record<string, string> = {};
  const used = new Set<string>();
  const cands: Cand[] = fields.map((f) => {
    const w = words(f.key);
    return { key: f.key, norm: w.join(" "), joined: w.join(""), padded: " " + w.join(" ") + " " };
  });
  for (const slot of LAYOUTS[layout].slots) {
    let hit = "";
    for (const pass of [1, 2, 3] as const) {
      for (const h of slot.hints) {
        const c = cands.find((x) => !used.has(x.key) && hintHits(x, h, pass));
        if (c) {
          hit = c.key;
          break;
        }
      }
      if (hit) break;
    }
    const wanted = SLOT_BY_TYPE[slot.key];
    if (!hit && wanted) {
      const f = fields.find((x) => x.type === wanted && !used.has(x.key));
      if (f) hit = f.key;
    }
    if (hit) used.add(hit);
    map[slot.key] = hit;
  }
  return map;
}
export function suggestLayout(fields: FieldInfo[]): Layout {
  let best: Layout = "table";
  let bestScore = 1;
  for (const l of LAYOUT_ORDER) {
    if (l === "table" || l === "custom") continue;
    const score = Object.values(autoMap(l, fields)).filter((v) => v !== "").length;
    if (score > bestScore) {
      best = l;
      bestScore = score;
    }
  }
  return best;
}

export function loadDatasets(): Dataset[] {
  try {
    const raw = localStorage.getItem(DATASETS_KEY);
    if (raw) {
      const list = JSON.parse(raw) as Dataset[];
      if (Array.isArray(list)) return list;
    }
  } catch {
    /* no saved datasets */
  }
  return [];
}

export function saveDatasets(list: Dataset[]): boolean {
  try {
    localStorage.setItem(DATASETS_KEY, JSON.stringify(list));
    return true;
  } catch {
    return false;
  }
}

export function dateLabel(): string {
  return new Date().toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
}

// Extra column names (Roman Urdu and Urdu script) so files from local shops match without manual work. (EXTRA_HINTS)
const EXTRA_HINTS: Record<string, string[]> = {
  name: ["naam", "\u0646\u0627\u0645"],
  title: ["naam", "unwan", "\u0639\u0646\u0648\u0627\u0646", "\u0646\u0627\u0645"],
  price: ["qeemat", "keemat", "kimat", "daam", "raqam", "fees", "\u0642\u06cc\u0645\u062a", "\u0631\u0642\u0645", "\u0641\u06cc\u0633"],
  image: ["tasveer", "tasvir", "\u062a\u0635\u0648\u06cc\u0631"],
  category: ["qisam", "kism", "zumra", "\u0642\u0633\u0645", "\u0632\u0645\u0631\u06c1"],
  stock: ["maqdar", "mojood", "\u0645\u0642\u062f\u0627\u0631", "\u0645\u0648\u062c\u0648\u062f", "\u0627\u0633\u0679\u0627\u06a9"],
  excerpt: ["tafseel", "tafsil", "khulasa", "\u062a\u0641\u0635\u06cc\u0644", "\u062e\u0644\u0627\u0635\u06c1"],
  description: ["tafseel", "tafsil", "wazahat", "\u062a\u0641\u0635\u06cc\u0644"],
  subtitle: ["tafseel", "tafsil", "\u062a\u0641\u0635\u06cc\u0644"],
  author: ["musannif", "likhari", "\u0645\u0635\u0646\u0641", "\u0644\u06a9\u06be\u0627\u0631\u06cc"],
  date: ["tareekh", "tarikh", "\u062a\u0627\u0631\u06cc\u062e"],
  company: ["idara", "\u06a9\u0645\u067e\u0646\u06cc", "\u0627\u062f\u0627\u0631\u06c1"],
  location: [
    "town",
    "district",
    "maqam",
    "jagah",
    "pata",
    "shehar",
    "sheher",
    "\u0645\u0642\u0627\u0645",
    "\u062c\u06af\u06c1",
    "\u067e\u062a\u06c1",
    "\u0634\u06c1\u0631",
  ],
  salary: ["tankhwah", "tankhuwah", "maash", "\u062a\u0646\u062e\u0648\u0627\u06c1"],
  type: ["qisam", "kism", "noiyat", "\u0642\u0633\u0645", "\u0646\u0648\u0639\u06cc\u062a"],
  phone: ["raabta", "phon", "\u0641\u0648\u0646", "\u0645\u0648\u0628\u0627\u0626\u0644", "\u0646\u0645\u0628\u0631", "\u0631\u0627\u0628\u0637\u06c1"],
  email: ["imail", "\u0627\u06cc \u0645\u06cc\u0644", "\u0627\u06cc\u0645\u06cc\u0644"],
  city: ["town", "district", "shehar", "sheher", "pata", "\u0634\u06c1\u0631", "\u067e\u062a\u06c1"],
  beds: ["kamray", "kamre", "\u06a9\u0645\u0631\u06d2"],
  area: ["raqba", "\u0631\u0642\u0628\u06c1"],
  venue: ["maqam", "jagah", "\u0645\u0642\u0627\u0645", "\u062c\u06af\u06c1"],
  rating: ["raye", "\u0631\u06cc\u0679\u0646\u06af"],
  instructor: ["ustad", "ustaad", "\u0627\u0633\u062a\u0627\u062f"],
  duration: ["muddat", "\u0645\u062f\u062a"],
  level: ["darja", "\u062f\u0631\u062c\u06c1"],
};
for (const l of LAYOUT_ORDER) {
  for (const slot of LAYOUTS[l].slots) {
    for (const h of EXTRA_HINTS[slot.key] ?? []) if (!slot.hints.includes(h)) slot.hints.push(h);
  }
}
