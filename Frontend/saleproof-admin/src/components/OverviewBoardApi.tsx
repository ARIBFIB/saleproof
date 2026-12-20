"use client";

// Overview on the real backend (NEXT_PUBLIC_AUTH_MODE=api). Same look as OverviewBoard (demo mode, saved in the browser),
// but the numbers come from /overview, /shops, /ads, /publish/pending and /publish/history.

import Link from "next/link";
import GrowthChart from "@/components/GrowthChart";
import Icon, { type IconName } from "@/components/Icon";
import LatestShops from "@/components/LatestShops";
import MiniStat from "@/components/MiniStat";
import SparkCard from "@/components/SparkCard";
import StatCard from "@/components/StatCard";
import { liveIds, scopeIcon, scopeLabel, type HistoryItem } from "@/lib/contentApi";
import { STATUS_LABEL, type Stat } from "@/lib/mock";
import { useModules } from "@/lib/modules";
import { NAV } from "@/lib/nav";
import {
  ADS_PATH,
  OVERVIEW_HISTORY_PATH,
  OVERVIEW_PATH,
  OVERVIEW_SHOPS_PATH,
  adsCounts,
  formatDay,
  growthSeries,
  liveCurve,
  newThisMonth,
  shopTotal,
  todayIso,
  type AdLite,
  type ApiShop,
  type OverviewRes,
} from "@/lib/overviewApi";
import { canOpen, useRole } from "@/lib/permissions";
import { useApiQuery } from "@/lib/queries";
import { errorText } from "@/lib/usersApi";

type ShopsRes = { items: ApiShop[]; total: number };
type AdsRes = { live: AdLite[] };
type PendingRes = { items: { id: string; title: string; meta: string }[]; count: number };
type HistoryRes = { items: HistoryItem[] };
type Act = { id: string; icon: IconName; title: string; meta: string; status: "published" | "draft" | "review"; when: number };

const FRESH = { staleTime: 10_000, refetchInterval: 30_000 } as const;

export default function OverviewBoardApi() {
  const role = useRole();
  const modules = useModules();
  const ov = useApiQuery<OverviewRes>(["overview", "numbers"], OVERVIEW_PATH, FRESH);
  const shopsQ = useApiQuery<ShopsRes>(["overview", "shops"], OVERVIEW_SHOPS_PATH, FRESH);
  const adsQ = useApiQuery<AdsRes>(["overview", "ads"], ADS_PATH, FRESH);
  const pendingQ = useApiQuery<PendingRes>(["overview", "pending"], "/publish/pending", FRESH);
  const historyQ = useApiQuery<HistoryRes>(["overview", "history"], OVERVIEW_HISTORY_PATH, FRESH);

  if (ov.isPending) return <div className="card muted" aria-busy="true">Loading overview...</div>;
  if (ov.isError || !ov.data) {
    return (
      <div className="card">
        <span role="alert" className="form-error">{errorText(ov.error, "Could not load the overview.")}</span>{" "}
        <button type="button" className="btn" onClick={() => ov.refetch()}>Try again</button>
      </div>
    );
  }

  const now = new Date();
  const d = ov.data;
  const shops = shopsQ.data?.items ?? [];
  const history = historyQ.data?.items ?? [];
  const waiting = pendingQ.data?.items ?? [];
  const ads = adsCounts(adsQ.data?.live ?? [], todayIso(now));
  const totalShops = shopTotal(d.shops);
  const liveShops = d.shops?.live ?? 0;
  const newShops = newThisMonth(shops, now);
  const live = liveIds(history);

  const activity: Act[] = [];
  waiting.forEach((p, i) =>
    activity.push({ id: "p-" + p.id, icon: scopeIcon(p.id), title: p.title, meta: p.meta + " - waiting to publish", status: "draft", when: now.getTime() - i }),
  );
  history.slice(0, 3).forEach((h) =>
    activity.push({
      id: "h-" + h.id,
      icon: "upload",
      title: scopeLabel(h.key) + " published",
      meta: "Publish Center - " + h.by + " - " + formatDay(h.at),
      status: "published",
      when: Date.parse(h.at) || 0,
    }),
  );
  shops.slice(0, 3).forEach((s) =>
    activity.push({
      id: "s-" + s.id,
      icon: "globe",
      title: s.sub + " subdomain added",
      meta: "Subdomain Manager - " + s.created,
      status: s.status === "live" ? "published" : s.status === "pending" ? "review" : "draft",
      when: s.createdAt ? Date.parse(s.createdAt) || 0 : 0,
    }),
  );
  activity.sort((a, b) => b.when - a.when);

  const total: Stat = {
    label: "Total Shops",
    value: String(totalShops),
    delta: newShops > 0 ? newShops + " this month" : undefined,
    icon: "store",
    variant: "purple",
  };
  const drafts: Stat = { label: "Pending Drafts", value: String(d.waitingToPublish ?? 0), icon: "clock", variant: "plain" };
  const media: Stat = { label: "Media Files", value: (d.media?.total ?? 0).toLocaleString("en-US"), icon: "image", variant: "plain" };

  return (
    <>
      <div className="berry-top">
        <StatCard {...total} />
        <SparkCard m6={liveCurve(shops, 6, now, liveShops)} m12={liveCurve(shops, 12, now, liveShops)} />
        <div className="berry-stack">
          <MiniStat {...drafts} tone="dark" />
          <MiniStat {...media} tone="light" />
        </div>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 16, marginTop: 16 }}>
        <MiniStat label="Live shops" value={String(liveShops)} icon="globe" variant="plain" tone="light" />
        <MiniStat label="Live ads" value={adsQ.data ? ads.live + " of " + ads.total : "-"} icon="trending" variant="plain" tone="light" />
        <MiniStat label="Downloads published" value={(d.downloads?.published ?? 0) + " of " + (d.downloads?.total ?? 0)} icon="download" variant="plain" tone="dark" />
      </div>

      <div className="dash-row">
        <GrowthChart six={growthSeries(shops, 6, now)} twelve={growthSeries(shops, 12, now)} />
        <LatestShops shops={shops.slice(0, 5)} />
      </div>

      <div className="dash-row dash-row-even">
        <div className="card">
          <div className="card-head">
            <h3>Recent Activity</h3>
          </div>
          {activity.length === 0 ? (
            <p className="muted" style={{ margin: 0 }}>Nothing yet. Changes you make will show up here.</p>
          ) : (
            <ul className="activity">
              {activity.slice(0, 6).map((a) => (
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
                  <th>Published</th>
                  <th>By</th>
                  <th>Date</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {history.slice(0, 5).map((h) => (
                  <tr key={h.id}>
                    <td><strong>{scopeLabel(h.key)}</strong></td>
                    <td>{h.by}</td>
                    <td>{formatDay(h.at)}</td>
                    <td>
                      {live.has(h.id) ? <span className="badge badge-live">Live</span> : <span className="badge badge-muted">Previous</span>}
                    </td>
                  </tr>
                ))}
                {history.length === 0 ? (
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