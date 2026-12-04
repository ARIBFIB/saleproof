# change16.ps1 - Step 2: Settings structure
#
# What this does:
#   1. Settings tab "Optional tools" is renamed "Tools" (same name as the sidebar group).
#   2. Settings tab "Backup & Restore" becomes "Backup & Export". It now holds:
#        - Export site data (moved here from the bottom of Subdomain Manager)
#        - Backup & Restore (Owners only, as before)
#   3. Editors and Viewers can still export site data: the tab shows for them too,
#      with only the export card (the backup part stays Owner-only).
#   4. Subdomain Manager no longer carries the export card. A short pointer to the new place
#      is shown instead, so nobody has to hunt for it.
#
# Run from the saleproof-admin folder:   .\change16.ps1
# Safe to run twice. If any expected text is not found, NOTHING is changed.
# Originals are copied to _backup\change16-<time>\ so you can copy them back.

$ErrorActionPreference = 'Stop'

$root = $PSScriptRoot
if (-not $root) { $root = (Get-Location).Path }
$src = Join-Path $root 'src'
if (-not (Test-Path -LiteralPath $src)) {
    Write-Host "Run this from the saleproof-admin folder (src folder not found)." -ForegroundColor Red
    exit 1
}
$utf8 = New-Object System.Text.UTF8Encoding($false)

function Read-File([string]$rel) {
    $p = Join-Path $src $rel
    if (-not (Test-Path -LiteralPath $p)) { throw "Missing file: src\$rel" }
    $raw = [System.IO.File]::ReadAllText($p)
    $t = ($raw -replace "`r+`n", "`n") -replace "`r", "`n"
    [pscustomobject]@{ Rel = $rel; Path = $p; Text = $t; Crlf = ($raw -match "`r`n") }
}

function Count-Of([string]$text, [string]$needle) {
    return ($text.Split(@($needle), [System.StringSplitOptions]::None)).Count - 1
}

function Replace-Once([string]$text, [string]$old, [string]$new, [string]$label) {
    $n = Count-Of $text $old
    if ($n -ne 1) { throw "Cannot patch ($label): expected 1 match, found $n. Nothing was changed." }
    return $text.Replace($old, $new)
}

$plan = New-Object System.Collections.ArrayList
function Add-Plan([string]$rel, [string]$text, [bool]$crlf) {
    [void]$plan.Add([pscustomobject]@{ Rel = $rel; Text = $text; Crlf = $crlf })
}

# ---------------------------------------------------------------- phase 1: check everything, change nothing yet

# SettingsHub.tsx
$f = Read-File 'components\SettingsHub.tsx'
if ($f.Text.Contains('ExportSiteData')) {
    Write-Host "SettingsHub.tsx: already updated, skipping."
} else {
    $t = $f.Text

    $t = Replace-Once $t 'import BackupRestore from "@/components/BackupRestore";' ('import BackupRestore from "@/components/BackupRestore";' + "`n" + 'import ExportSiteData from "@/components/ExportSiteData";') 'SettingsHub import'

    $t = Replace-Once $t 'import { canOpen, useRole } from "@/lib/permissions";' 'import { canOpen, useRole, type AppRole } from "@/lib/permissions";' 'SettingsHub permissions import'

    $t = Replace-Once $t '{ id: "tools", label: "Optional tools",' '{ id: "tools", label: "Tools",' 'Tools tab label'

    $oldBackupTab = '{ id: "backup", label: "Backup & Restore", desc: "Save everything from this admin to a file, or bring it back from one.", path: "/backup" },'
    $newBackupTab = '{ id: "backup", label: "Backup & Export", desc: "Send published data to the client site, or save everything from this admin to a file and bring it back from one.", path: "/backup" },'
    $t = Replace-Once $t $oldBackupTab $newBackupTab 'Backup tab'

    $t = Replace-Once $t 'function panel(id: TabId) {' 'function panel(id: TabId, role: AppRole) {' 'panel signature'

    $oldReturn = '  return <BackupRestore />;'
    $newReturn = '  return (' + "`n" +
        '    <>' + "`n" +
        '      <ExportSiteData />' + "`n" +
        '      {role === "Owner" ? (' + "`n" +
        '        <div style={{ marginTop: 16 }}>' + "`n" +
        '          <BackupRestore />' + "`n" +
        '        </div>' + "`n" +
        '      ) : null}' + "`n" +
        '    </>' + "`n" +
        '  );'
    $t = Replace-Once $t $oldReturn $newReturn 'Backup panel'

    $t = Replace-Once $t 'const allowed = TABS.filter((t) => canOpen(role, t.path));' 'const allowed = TABS.filter((t) => canOpen(role, t.path) || (t.id === "backup" && canOpen(role, "/subdomain-manager")));' 'tab visibility'

    $t = Replace-Once $t '{panel(t.id)}' '{panel(t.id, role)}' 'panel call'

    Add-Plan 'components\SettingsHub.tsx' $t $f.Crlf
}

# Subdomain Manager page
$subRel = 'app\(dashboard)\subdomain-manager\page.tsx'
$f = Read-File $subRel
if (-not $f.Text.Contains('ExportSiteData')) {
    Write-Host "subdomain-manager/page.tsx: already updated, skipping."
} else {
    $t = $f.Text
    $t = Replace-Once $t 'import ExportSiteData from "@/components/ExportSiteData";' 'import Link from "next/link";' 'Subdomain import'
    $note = '<p className="muted notice">' + "`n" +
        '        Export site data moved to <Link href="/settings?tab=backup">Settings &gt; Backup &amp; Export</Link>.' + "`n" +
        '      </p>'
    $t = Replace-Once $t '<ExportSiteData />' $note 'Subdomain export card'
    Add-Plan $subRel $t $f.Crlf
}

if ($plan.Count -eq 0) {
    Write-Host "Step 2 is already applied. Nothing to do." -ForegroundColor Green
    exit 0
}

# ---------------------------------------------------------------- phase 2: backup, then write
$stamp = Get-Date -Format 'yyyyMMdd-HHmmss'
$backupRoot = Join-Path $root ('_backup\change16-' + $stamp)

foreach ($p in $plan) {
    $target = Join-Path $src $p.Rel
    $dest = Join-Path (Join-Path $backupRoot 'src') $p.Rel
    New-Item -ItemType Directory -Force -Path (Split-Path -Parent $dest) | Out-Null
    Copy-Item -LiteralPath $target -Destination $dest -Force
    $out = $p.Text
    if ($p.Crlf) { $out = $out -replace "`n", "`r`n" }
    [System.IO.File]::WriteAllText($target, $out, $utf8)
    Write-Host ("  updated: src\" + $p.Rel)
}

Write-Host ""
Write-Host "Step 2 applied." -ForegroundColor Green
Write-Host ("Backup of the old files: _backup\change16-" + $stamp)
Write-Host "Next: check in the browser:"
Write-Host "  - Settings tabs: Tools, Client features, Team & access, Integrations, Backup & Export"
Write-Host "  - Backup & Export shows 'Send data to the client site' first, then Backup & Restore"
Write-Host "  - Subdomain Manager shows a short pointer instead of the export card"