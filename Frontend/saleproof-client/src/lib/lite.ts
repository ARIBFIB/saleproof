import { cfgFor } from "@/lib/layouts";
import { slot } from "@/lib/format";
import { rowIds } from "@/lib/rowid";
import type { Dataset } from "@/lib/types";

// Small version of each record (title, price, image) so the cart pages stay light.
export type Lite = { id: string; t: string; p: number | null; im: string };

export function buildLite(ds: Dataset): Lite[] {
  const cfg = cfgFor(ds.layout, ds.options);
  const ids = rowIds(ds.rows);
  return ds.rows.map((row, k) => {
    const raw = cfg.price ? slot(row, ds.map, cfg.price) : "";
    const n = Number(raw.replace(/,/g, ""));
    return {
      id: ids[k],
      t: (cfg.title ? slot(row, ds.map, cfg.title) : "") || "Untitled",
      p: raw !== "" && !Number.isNaN(n) ? n : null,
      im: cfg.image && ds.map[cfg.image] ? slot(row, ds.map, cfg.image, 400) : "",
    };
  });
}
