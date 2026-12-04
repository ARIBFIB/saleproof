# SaleProof Admin - ui2.ps1  (UI step 2 of 5: Settings hub with tabs)
# What it does:
#   - Settings becomes one hub with tabs:
#       Optional tools | Client features | Team & access | Integrations | Backup & Restore
#   - Optional tools are grouped by category and use one shared row style (SettingRow)
#   - Existing pages (/feature-toggles, /integrations, /backup, /admin-users) keep working, nothing is removed
#   - Tabs respect roles: Owner-only tabs are hidden for Editors and Viewers
#   - A tab you already opened stays loaded, so unsaved edits are not lost when you switch tabs
# Needs ui1.ps1 to have been run first.
# Run from the saleproof-admin folder:  .\ui2.ps1
$ErrorActionPreference = "Stop"
$root = (Get-Location).Path
$utf8 = New-Object System.Text.UTF8Encoding($false)
$backup = Join-Path $root ("_backup\ui2-" + (Get-Date -Format "yyyyMMdd-HHmmss"))
$plan = @{}
$newFiles = @{}
$problems = @()

function Add-Patch([string]$rel, [string]$marker, [object[]]$pairs) {
  $full = Join-Path $root $rel
  if (-not (Test-Path -LiteralPath $full)) { $script:problems += "$rel : file not found"; return }
  $raw = [System.IO.File]::ReadAllText($full)
  if ($raw.Contains($marker)) { Write-Host "  [skip] $rel already patched" -ForegroundColor DarkGray; return }
  $text = $raw.Replace("`r`r`n", "`n").Replace("`r`n", "`n")
  $bad = $false
  foreach ($p in $pairs) {
    $old = ([string]$p[0]).Replace("`r`n", "`n")
    $new = ([string]$p[1]).Replace("`r`n", "`n")
    $count = ($text.Split([string[]]@($old), [System.StringSplitOptions]::None)).Length - 1
    if ($count -ne 1) { $script:problems += "$rel : expected 1 match, found $count : $old"; $bad = $true; continue }
    $text = $text.Replace($old, $new)
  }
  if ($bad) { return }
  if ($raw.Contains("`r`n")) { $text = $text.Replace("`n", "`r`n") }
  $script:plan[$rel] = $text
}

# Replace a whole file, but only if it still has the ui1 marker (so we never overwrite unknown code).
function Add-Overwrite([string]$rel, [string]$mustHave, [string]$doneMarker, [string]$content) {
  $full = Join-Path $root $rel
  if (-not (Test-Path -LiteralPath $full)) { $script:problems += "$rel : file not found"; return }
  $raw = [System.IO.File]::ReadAllText($full)
  if ($raw.Contains($doneMarker)) { Write-Host "  [skip] $rel already patched" -ForegroundColor DarkGray; return }
  if (-not $raw.Contains($mustHave)) { $script:problems += "$rel : not in the expected state (run ui1.ps1 first). Missing: $mustHave"; return }
  $script:plan[$rel] = $content.Replace("`r`n", "`n").Replace("`n", "`r`n")
}

function Add-NewFile([string]$rel, [string]$content) {
  $full = Join-Path $root $rel
  if (Test-Path -LiteralPath $full) { Write-Host "  [skip] $rel already exists" -ForegroundColor DarkGray; return }
  $script:newFiles[$rel] = $content.Replace("`r`n", "`n").Replace("`n", "`r`n")
}

Write-Host "=== ui2: Settings hub ===" -ForegroundColor Cyan

# ---------- NEW: src\components\SettingRow.tsx ----------
$nf1 = @'
"use client";

import type { ReactNode } from "react";

// One row in a settings list: title, short description, On/Off badge and a control on the right.
// Use it everywhere a setting has a switch, so all settings look and behave the same.
export default function SettingRow({
  title,
  desc,
  on,
  details,
  control,
}: {
  title: string;
  desc: string;
  on: boolean;
  details?: ReactNode;
  control: ReactNode;
}) {
  return (
    <li className="feat-row">
      <div className="feat-text">
        <strong>{title}</strong>
        <span className="muted">{desc}</span>
        {details}
      </div>
      <span className={"badge " + (on ? "badge-live" : "badge-muted")}>{on ? "On" : "Off"}</span>
      {control}
    </li>
  );
}
'@
Add-NewFile "src\components\SettingRow.tsx" $nf1

