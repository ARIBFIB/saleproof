"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import AdBox from "@/components/AdBox";
import { CFG } from "@/lib/layouts";
import { isImage, money, slot, text } from "@/lib/format";
import type { Ad, Layout, Row } from "@/lib/types";

type Props = { sub: string; layout: Layout; map: Record<string, string>; rows: Row[]; inlineAd?: Ad | null; showSearch?: boolean };

function Pic({ src }: { src: string }) {
  if (!isImage(src)) return <div className="pic" aria-hidden="true">&#9635;</div>;
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={src} alt="" className="pic" />;
}

export default function ItemList({ sub, layout, map, rows, inlineAd, showSearch = true }: Props) {
  const cfg = CFG[layout];
  const [q, setQ] = useState("");

  const items = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return rows
      .map((row, i) => ({ row, i }))
      .filter(({ row }) => needle === "" || JSON.stringify(row).toLowerCase().includes(needle));
  }, [rows, q]);

  const cols = useMemo(() => {
    const keys: string[] = [];
    for (const r of rows.slice(0, 30)) for (const k of Object.keys(r)) if (!keys.includes(k) && keys.length < 6) keys.push(k);
    return keys;
  }, [rows]);

  return (
    <>
      <div className="toolbar">
        {showSearch ? <input type="search" placeholder="Search..." value={q} onChange={(ev) => setQ(ev.target.value)} aria-label="Search" /> : null}
        <span className="muted">{items.length} of {rows.length}</span>
      </div>

      {items.length === 0 ? <div className="empty">Nothing matches your search.</div> : null}

      {cfg.view === "table" && items.length > 0 ? (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>{cols.map((c) => <th key={c}>{c}</th>)}</tr>
            </thead>
            <tbody>
              {items.map(({ row, i }) => (
                <tr key={i}>
                  {cols.map((c, ci) => (
                    <td key={c}>{ci === 0 ? <Link href={"/s/" + sub + "/item/" + i}>{text(row[c], 60) || "-"}</Link> : text(row[c], 60)}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}

      {cfg.view !== "table" ? (
        <div className={cfg.view === "grid" ? "grid" : "list"}>
          {items.flatMap(({ row, i }, k) => {
            const title = slot(row, map, cfg.title) || "Untitled";
            const price = cfg.price ? money(slot(row, map, cfg.price)) : "";
            const lines = cfg.lines.map((l) => slot(row, map, l, 140)).filter(Boolean);
            const chips = cfg.chips
              .map((c) => {
                const v = slot(row, map, c.slot);
                return v ? v + (c.suffix ?? "") : "";
              })
              .filter(Boolean);
            const img = cfg.image && map[cfg.image] ? slot(row, map, cfg.image, 400) : "";
            const showPic = cfg.image ? (cfg.view === "grid" || img !== "") : false;
            const inner = (
              <>
                {showPic ? <Pic src={img} /> : null}
                <div className={cfg.view === "list" ? "body" : undefined}>
                  <strong>{title}</strong>
                  {lines.map((l, k) => <div key={k} className="muted">{l}</div>)}
                  {chips.length > 0 ? <div className="chips">{chips.map((c, k) => <span key={k} className="chip">{c}</span>)}</div> : null}
                </div>
                {price ? <span className="price">{price}</span> : null}
              </>
            );
            const card = (
              <Link key={i} href={"/s/" + sub + "/item/" + i} className={"card" + (cfg.view === "list" ? " row" : "")}>
                {inner}
              </Link>
            );
            const adAt = items.length >= 3 ? Math.min(6, items.length) - 1 : -1;
            return inlineAd && k === adAt ? [card, <AdBox key={"ad-" + inlineAd.id} ad={inlineAd} wide />] : [card];
          })}
        </div>
      ) : null}
    </>
  );
}