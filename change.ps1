# change1.ps1  -  Module: Overview (Admin)
# What it does: in api mode (NEXT_PUBLIC_AUTH_MODE=api) the Overview page shows real numbers from the backend
# (/overview, /shops, /ads, /publish/pending, /publish/history) instead of the numbers saved in the browser.
# Demo mode is not touched.
#
# Run from Code2 (or from anywhere):   .\change1.ps1
# Options:  -Repo "D:\path\to\saleproof"   -SkipChecks (skip typecheck and tests)
# Safe to run twice. Backups of changed files go to Frontend\saleproof-admin\.backup\change1

param(
  [string]$Repo = "",
  [switch]$SkipChecks
)

$ErrorActionPreference = "Stop"

# ---- find the admin folder ----
$here = (Get-Location).Path
$candidates = @($Repo, (Join-Path $here "saleproof"), $here, (Join-Path $PSScriptRoot "saleproof"), $PSScriptRoot) | Where-Object { $_ }
$Admin = $null
foreach ($c in $candidates) {
  $p = Join-Path $c "Frontend\saleproof-admin"
  if (Test-Path (Join-Path $p "package.json")) { $Admin = $p; break }
}
if (-not $Admin) { throw "Could not find Frontend\saleproof-admin. Run this from Code2, or pass -Repo ""D:\path\to\saleproof""." }
Write-Host "Admin folder: $Admin" -ForegroundColor Cyan

$utf8 = New-Object System.Text.UTF8Encoding($false)
$backup = Join-Path $Admin ".backup\change1"
New-Item -ItemType Directory -Force -Path $backup | Out-Null

function Save-File([string]$Rel, [string]$Text) {
  $path = Join-Path $Admin $Rel
  if (Test-Path -LiteralPath $path) {
    Copy-Item -LiteralPath $path -Destination (Join-Path $backup (($Rel -replace "[\\/]", "_") + ".bak")) -Force
  }
  New-Item -ItemType Directory -Force -Path (Split-Path $path) | Out-Null
  [System.IO.File]::WriteAllText($path, $Text, $utf8)
  Write-Host "  wrote $Rel" -ForegroundColor Green
}

# ---- file 1: src\lib\overviewApi.ts ----
$f1 = @'
// Small pure helpers for the Overview screen in api mode. No imports, so they can be unit tested with `node --test`.

export type ShopStatus = "live" | "pending" | "paused";
export type Counts = { live: number; pending: number; paused: number };

// GET /overview. A part is missing when its module is not connected on the server.
export type OverviewRes = {
  shops?: Counts;
  datasets?: { total: number; published: number; drafts: number; records: number; formats: number };
  media?: { total: number; images: number; docs: number; other: number; bytes: number };
  downloads?: { total: number; published: number; drafts: number; active: number; bytes: number };
  waitingToPublish?: number;
};

// One row of GET /shops (only the fields this screen uses).
export type ApiShop = {
  id: string;
  name: string;
  city: string;
  sub: string;
  status: ShopStatus;
  created: string;
  createdAt: string | null;
  icon?: string;
};

export type Series = { labels: string[]; values: number[] };
export type AdLite = { active: boolean; start: string; end: string };

export const OVERVIEW_PATH = "/overview";
export const ADS_PATH = "/ads";
// The newest 100 shops are enough for "Latest Shops" and the growth charts (the totals come from /overview).
export const OVERVIEW_SHOPS_PATH = "/shops?page=1&limit=100&sort=-createdAt";
export const OVERVIEW_HISTORY_PATH = "/publish/history?limit=20";

export function shopTotal(c: Counts | undefined): number {
  return c ? c.live + c.pending + c.paused : 0;
}

// "2026-01-05T10:00:00.000Z" -> "05 Jan 2026" (same style as the rest of the admin).
export function formatDay(iso: string | null | undefined): string {
  if (!iso) return "-";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "-";
  return d.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric", timeZone: "UTC" });
}

export function todayIso(now: Date = new Date()): string {
  return now.toISOString().slice(0, 10);
}