# ---------- NEW: src\components\SettingsHub.tsx ----------
$nf2 = @'
"use client";

import { useEffect, useState, type KeyboardEvent } from "react";
import AdminUsers from "@/components/AdminUsers";
import BackupRestore from "@/components/BackupRestore";
import FeatureToggles from "@/components/FeatureToggles";
import Integrations from "@/components/Integrations";
import PageAccess from "@/components/PageAccess";
import SettingsModules from "@/components/SettingsModules";
import { canOpen, useRole } from "@/lib/permissions";

type TabId = "tools" | "features" | "team" | "integrations" | "backup";

// "path" is the page this tab used to live on. It decides who may see the tab.
const TABS: { id: TabId; label: string; desc: string; path: string }[] = [
  { id: "tools", label: "Optional tools", desc: "Turn extra admin tools on or off. Tools that are off disappear from the sidebar and your data is kept.", path: "/settings" },
  { id: "features", label: "Client features", desc: "Turn features on or off on the client site. Changes are saved as a draft until you publish.", path: "/feature-toggles" },
  { id: "team", label: "Team & access", desc: "Manage admin accounts, roles and which pages each role can open.", path: "/admin-users" },
  { id: "integrations", label: "Integrations", desc: "Payment, login, ads, messaging, storage and backend credentials.", path: "/integrations" },
  { id: "backup", label: "Backup & Restore", desc: "Save everything from this admin to a file, or bring it back from one.", path: "/backup" },
];

function panel(id: TabId) {
  if (id === "tools") return <SettingsModules />;
  if (id === "features") return <FeatureToggles />;
  if (id === "team") return (
    <>
      <AdminUsers />
      <PageAccess />
    </>
  );
  if (id === "integrations") return <Integrations />;
  return <BackupRestore />;
}

export default function SettingsHub() {
  const role = useRole();
  const [current, setCurrent] = useState<TabId>("tools");
  const [seen, setSeen] = useState<Record<string, boolean>>({ tools: true });

  // Open the tab named in the address (?tab=team) so a link can point straight to it.
  useEffect(() => {
    const want = new URLSearchParams(window.location.search).get("tab");
    const hit = TABS.find((t) => t.id === want);
    if (hit) {
      setCurrent(hit.id);
      setSeen((s) => ({ ...s, [hit.id]: true }));
    }
  }, []);

  const allowed = TABS.filter((t) => canOpen(role, t.path));
  const active: TabId = allowed.some((t) => t.id === current) ? current : "tools";

  function pick(id: TabId) {
    setCurrent(id);
    setSeen((s) => ({ ...s, [id]: true }));
    try {
      window.history.replaceState(null, "", id === "tools" ? "/settings" : "/settings?tab=" + id);
    } catch {
      /* the address is only a convenience */
    }
  }

  function onKey(e: KeyboardEvent<HTMLDivElement>) {
    if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
    e.preventDefault();
    const i = allowed.findIndex((t) => t.id === active);
    const next = allowed[(i + (e.key === "ArrowRight" ? 1 : allowed.length - 1)) % allowed.length];
    pick(next.id);
    document.getElementById("settings-tab-" + next.id)?.focus();
  }

  return (
    <>
      <div className="tabs settings-tabs" role="tablist" aria-label="Settings sections" onKeyDown={onKey}>
        {allowed.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            id={"settings-tab-" + t.id}
            aria-selected={active === t.id}
            aria-controls={"settings-panel-" + t.id}
            tabIndex={active === t.id ? 0 : -1}
            className={"tab" + (active === t.id ? " active" : "")}
            onClick={() => pick(t.id)}
          >
            {t.label}
          </button>
        ))}
      </div>

      {allowed.map((t) =>
        seen[t.id] || active === t.id ? (
          <div key={t.id} role="tabpanel" id={"settings-panel-" + t.id} aria-labelledby={"settings-tab-" + t.id} hidden={active !== t.id}>
            <p className="muted settings-intro">{t.desc}</p>
            {panel(t.id)}
          </div>
        ) : null,
      )}
    </>
  );
}
'@
Add-NewFile "src\components\SettingsHub.tsx" $nf2

