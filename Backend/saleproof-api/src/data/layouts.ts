// Same layouts and slot names as the admin screen (src/lib/datasets.ts), so both sides give the same answer.
export const LAYOUT_SLOTS: Record<string, string[]> = {
  cards: ["title", "subtitle", "image", "badge"],
  store: ["name", "price", "image", "category", "stock"],
  blog: ["title", "excerpt", "image", "author", "date"],
  jobs: ["title", "company", "location", "salary", "type"],
  contacts: ["name", "phone", "email", "city"],
  property: ["title", "price", "location", "beds", "area", "image"],
  menu: ["name", "price", "category", "description", "image"],
  events: ["title", "date", "venue", "price", "image"],
  services: ["name", "category", "phone", "city", "rating"],
  courses: ["title", "instructor", "duration", "price", "level", "image"],
  gallery: ["image", "title", "category"],
  // Free format: the admin picks which column goes where (see DatasetOptions for how it is laid out).
  custom: ["title", "line1", "line2", "line3", "chip1", "chip2", "price", "image", "phone"],
  table: [],
};
export const LAYOUT_IDS = Object.keys(LAYOUT_SLOTS);

export const MAX_ROWS = 2000;

// How a "custom" data set is shown on the client site. The other formats have a fixed look and no options.
export const VIEWS = ["grid", "list", "table"] as const;
export type DatasetOptions = { view: (typeof VIEWS)[number]; button?: string };
export const DEFAULT_OPTIONS: DatasetOptions = { view: "list" };

// Returns an error message, or "" when fine.
export function checkOptions(layout: string, options: DatasetOptions | null | undefined): string {
  if (!options) return "";
  if (layout !== "custom") return 'Display options belong to the "custom" format only.';
  return "";
}

export type Row = Record<string, unknown>;

// Column names found in the data: the first 50 records, at most 30 names (same as the admin screen).
export function fieldKeys(rows: Row[]): string[] {
  const keys: string[] = [];
  for (const r of rows.slice(0, 50)) {
    for (const k of Object.keys(r)) {
      if (!keys.includes(k) && keys.length < 30) keys.push(k);
    }
  }
  return keys;
}

// Returns an error message, or "" when the match is fine: only slots of the layout, only real columns.
export function checkMap(layout: string, map: Record<string, string>, keys: string[]): string {
  const slots = LAYOUT_SLOTS[layout] ?? [];
  for (const [slot, field] of Object.entries(map)) {
    if (!slots.includes(slot)) return '"' + slot + '" is not a field of the ' + layout + " format.";
    if (field !== "" && !keys.includes(field)) return 'The column "' + field + '" is not in the data.';
  }
  return "";
}
