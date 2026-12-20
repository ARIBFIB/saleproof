"use client";

import { useEffect, useState } from "react";
import DatasetPreview from "@/components/DatasetPreview";
import { LAYOUTS, show, type FieldInfo, type Layout, type Row } from "@/lib/datasets";
import { PAGE_DEFS, type PageDef } from "@/lib/assign";
import type { DatasetOptions } from "@/lib/dataApi";

type Props = { layout: Layout; map: Record<string, string>; rows: Row[]; fields: FieldInfo[]; options?: DatasetOptions };

function Detail({ page, layout, map, row, fields }: { page: PageDef; layout: Layout; map: Record<string, string>; row: Row | undefined; fields: FieldInfo[] }) {
  if (!row)
    return (
      <p className="muted" style={{ margin: 0 }}>
        No records to show.
      </p>
    );
  const firstSlot = LAYOUTS[layout].slots[0];
  const titleKey = firstSlot ? map[firstSlot.key] : "";
  const title = titleKey ? show(row[titleKey]) : "Record";
  const imgKey = map.image;
  const img = imgKey ? show(row[imgKey], 400) : "";
  return (
    <div className="dv-detail">
      {/^https?:\/\//i.test(img) ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={img} alt="" className="dv-detail-pic" decoding="async" referrerPolicy="no-referrer" />
      ) : null}
      <div className="dv-detail-main">
        <div className="dv-detail-head">
          <strong>{title || "Untitled"}</strong>
          {page.button ? <span className="btn btn-primary">{page.button}</span> : null}
        </div>
        <div className="dv-kv">
          {fields.map((f) => (
            <div key={f.key} className="dv-kv-row">
              <span className="muted">{f.key}</span>
              <span>{show(row[f.key], 160) || "-"}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export default function SitePreview({ layout, map, rows, fields, options }: Props) {
  const pages = PAGE_DEFS[layout];
  const [idx, setIdx] = useState(0);

  useEffect(() => {
    setIdx(0);
  }, [layout]);

  const page = pages[idx < pages.length ? idx : 0];

  return (
    <div>
      <div className="dv-tabs" role="tablist" aria-label="Client site pages">
        {pages.map((p, i) => (
          <button
            key={p.name}
            type="button"
            role="tab"
            aria-selected={p === page}
            className={"dv-tab" + (p === page ? " active" : "")}
            onClick={() => setIdx(i)}
          >
            {p.name}
          </button>
        ))}
      </div>

      <div className="dv-stage">
        {page.kind === "list" ? <DatasetPreview layout={layout} map={map} rows={rows} fields={fields} options={options} /> : null}
        {page.kind === "detail" ? (
          <Detail
            page={layout === "custom" ? { ...page, button: options?.button || (map.phone ? "Call" : undefined) } : page}
            layout={layout}
            map={map}
            row={rows[0]}
            fields={fields}
          />
        ) : null}
        {page.kind === "form" ? (
          <div className="dv-form">
            {(page.fields ?? []).map((f) => (
              <div key={f} className="field">
                <label>{f}</label>
                <input readOnly tabIndex={-1} placeholder={f} />
              </div>
            ))}
            <span className="btn btn-primary">{page.button ?? "Submit"}</span>
          </div>
        ) : null}
        {page.kind === "info" ? <p className="dv-note">{page.note ?? "This page is generated automatically."}</p> : null}
      </div>
      <p className="muted dv-hint">Preview only. The real client site will use these same pages.</p>
    </div>
  );
}