# ---------- OVERWRITE: src\components\SettingsModules.tsx (grouped by category, uses SettingRow) ----------
$ow1 = @'
"use client";

import Link from "next/link";
import { useState } from "react";
import SettingRow from "@/components/SettingRow";
import { MODULES, MODULE_CATEGORIES, blockersFor, moduleOfPath, setModule, useModules, type OptionalModule } from "@/lib/modules";
import { NAV } from "@/lib/nav";
import { useRole } from "@/lib/permissions";

// Built from the sidebar list, so it never goes out of date: every page that is not an optional tool.
const ALWAYS = NAV.filter((n) => !moduleOfPath(n.href)).map((n) => n.label);

export default function SettingsModules() {
  const modules = useModules();
  const role = useRole();
  const canChange = role === "Owner";
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [blocked, setBlocked] = useState<{ id: string; reasons: string[] } | null>(null);
  const [msg, setMsg] = useState("");

  function turnOn(m: OptionalModule) {
    setModule(m.id, true);
    setBlocked(null);
    setConfirmId(null);
    setMsg(m.label + " is on. You can find it in the sidebar.");
  }

  function askOff(m: OptionalModule) {
    const reasons = blockersFor(m.id);
    setMsg("");
    if (reasons.length > 0) {
      setBlocked({ id: m.id, reasons });
      setConfirmId(null);
      return;
    }
    setBlocked(null);
    setConfirmId(m.id);
  }

  function turnOff(m: OptionalModule) {
    setModule(m.id, false);
    setConfirmId(null);
    setMsg(m.label + " is off. Your data is kept and the live client site does not change.");
  }

  const onCount = MODULES.filter((m) => modules.isOn(m.id)).length;

  return (
    <>
      <div className="card">
        <div className="card-head">
          <div>
            <h3>Optional tools</h3>
            <span className="muted">Turn on only what you use. Tools that are off disappear from the sidebar. Your data is always kept.</span>
          </div>
          {modules.ready ? <span className="muted settings-count">{onCount} of {MODULES.length} on</span> : null}
        </div>

        {!modules.ready ? (
          <p className="muted">Loading...</p>
        ) : (
          MODULE_CATEGORIES.map((cat) => {
            const list = MODULES.filter((m) => m.category === cat);
            if (list.length === 0) return null;
            return (
              <section key={cat} className="settings-cat" aria-label={cat}>
                <h4 className="settings-cat-title">{cat}</h4>
                <ul className="feat-list">
                  {list.map((m) => {
                    const on = modules.isOn(m.id);
                    return (
                      <SettingRow
                        key={m.id}
                        title={m.label}
                        desc={m.desc}
                        on={on}
                        details={
                          <>
                            <ul className="module-adds muted">
                              {m.adds.map((a) => (
                                <li key={a}>{a}</li>
                              ))}
                            </ul>
                            {blocked && blocked.id === m.id ? (
                              <span role="alert" className="form-error">
                                Cannot turn off yet: {blocked.reasons.join(" ")} <Link href="/publish-center">Open Publish Center</Link>
                              </span>
                            ) : null}
                            {confirmId === m.id ? (
                              <span className="muted">Turn off {m.label}? Your data is kept and the live client site does not change.</span>
                            ) : null}
                          </>
                        }
                        control={
                          confirmId === m.id ? (
                            <>
                              <button type="button" className="btn btn-danger" onClick={() => turnOff(m)}>Turn off</button>
                              <button type="button" className="btn" autoFocus onClick={() => setConfirmId(null)}>Cancel</button>
                            </>
                          ) : (
                            <button
                              type="button"
                              role="switch"
                              aria-checked={on}
                              aria-label={m.label}
                              className={"switch" + (on ? " on" : "")}
                              disabled={!canChange}
                              onClick={() => (on ? askOff(m) : turnOn(m))}
                            >
                              <span className="knob" />
                            </button>
                          )
                        }
                      />
                    );
                  })}
                </ul>
              </section>
            );
          })
        )}

        {!canChange ? <p className="muted notice settings-note">Only Owners can turn tools on or off.</p> : null}
        {msg ? <p role="status" className="muted notice settings-note">{msg}</p> : null}
      </div>

      <div className="card" style={{ marginTop: 16 }}>
        <div className="card-head">
          <div>
            <h3>Always available</h3>
            <span className="muted">These are part of every account and cannot be turned off.</span>
          </div>
        </div>
        <p className="muted" style={{ margin: 0 }}>{ALWAYS.join(", ")}</p>
      </div>
    </>
  );
}
'@
Add-Overwrite "src\components\SettingsModules.tsx" "const ALWAYS = NAV.filter" "import SettingRow" $ow1

