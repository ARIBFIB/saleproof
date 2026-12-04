"use client";

import { useState } from "react";
import Icon from "@/components/Icon";

type Period = "m6" | "m12";

const W = 240;
const H = 64;

export default function SparkCard({ m6, m12 }: { m6: number[]; m12: number[] }) {
  const [period, setPeriod] = useState<Period>("m6");
  const v = period === "m6" ? m6 : m12;
  const max = Math.max(...v, 0);
  const min = Math.min(...v, 0);

  const pts = v.map((n, i) => {
    const x = (i / Math.max(v.length - 1, 1)) * W;
    const y = H - 6 - ((n - min) / (max - min || 1)) * (H - 16);
    return x.toFixed(1) + " " + y.toFixed(1);
  });
  const line = "M" + pts.join(" L");
  const area = line + " L" + W + " " + H + " L0 " + H + " Z";
  const last = v.length > 0 ? v[v.length - 1] : 0;
  const gain = v.length > 0 ? last - v[0] : 0;

  return (
    <div className="stat-card stat-blue spark-card">
      <div className="spark-top">
        <span className="stat-icon"><Icon name="globe" size={22} /></span>
        <div className="spark-toggle">
          <button type="button" className={period === "m6" ? "on" : ""} onClick={() => setPeriod("m6")}>
            6 months
          </button>
          <button type="button" className={period === "m12" ? "on" : ""} onClick={() => setPeriod("m12")}>
            12 months
          </button>
        </div>
      </div>
      <div className="stat-value">{last}</div>
      <div className="stat-label">Live Subdomains</div>
      <div className="stat-delta">
        {gain >= 0 ? <Icon name="arrowUp" size={14} /> : null} {gain >= 0 ? "+" : ""}
        {gain} in {period === "m6" ? "6" : "12"} months
      </div>
      <svg className="spark" viewBox={"0 0 " + W + " " + H} preserveAspectRatio="none" aria-hidden="true">
        <path d={area} className="spark-area" />
        <path d={line} className="spark-line" />
      </svg>
    </div>
  );
}