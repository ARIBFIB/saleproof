export type Layout =
  "cards" | "store" | "blog" | "jobs" | "contacts" | "property" | "menu" | "events" | "services" | "courses" | "gallery" | "custom" | "table";

export type Row = Record<string, unknown>;
// How a "custom" data set is laid out. The other formats have a fixed look.
export type DatasetOptions = { view: "grid" | "list" | "table"; button?: string };
export type ShopStatus = "live" | "pending" | "paused";
export type Shop = { id: string; name: string; city: string; sub: string; status: ShopStatus };
export type Dataset = {
  id: string;
  name: string;
  layout: Layout;
  map: Record<string, string>;
  // Only the "custom" format has options.
  options?: DatasetOptions;
  rows: Row[];
  published: boolean;
};
export type SiteData = {
  generated: string;
  baseDomain: string;
  shops: Shop[];
  datasets: Record<string, Dataset>;
  assign: Record<string, string>;
  ads?: Ad[];
  downloads?: DownloadItem[];
  settings?: Settings;
};

export type DownloadItem = {
  id: string;
  title: string;
  desc: string;
  version: string;
  platform: string;
  size: number;
  fileName: string;
  href: string;
  external: boolean;
};

export type AdSlot = "top" | "inline" | "detail";
export type Ad = {
  id: string;
  title: string;
  text: string;
  image: string;
  link: string;
  slot: AdSlot;
  target: string[];
  start: string;
  end: string;
  active: boolean;
};

export type ThemeCfg = {
  primary: string;
  radius: number;
  font: "sans" | "serif" | "mono";
  mode: "light" | "dark" | "system";
  logo: string | null;
};
export type Settings = {
  theme?: Partial<ThemeCfg>;
  content?: Record<string, { en: string; ur: string }>;
  features?: Record<string, boolean>;
};
