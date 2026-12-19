"use client";

import { useMemo, useState, type ReactNode } from "react";
import { Input, Table, Empty } from "antd";
import type { TableColumnsType } from "antd";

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

// Same props as before, now rendered with Ant Design's Table + Input.Search.
export default function DataTable<T extends Record<string, unknown>>({
  columns,
  rows,
  searchKeys,
  pageSize = 10,
  emptyText = "No data found",
}: Props<T>) {
  const [q, setQ] = useState("");

  const filtered = useMemo(() => {
    const s = q.trim().toLowerCase();
    if (!s || !searchKeys?.length) return rows;
    return rows.filter((r) => searchKeys.some((k) => String(r[k] ?? "").toLowerCase().includes(s)));
  }, [rows, q, searchKeys]);

  const antColumns: TableColumnsType<T> = columns.map((c) => ({
    key: c.key,
    title: c.header,
    dataIndex: c.key,
    sorter: c.sortable
      ? (a: T, b: T) => {
          const av = a[c.key];
          const bv = b[c.key];
          return typeof av === "number" && typeof bv === "number"
            ? av - bv
            : String(av ?? "").localeCompare(String(bv ?? ""));
        }
      : undefined,
    render: (_: unknown, row: T) => (c.render ? c.render(row) : String(row[c.key] ?? "")),
  }));

  return (
    <div>
      {searchKeys?.length ? (
        <Input.Search
          allowClear
          name="table-search"
          autoComplete="off"
          placeholder="Search..."
          aria-label="Search table"
          onChange={(e) => setQ(e.target.value)}
          style={{ marginBottom: 12, width: "min(320px, 100%)" }}
        />
      ) : null}
      <Table<T>
        columns={antColumns}
        dataSource={filtered}
        rowKey={(_, i) => String(i)}
        pagination={filtered.length > pageSize ? { pageSize, showSizeChanger: false } : false}
        scroll={{ x: "max-content" }}
        locale={{ emptyText: <Empty description={emptyText} /> }}
      />
    </div>
  );
}