type Bucket = { label: string; start: number; end: number };

export function monthBuckets(n: number, now: Date): Bucket[] {
  const out: Bucket[] = [];
  for (let i = n - 1; i >= 0; i--) {
    const s = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const e = new Date(now.getFullYear(), now.getMonth() - i + 1, 1);
    out.push({ label: s.toLocaleDateString("en-GB", { month: "short" }), start: s.getTime(), end: e.getTime() });
  }
  return out;
}

function timeOf(s: ApiShop): number | null {
  if (!s.createdAt) return null;
  const t = Date.parse(s.createdAt);
  return Number.isNaN(t) ? null : t;
}

// New shops per month.
export function growthSeries(shops: ApiShop[], n: number, now: Date): Series {
  const b = monthBuckets(n, now);
  const times = shops.map(timeOf);
  return {
    labels: b.map((x) => x.label),
    values: b.map((x) => times.filter((t) => t !== null && t >= x.start && t < x.end).length),
  };
}

// Live shops that existed by the end of each month. liveTotal is the real number of live shops (from /overview),
// so live shops older than the list we fetched still count in every month.
export function liveCurve(shops: ApiShop[], n: number, now: Date, liveTotal: number): number[] {
  const live = shops.filter((s) => s.status === "live");
  const older = Math.max(0, liveTotal - live.length);
  const times = live.map(timeOf);
  return monthBuckets(n, now).map((x) => older + times.filter((t) => t === null || t < x.end).length);
}

export function newThisMonth(shops: ApiShop[], now: Date): number {
  const start = new Date(now.getFullYear(), now.getMonth(), 1).getTime();
  return shops.map(timeOf).filter((t) => t !== null && t >= start).length;
}

// An ad is live when it is switched on and today is inside its dates (empty date = no limit).
export function adsCounts(ads: AdLite[], today: string): { live: number; total: number } {
  const live = ads.filter((a) => a.active && !(a.start && a.start > today) && !(a.end && a.end < today)).length;
  return { live, total: ads.length };
}
'@
Save-File "src\lib\overviewApi.ts" $f1

# ---- file 2: src\components\OverviewBoardApi.tsx ----
$f2 = @'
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
'@
Save-File "src\components\OverviewBoardApi.tsx" $f2

# ---- file 3: tests\overviewApi.test.mjs ----
$f3 = @'
import test from "node:test";
import assert from "node:assert/strict";
import { adsCounts, formatDay, growthSeries, liveCurve, newThisMonth, shopTotal, todayIso } from "../src/lib/overviewApi.ts";

// Dates are built from local time so the tests give the same answer in every time zone.
const NOW = new Date(2026, 11, 20, 12, 0, 0);
const at = (y, m, d) => new Date(y, m, d, 12).toISOString();
const shop = (id, status, createdAt) => ({ id, name: id, city: "-", sub: id, status, created: "-", createdAt });

test("shopTotal adds the three statuses and handles a missing part", () => {
  assert.equal(shopTotal({ live: 3, pending: 2, paused: 1 }), 6);
  assert.equal(shopTotal(undefined), 0);
});

test("formatDay gives a day label and a dash for bad input", () => {
  assert.equal(formatDay("2026-01-05T10:00:00.000Z"), "05 Jan 2026");
  assert.equal(formatDay(null), "-");
  assert.equal(formatDay("nonsense"), "-");
});

test("todayIso is yyyy-mm-dd", () => {
  assert.match(todayIso(), /^\d{4}-\d{2}-\d{2}$/);
});

test("growthSeries counts new shops per month, oldest month first", () => {
  const shops = [shop("a", "live", at(2026, 11, 2)), shop("b", "live", at(2026, 11, 9)), shop("c", "paused", at(2026, 10, 5)), shop("d", "live", null)];
  const g = growthSeries(shops, 3, NOW);
  assert.equal(g.labels.length, 3);
  assert.deepEqual(g.values, [0, 1, 2]);
});