# ---------- src\app\(dashboard)\settings\page.tsx ----------
$p1o = @'
import SettingsModules from "@/components/SettingsModules";
'@
$p1n = @'
import SettingsHub from "@/components/SettingsHub";
'@
$p2o = @'
desc="Choose which optional tools appear in the admin."
'@
$p2n = @'
desc="Optional tools, client features, team access and system tools in one place."
'@
$p3o = @'
<SettingsModules />
'@
$p3n = @'
<SettingsHub />
'@
Add-Patch "src\app\(dashboard)\settings\page.tsx" "SettingsHub" @(
  ,@($p1o, $p1n)
  ,@($p2o, $p2n)
  ,@($p3o, $p3n)
)

# ---------- src\app\globals.css ----------
$c1o = @'
.settings-note { margin: 12px 0 0; }
'@
$c1n = @'
.settings-note { margin: 12px 0 0; }

/* ui2: settings hub */
.settings-tabs { margin-bottom: 16px; }
.settings-intro { margin: 0 0 16px; }
.settings-count { font-size: 13px; white-space: nowrap; }
.settings-cat + .settings-cat { margin-top: 22px; }
.settings-cat-title { margin: 0 0 8px; font-size: 12px; font-weight: 600; letter-spacing: .05em; text-transform: uppercase; color: var(--muted); }
'@
Add-Patch "src\app\globals.css" "/* ui2: settings hub */" @(
  ,@($c1o, $c1n)
)

if ($problems.Count -gt 0) {
  Write-Host "STOPPED. No file was changed." -ForegroundColor Red
  $problems | ForEach-Object { Write-Host "  $_" -ForegroundColor Yellow }
  Write-Host "Your code is different from what this patch expects. Send me the lines above." -ForegroundColor Yellow
  exit 1
}

foreach ($rel in $plan.Keys) {
  $full = Join-Path $root $rel
  $copy = Join-Path $backup $rel
  [void][System.IO.Directory]::CreateDirectory((Split-Path -Parent $copy))
  Copy-Item -LiteralPath $full -Destination $copy -Force
  [System.IO.File]::WriteAllText($full, $plan[$rel], $utf8)
  Write-Host "  [OK] $rel" -ForegroundColor Green
}
foreach ($rel in $newFiles.Keys) {
  $full = Join-Path $root $rel
  [void][System.IO.Directory]::CreateDirectory((Split-Path -Parent $full))
  [System.IO.File]::WriteAllText($full, $newFiles[$rel], $utf8)
  Write-Host "  [NEW] $rel" -ForegroundColor Green
}

Write-Host "TypeScript check (admin)..." -ForegroundColor Yellow
cmd /c "npx tsc --noEmit 2>&1"
if ($LASTEXITCODE -eq 0) { Write-Host "Admin: no TypeScript errors." -ForegroundColor Green }
else { Write-Host "Admin TypeScript errors above. Send me the output." -ForegroundColor Red }

if ($plan.Count -gt 0) { Write-Host "Backup: $backup" -ForegroundColor DarkGray }
Write-Host ""
Write-Host "Next: open http://localhost:3001/settings. You should see 5 tabs (Owner)." -ForegroundColor Cyan
Write-Host "Try http://localhost:3001/settings?tab=backup to open a tab directly." -ForegroundColor Cyan
Write-Host "Then ask me for ui3.ps1 (slim sidebar)." -ForegroundColor Cyan