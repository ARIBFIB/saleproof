"use client";

import { useMemo, useState, type ReactNode } from "react";
import EmptyState from "./EmptyState";

export type Column<T> = {
  key: keyof T & string;
  header: string;
  sortable?: boolean;
  render?: (row: T) => ReactNode;
};

type Props<T> = {
  columns: Column<T>[];
  rows: T[];
  searchKeys?: (keyof T & string)[];
  pageSize?: number;
  emptyText?: string;
};

export default function DataTable<T extends Record<string, unknown>>({
  columns,
  rows,
  searchKeys,
  pageSize = 10,
  emptyText = "No data found",
}: Props<T>) {
  const [q, setQ] = useState("");
  const [sortKey, setSortKey] = useState<string | null>(null);
  const [dir, setDir] = useState<"asc" | "desc">("asc");
  const [page, setPage] = useState(0);

  const filtered = useMemo(() => {
    const s = q.trim().toLowerCase();
    if (!s || !searchKeys?.length) return rows;
    return rows.filter((r) =>
      searchKeys.some((k) => String(r[k] ?? "").toLowerCase().includes(s))
    );
  }, [rows, q, searchKeys]);

  const sorted = useMemo(() => {
    if (!sortKey) return filtered;
    const copy = [...filtered];
    copy.sort((a, b) => {
      const av = a[sortKey];
      const bv = b[sortKey];
      const c =
        typeof av === "number" && typeof bv === "number"
          ? av - bv
          : String(av ?? "").localeCompare(String(bv ?? ""));
      return dir === "asc" ? c : -c;
    });
    return copy;
  }, [filtered, sortKey, dir]);

  const pages = Math.max(1, Math.ceil(sorted.length / pageSize));
  const safePage = Math.min(page, pages - 1);
  const slice = sorted.slice(safePage * pageSize, safePage * pageSize + pageSize);

  const toggleSort = (key: string) => {
    if (sortKey === key) setDir((d) => (d === "asc" ? "desc" : "asc"));
    else {
      setSortKey(key);
      setDir("asc");
    }
  };

  const ariaSort = (key: string): "ascending" | "descending" | "none" =>
    sortKey === key ? (dir === "asc" ? "ascending" : "descending") : "none";

  return (
    <div>
      {searchKeys?.length ? (
        <input
          type="search"
          name="table-search"
          autoComplete="off"
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            setPage(0);
          }}
          placeholder="Search..."
          aria-label="Search table"
          style={{ padding: "8px 12px", borderRadius: 8, border: "1px solid #9996", background: "transparent", color: "inherit", marginBottom: 12, width: "min(320px, 100%)" }}
        />
      ) : null}

      <div style={{ overflowX: "auto" }}>
        <table className="sp-table" style={{ width: "100%", borderCollapse: "collapse", fontSize: 14 }}>
          <thead>
            <tr>
              {columns.map((c) => (
                <th
                  key={c.key}
                  scope="col"
                  aria-sort={c.sortable ? ariaSort(c.key) : undefined}
                  style={{ textAlign: "left", padding: "10px 8px", borderBottom: "1px solid #9994", whiteSpace: "nowrap" }}
                >
                  {c.sortable ? (
                    <button
                      type="button"
                      onClick={() => toggleSort(c.key)}
                      style={{ background: "transparent", border: 0, color: "inherit", font: "inherit", cursor: "pointer", padding: "2px 0" }}
                    >
                      {c.header}
                      <span aria-hidden="true">
                        {sortKey === c.key ? (dir === "asc" ? " â–²" : " â–¼") : ""}
                      </span>
                    </button>
                  ) : (
                    c.header
                  )}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {slice.map((row, i) => (
              <tr key={i}>
                {columns.map((c) => (
                  <td key={c.key} style={{ padding: "10px 8px", borderBottom: "1px solid #9992" }}>
                    {c.render ? c.render(row) : String(row[c.key] ?? "")}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {sorted.length === 0 && <EmptyState title={emptyText} />}

      {sorted.length > pageSize && (
        <div style={{ display: "flex", alignItems: "center", gap: 10, marginTop: 12, fontSize: 14 }}>
          <button type="button" aria-label="Previous page" disabled={safePage === 0} onClick={() => setPage(safePage - 1)}>Prev</button>
          <span role="status">Page {safePage + 1} / {pages}</span>
          <button type="button" aria-label="Next page" disabled={safePage >= pages - 1} onClick={() => setPage(safePage + 1)}>Next</button>
        </div>
      )}
    </div>
  );
}