test("liveCurve counts live shops that existed by each month and adds the older ones", () => {
  const shops = [shop("a", "live", at(2026, 11, 2)), shop("b", "live", at(2026, 10, 5)), shop("c", "paused", at(2026, 9, 1))];
  assert.deepEqual(liveCurve(shops, 3, NOW, 2), [0, 1, 2]);
  // 5 live shops in total but only 2 in the list: 3 older shops count in every month
  assert.deepEqual(liveCurve(shops, 3, NOW, 5), [3, 4, 5]);
});

test("newThisMonth only counts shops created in the current month", () => {
  const shops = [shop("a", "live", at(2026, 11, 2)), shop("b", "live", at(2026, 10, 30)), shop("c", "live", null)];
  assert.equal(newThisMonth(shops, NOW), 1);
});

test("adsCounts: live needs switch on and today inside the dates", () => {
  const ads = [
    { active: true, start: "", end: "" },
    { active: true, start: "2026-12-01", end: "2026-12-31" },
    { active: true, start: "2027-01-01", end: "" },
    { active: true, start: "", end: "2026-11-30" },
    { active: false, start: "", end: "" },
  ];
  assert.deepEqual(adsCounts(ads, "2026-12-20"), { live: 2, total: 5 });
  assert.deepEqual(adsCounts([], "2026-12-20"), { live: 0, total: 0 });
});
'@
Save-File "tests\overviewApi.test.mjs" $f3

# ---- edit the Overview page: use the api board when NEXT_PUBLIC_AUTH_MODE=api ----
$pageRel = "src\app\(dashboard)\page.tsx"
$pagePath = Join-Path $Admin $pageRel
if (-not (Test-Path -LiteralPath $pagePath)) { throw "Missing $pageRel" }
$page = [System.IO.File]::ReadAllText($pagePath)
if ($page.Contains("OverviewBoardApi")) {
  Write-Host "  page.tsx already patched, skipped" -ForegroundColor Yellow
} else {
  $nl = if ($page.Contains("`r`n")) { "`r`n" } else { "`n" }
  $impOld = 'import OverviewBoard from "@/components/OverviewBoard";'
  $useOld = '<OverviewBoard />'
  if (-not $page.Contains($impOld) -or -not $page.Contains($useOld)) { throw "page.tsx is not in the expected shape. Nothing changed there." }
  Copy-Item -LiteralPath $pagePath -Destination (Join-Path $backup "page.tsx.bak") -Force
  $page = $page.Replace($impOld, $impOld + $nl + 'import OverviewBoardApi from "@/components/OverviewBoardApi";')
  $page = $page.Replace($useOld, '{process.env.NEXT_PUBLIC_AUTH_MODE === "api" ? <OverviewBoardApi /> : <OverviewBoard />}')
  [System.IO.File]::WriteAllText($pagePath, $page, $utf8)
  Write-Host "  patched $pageRel" -ForegroundColor Green
}

# ---- checks ----
if ($SkipChecks) {
  Write-Host "Checks skipped." -ForegroundColor Yellow
} elseif (-not (Test-Path (Join-Path $Admin "node_modules"))) {
  Write-Host "node_modules not found, checks skipped. Run 'npm install' in the admin folder, then 'npm run check'." -ForegroundColor Yellow
} else {
  Push-Location $Admin
  try {
    Write-Host "Running typecheck..." -ForegroundColor Cyan
    npm run typecheck
    if ($LASTEXITCODE -ne 0) { throw "Typecheck failed. Backups are in $backup" }
    Write-Host "Running tests..." -ForegroundColor Cyan
    npm test
    if ($LASTEXITCODE -ne 0) { throw "Tests failed. Backups are in $backup" }
  } finally { Pop-Location }
}

Write-Host ""
Write-Host "Done. If the admin is running (npm run dev) it reloads by itself." -ForegroundColor Green
Write-Host "Open http://localhost:3001 and sign in (NEXT_PUBLIC_AUTH_MODE must be api in .env.local)."