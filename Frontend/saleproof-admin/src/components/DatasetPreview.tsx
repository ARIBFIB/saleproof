import Icon from "@/components/Icon";
import { show, type FieldInfo, type Layout, type Row } from "@/lib/datasets";
import type { DatasetOptions } from "@/lib/dataApi";

type Props = { layout: Layout; map: Record<string, string>; rows: Row[]; fields: FieldInfo[]; options?: DatasetOptions };

function pick(row: Row, map: Record<string, string>, slot: string): string {
  const k = map[slot];
  return k ? show(row[k]) : "";
}

function Pic({ src }: { src: string }) {
  const ok = /^https?:\/\//i.test(src);
  if (!ok) {
    return (
      <div className="dv-pic dv-nopic">
        <Icon name="image" size={22} />
      </div>
    );
  }
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={src} alt="" className="dv-pic" loading="lazy" decoding="async" referrerPolicy="no-referrer" />;
}

function money(p: string): string {
  if (p === "" || Number.isNaN(Number(p))) return p;
  return "Rs " + Number(p).toLocaleString("en-US");
}

export default function DatasetPreview({ layout, map, rows, fields, options }: Props) {
  const list = rows.slice(0, 6);
  // A custom data set set to "table" is drawn like the table format.
  const asTable = layout === "table" || (layout === "custom" && options?.view === "table");

  if (asTable) {
    const cols = fields.slice(0, 6).map((f) => f.key);
    return (
      <div className="table-wrap">
        <table className="table">
          <thead>
            <tr>
              {cols.map((c) => (
                <th key={c}>{c}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {list.map((r, i) => (
              <tr key={i}>
                {cols.map((c) => (
                  <td key={c}>{show(r[c], 60)}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  }

  if (layout === "custom") {
    const grid = options?.view === "grid";
    return (
      <div className={grid ? "dv-grid" : "dv-list"}>
        {list.map((r, i) => {
          const lines = ["line1", "line2", "line3"].map((s) => pick(r, map, s)).filter(Boolean);
          const chips = ["chip1", "chip2"].map((s) => pick(r, map, s)).filter(Boolean);
          const price = pick(r, map, "price");
          const head = (
            <>
              <strong>{pick(r, map, "title") || "Untitled"}</strong>
              {lines.map((l, k) => (
                <span key={k} className="muted">
                  {l}
                </span>
              ))}
              {chips.length > 0 ? (
                <div className="dv-chips">
                  {chips.map((c, k) => (
                    <span key={k} className="badge badge-review">
                      {c}
                    </span>
                  ))}
                </div>
              ) : null}
            </>
          );
          return grid ? (
            <div key={i} className="dv-card">
              {map.image ? <Pic src={pick(r, map, "image")} /> : null}
              {head}
              {price ? <span className="dv-price">{money(price)}</span> : null}
            </div>
          ) : (
            <div key={i} className="dv-job">
              {map.image ? (
                <div className="dv-thumb">
                  <Pic src={pick(r, map, "image")} />
                </div>
              ) : null}
              <div className="dv-body">{head}</div>
              {price ? <span className="dv-price">{money(price)}</span> : null}
            </div>
          );
        })}
      </div>
    );
  }

  if (layout === "cards") {
    return (
      <div className="dv-grid">
        {list.map((r, i) => (
          <div key={i} className="dv-card">
            {map.image ? <Pic src={pick(r, map, "image")} /> : null}
            {pick(r, map, "badge") ? <span className="badge badge-review">{pick(r, map, "badge")}</span> : null}
            <strong>{pick(r, map, "title") || "Untitled"}</strong>
            <span className="muted">{pick(r, map, "subtitle")}</span>
          </div>
        ))}
      </div>
    );
  }

  if (layout === "store") {
    return (
      <div className="dv-grid">
        {list.map((r, i) => (
          <div key={i} className="dv-card">
            <Pic src={pick(r, map, "image")} />
            <span className="muted">{pick(r, map, "category")}</span>
            <strong>{pick(r, map, "name") || "Untitled"}</strong>
            <span className="dv-price">{money(pick(r, map, "price"))}</span>
            {pick(r, map, "stock") ? <span className="badge badge-published">{pick(r, map, "stock")} in stock</span> : null}
            <span className="btn btn-primary">Add to cart</span>
          </div>
        ))}
      </div>
    );
  }

  if (layout === "blog") {
    return (
      <div className="dv-list">
        {list.map((r, i) => (
          <div key={i} className="dv-post">
            {map.image ? <Pic src={pick(r, map, "image")} /> : null}
            <div className="dv-body">
              <strong>{pick(r, map, "title") || "Untitled"}</strong>
              <span className="muted">{pick(r, map, "excerpt")}</span>
              <span className="muted">{[pick(r, map, "author"), pick(r, map, "date")].filter(Boolean).join(" | ")}</span>
            </div>
          </div>
        ))}
      </div>
    );
  }

  if (layout === "jobs") {
    return (
      <div className="dv-list">
        {list.map((r, i) => (
          <div key={i} className="dv-job">
            <div className="dv-body">
              <strong>{pick(r, map, "title") || "Untitled"}</strong>
              <span className="muted">{[pick(r, map, "company"), pick(r, map, "location")].filter(Boolean).join(" | ")}</span>
              <div className="dv-chips">
                {pick(r, map, "salary") ? <span className="badge badge-published">{pick(r, map, "salary")}</span> : null}
                {pick(r, map, "type") ? <span className="badge badge-review">{pick(r, map, "type")}</span> : null}
              </div>
            </div>
            <span className="btn btn-primary">Apply</span>
          </div>
        ))}
      </div>
    );
  }

  if (layout === "property") {
    return (
      <div className="dv-grid">
        {list.map((r, i) => (
          <div key={i} className="dv-card">
            <Pic src={pick(r, map, "image")} />
            <span className="dv-price">{money(pick(r, map, "price"))}</span>
            <strong>{pick(r, map, "title") || "Untitled"}</strong>
            <span className="muted">{pick(r, map, "location")}</span>
            <div className="dv-chips">
              {pick(r, map, "beds") ? <span className="badge badge-review">{pick(r, map, "beds")} beds</span> : null}
              {pick(r, map, "area") ? <span className="badge badge-review">{pick(r, map, "area")}</span> : null}
            </div>
          </div>
        ))}
      </div>
    );
  }

  if (layout === "menu") {
    return (
      <div className="dv-list">
        {list.map((r, i) => (
          <div key={i} className="dv-job">
            {map.image ? (
              <div className="dv-thumb">
                <Pic src={pick(r, map, "image")} />
              </div>
            ) : null}
            <div className="dv-body">
              <strong>{pick(r, map, "name") || "Untitled"}</strong>
              <span className="muted">{pick(r, map, "description")}</span>
              <div className="dv-chips">{pick(r, map, "category") ? <span className="badge badge-review">{pick(r, map, "category")}</span> : null}</div>
            </div>
            <span className="dv-price">{money(pick(r, map, "price"))}</span>
            <span className="btn btn-primary">Add</span>
          </div>
        ))}
      </div>
    );
  }

  if (layout === "events") {
    return (
      <div className="dv-list">
        {list.map((r, i) => {
          const d = pick(r, map, "date");
          return (
            <div key={i} className="dv-job">
              <div className="dv-date">{d ? d.slice(0, 10) : "TBA"}</div>
              <div className="dv-body">
                <strong>{pick(r, map, "title") || "Untitled"}</strong>
                <span className="muted">{pick(r, map, "venue")}</span>
                {pick(r, map, "price") ? <span className="badge badge-published">{money(pick(r, map, "price"))}</span> : null}
              </div>
              <span className="btn btn-primary">Register</span>
            </div>
          );
        })}
      </div>
    );
  }

  if (layout === "services") {
    return (
      <div className="dv-list">
        {list.map((r, i) => {
          const name = pick(r, map, "name") || "Unknown";
          return (
            <div key={i} className="dv-contact">
              <span className="pop-avatar">{name.charAt(0).toUpperCase()}</span>
              <div className="dv-body">
                <strong>{name}</strong>
                <span className="muted">{[pick(r, map, "category"), pick(r, map, "city")].filter(Boolean).join(" | ")}</span>
                <span className="muted">{pick(r, map, "phone")}</span>
              </div>
              {pick(r, map, "rating") ? <span className="badge badge-published">{pick(r, map, "rating")}</span> : null}
              <span className="btn btn-primary">Book</span>
            </div>
          );
        })}
      </div>
    );
  }

  if (layout === "courses") {
    return (
      <div className="dv-grid">
        {list.map((r, i) => (
          <div key={i} className="dv-card">
            {map.image ? <Pic src={pick(r, map, "image")} /> : null}
            {pick(r, map, "level") ? <span className="badge badge-review">{pick(r, map, "level")}</span> : null}
            <strong>{pick(r, map, "title") || "Untitled"}</strong>
            <span className="muted">{[pick(r, map, "instructor"), pick(r, map, "duration")].filter(Boolean).join(" | ")}</span>
            <span className="dv-price">{money(pick(r, map, "price"))}</span>
            <span className="btn btn-primary">Enroll</span>
          </div>
        ))}
      </div>
    );
  }

  if (layout === "gallery") {
    return (
      <div className="dv-grid">
        {list.map((r, i) => (
          <div key={i} className="dv-card">
            <Pic src={pick(r, map, "image")} />
            <strong>{pick(r, map, "title") || "Untitled"}</strong>
            <span className="muted">{pick(r, map, "category")}</span>
          </div>
        ))}
      </div>
    );
  }

  return (
    <div className="dv-list">
      {list.map((r, i) => {
        const name = pick(r, map, "name") || "Unknown";
        return (
          <div key={i} className="dv-contact">
            <span className="pop-avatar">{name.charAt(0).toUpperCase()}</span>
            <div className="dv-body">
              <strong>{name}</strong>
              <span className="muted">{[pick(r, map, "phone"), pick(r, map, "email")].filter(Boolean).join(" | ")}</span>
              <span className="muted">{pick(r, map, "city")}</span>
            </div>
            <span className="btn">Call</span>
          </div>
        );
      })}
    </div>
  );
}
