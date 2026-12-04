"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import GrowthChart from "@/components/GrowthChart";
import Icon from "@/components/Icon";
import LatestShops from "@/components/LatestShops";
import MiniStat from "@/components/MiniStat";
import SparkCard from "@/components/SparkCard";
import StatCard from "@/components/StatCard";
import { STATUS_LABEL, type Stat } from "@/lib/mock";
import { NAV } from "@/lib/nav";
import { loadOverview, type Overview } from "@/lib/overview";
import { canOpen, useRole } from "@/lib/permissions";
import { useModules } from "@/lib/modules";

export default function OverviewBoard() {
  const [ov, setOv] = useState<Overview | null>(null);
  const role = useRole();
  const modules = useModules();

  useEffect(() => {
    const refresh = () => setOv(loadOverview());
    refresh();
    window.addEventListener("focus", refresh);
    return () => window.removeEventListener("focus", refresh);
  }, []);

  if (!ov) return <div className="card muted">Loading overview...</div>;

  const total: Stat = {
    label: "Total Shops",
    value: String(ov.totalShops),
    delta: ov.newShopsThisMonth > 0 ? ov.newShopsThisMonth + " this month" : undefined,
    icon: "store",
    variant: "purple",
  };
  const drafts: Stat = { label: "Pending Drafts", value: String(ov.pendingCount), icon: "clock", variant: "plain" };
  const media: Stat = {
    label: "Media Files",
    value: ov.mediaCount.toLocaleString("en-US"),
    delta: ov.newMediaThisWeek > 0 ? ov.newMediaThisWeek + " this week" : undefined,
    icon: "image",
    variant: "plain",
  };

  return (
    <>
      <div className="berry-top">
        <StatCard {...total} />
        <SparkCard m6={ov.live6} m12={ov.live12} />
        <div className="berry-stack">
          <MiniStat {...drafts} tone="dark" />
          <MiniStat {...media} tone="light" />
        </div>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 16, marginTop: 16 }}>
        <MiniStat label="Live shops" value={String(ov.liveShops)} icon="globe" variant="plain" tone="light" />
        <MiniStat label="Live ads" value={ov.adsLive + " of " + ov.adsTotal} icon="trending" variant="plain" tone="light" />
        <MiniStat label="Downloads on client" value={ov.downloadsLive + " of " + ov.downloadsTotal} icon="download" variant="plain" tone="dark" />
      </div>

      <div className="dash-row">
        <GrowthChart six={ov.growth6} twelve={ov.growth12} />
        <LatestShops shops={ov.latestShops} />
      </div>

      <div className="dash-row dash-row-even">
        <div className="card">
          <div className="card-head">
            <h3>Recent Activity</h3>
          </div>
          {ov.activity.length === 0 ? (
            <p className="muted" style={{ margin: 0 }}>Nothing yet. Changes you make will show up here.</p>
          ) : (
            <ul className="activity">
              {ov.activity.map((a) => (
                <li key={a.id}>
                  <span className="act-icon"><Icon name={a.icon} size={18} /></span>
                  <div className="act-body">
                    <strong>{a.title}</strong>
                    <span className="muted">{a.meta}</span>
                  </div>
                  <span className={"badge badge-" + a.status}>{STATUS_LABEL[a.status]}</span>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="card">
          <div className="card-head">
            <h3>Recent Releases</h3>
            <Link href="/publish-center" className="btn">View all</Link>
          </div>
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Version</th>
                  <th>Scope</th>
                  <th>Date</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {ov.releases.map((r) => (
                  <tr key={r.version}>
                    <td><strong>{r.version}</strong></td>
                    <td>{r.scope}</td>
                    <td>{r.date}</td>
                    <td>
                      {r.version === ov.liveVersion ? (
                        <span className="badge badge-live">Live</span>
                      ) : (
                        <span className="badge badge-muted">Previous</span>
                      )}
                    </td>
                  </tr>
                ))}
                {ov.releases.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="muted empty">No releases yet.</td>
                  </tr>
                ) : null}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      <h2 className="section-title">Modules</h2>
      <div className="grid">
        {NAV.filter((n) => n.href !== "/" && canOpen(role, n.href) && modules.pathState(n.href) === "on").map((n) => (
          <Link key={n.href} href={n.href} className="card card-link">
            <span className="card-icon"><Icon name={n.icon} size={22} /></span>
            <strong>{n.label}</strong>
            <p className="muted" style={{ margin: "6px 0 0" }}>{n.desc}</p>
          </Link>
        ))}
      </div>
    </>
  );
}