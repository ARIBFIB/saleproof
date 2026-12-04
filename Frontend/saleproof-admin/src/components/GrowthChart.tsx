"use client";

import { useState } from "react";
import type { Series } from "@/lib/overview";

type Period = "6m" | "12m";

const W = 600;
const H = 240;
const PL = 34;
const PR = 8;
const PT = 12;
const PB = 28;

export default function GrowthChart({ six, twelve }: { six: Series; twelve: Series }) {
  const [period, setPeriod] = useState<Period>("6m");
  const { labels, values } = period === "6m" ? six : twelve;

  // Axis steps are whole numbers (max is a multiple of 4).
  const max = Math.max(4, Math.ceil(Math.max(...values, 0) / 4) * 4);
  const innerW = W - PL - PR;
  const innerH = H - PT - PB;
  const slot = innerW / Math.max(values.length, 1);
  const barW = Math.min(34, slot * 0.55);
  const y = (v: number) => PT + innerH - (v / max) * innerH;
  const ticks = [0, 1, 2, 3, 4].map((i) => Math.round((max / 4) * i));
  const total = values.reduce((a, b) => a + b, 0);

  return (
    <div className="card">
      <div className="card-head">
        <div>
          <h3>Total Growth</h3>
          <span className="muted">Shops onboarded per month ({total} in this period)</span>
        </div>
        <div className="tabs" role="tablist">
          <button type="button" className={"tab" + (period === "6m" ? " active" : "")} onClick={() => setPeriod("6m")}>
            6 months
          </button>
          <button type="button" className={"tab" + (period === "12m" ? " active" : "")} onClick={() => setPeriod("12m")}>
            12 months
          </button>
        </div>
      </div>

      <svg className="chart" viewBox={"0 0 " + W + " " + H} role="img" aria-label="Shops onboarded per month">
        {ticks.map((t) => (
          <g key={t}>
            <line className="grid-line" x1={PL} x2={W - PR} y1={y(t)} y2={y(t)} />
            <text x={PL - 8} y={y(t) + 4} textAnchor="end">{t}</text>
          </g>
        ))}
        {values.map((v, i) => {
          const cx = PL + slot * i + slot / 2;
          return (
            <g key={labels[i] + i}>
              <rect className="bar" x={cx - barW / 2} y={y(v)} width={barW} height={PT + innerH - y(v)} rx={5}>
                <title>{labels[i] + ": " + v + (v === 1 ? " shop" : " shops")}</title>
              </rect>
              <text x={cx} y={H - 8} textAnchor="middle">{labels[i]}</text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}