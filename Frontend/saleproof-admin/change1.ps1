# change24.ps1 - Stable record addresses (audit M3)
#
# Problem: item links, the cart and the order form used the record NUMBER in the list (/item/5).
# When the data is uploaded again (a record added, removed or moved), number 5 becomes a different
# record: old links, bookmarks and carts then point to the wrong item.
#
# Fix: every record gets an id made from its own content (for example /item/r1k3x9a2b). The id stays the
# same when other records are added, removed or reordered. Two identical records get -2, -3 ...
# If you edit the content of one record, that record gets a new id (its old link then shows "not found").
#
# What this does (all inside ..\saleproof-client):
#   EDIT tsconfig.json                             ignores the _backup folder (otherwise the old backup copies
#                                                  break typecheck and build)
#   NEW  src\lib\rowid.ts                          makes the ids (computed once per data file, then kept)
#   EDIT src\lib\lite.ts                           cart records carry their id
#   EDIT src\lib\cart.ts                           cart lines use the id instead of the number
#   EDIT src\components\AddToCart.tsx              passes the id
#   EDIT src\components\CartView.tsx               finds records by id
#   EDIT src\components\FormPage.tsx               finds cart records by id
#   EDIT src\components\ItemList.tsx               links use the id
#   EDIT src\app\s\[sub]\page.tsx                  sends the ids to the list
#   EDIT src\app\s\[sub]\item\[i]\page.tsx         opens a record by id. Old number links (/item/5) still work:
#                                                  they are redirected to the new address
#   EDIT src\app\s\[sub]\form\[slug]\page.tsx      ?item= accepts an id (or an old number)
#
# Note: a cart saved by the OLD version (using numbers) cannot be matched to records, so it shows as empty once.
#
# Run it from the saleproof-admin folder (next to your other change scripts):   .\change24.ps1
# Needs change22 and change23 to be applied first (it checks this).
# Safe to run twice. If any expected text is not found, NOTHING is changed.
# Originals are copied to saleproof-client\_backup\change24-<time>\ so you can copy them back.

$ErrorActionPreference = 'Stop'

$here = $PSScriptRoot
if (-not $here) { $here = (Get-Location).Path }

$root = $null
$candidates = @($here, (Join-Path (Split-Path -Parent $here) 'saleproof-client'))
foreach ($c in $candidates) {
    $pj = Join-Path $c 'package.json'
    if ((Test-Path -LiteralPath $pj) -and (Select-String -LiteralPath $pj -Pattern '"name"\s*:\s*"saleproof-client"' -Quiet)) {
        $root = (Resolve-Path -LiteralPath $c).Path
        break
    }
}
if (-not $root) {
    Write-Host "Could not find the saleproof-client folder. Run this from saleproof-admin (with saleproof-client next to it) or from saleproof-client." -ForegroundColor Red
    exit 1
}
if (-not (Test-Path -LiteralPath (Join-Path $root 'src'))) {
    Write-Host "saleproof-client has no src folder." -ForegroundColor Red
    exit 1
}
Write-Host ("Client folder: " + $root)
$utf8 = New-Object System.Text.UTF8Encoding($false)

function Read-File([string]$rel) {
    $p = Join-Path $root $rel
    if (-not (Test-Path -LiteralPath $p)) { throw "Missing file: $rel" }
    $raw = [System.IO.File]::ReadAllText($p)
    $t = ($raw -replace "`r+`n", "`n") -replace "`r", "`n"
    [pscustomobject]@{ Rel = $rel; Path = $p; Text = $t; Crlf = ($raw -match "`r`n") }
}

function Norm([string]$s) {
    return (($s -replace "`r+`n", "`n") -replace "`r", "`n").TrimEnd("`n")
}

function Count-Of([string]$text, [string]$needle) {
    return ($text.Split(@($needle), [System.StringSplitOptions]::None)).Count - 1
}

function Replace-Once([string]$text, [string]$old, [string]$new, [string]$label) {
    $o = Norm $old
    $n = Norm $new
    $c = Count-Of $text $o
    if ($c -ne 1) { throw "Cannot patch ($label): expected 1 match, found $c. Nothing was changed." }
    return $text.Replace($o, $n)
}

$plan = New-Object System.Collections.ArrayList
function Add-Plan([string]$rel, [string]$text, [bool]$crlf) {
    [void]$plan.Add([pscustomobject]@{ Rel = $rel; Text = $text; Crlf = $crlf })
}

function P([string]$old, [string]$new, [string]$label) {
    [pscustomobject]@{ Old = $old; New = $new; Label = $label }
}

# Patches one file with several old/new pairs. Skips it when $marker is already in the file.
function Patch-File([string]$rel, [string]$marker, [object[]]$pairs) {
    $f = Read-File $rel
    if ($f.Text.Contains($marker)) {
        Write-Host "$rel`: already updated, skipping."
        return
    }
    $t = $f.Text
    foreach ($p in $pairs) { $t = Replace-Once $t $p.Old $p.New ($rel + ': ' + $p.Label) }
    Add-Plan $rel $t $f.Crlf
}

# ---------------------------------------------------------------- 0. needs change22 and change23
$data = Read-File 'src\lib\data.ts'
$list = Read-File 'src\components\ItemList.tsx'
if (-not $data.Text.Contains('readSite') -or -not $list.Text.Contains('useDeferredValue')) {
    Write-Host "Please apply change23 first (src\lib\data.ts / ItemList.tsx do not have it yet). Nothing was changed." -ForegroundColor Red
    exit 1
}

# ---------------------------------------------------------------- 0b. tsconfig.json: ignore the _backup folder
# The client's tsconfig also read the old copies in _backup\ (the admin's tsconfig already skips them).
# Without this, "npm run typecheck" and "npm run build" fail on those old copies.
Patch-File 'tsconfig.json' '"_backup"' @(
    (P @'
  "exclude": ["node_modules"]
'@ @'
  "exclude": ["node_modules", "_backup"]
'@ 'exclude')
)

# ---------------------------------------------------------------- 1. NEW src\lib\rowid.ts
$ROWID_TS = @'
import type { Row } from "@/lib/types";

// A short address for every record, made from the record's own content (not from its place in the list).
// It stays the same when other records are added, removed or moved. Two identical records get -2, -3 ...
// Looks like: r1k3x9a2b   (always starts with "r", so it can never be mistaken for an old record number).

// 53-bit string hash (cyrb53).
function hash(s: string): string {
  let h1 = 0xdeadbeef;
  let h2 = 0x41c6ce57;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 2654435761);
    h2 = Math.imul(h2 ^ c, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36);
}

type Index = { ids: string[]; byId: Map<string, number> };

// The rows array of a loaded data file never changes, so the ids are computed once and kept with it.
const cache = new WeakMap<Row[], Index>();

function indexOf(rows: Row[]): Index {
  const hit = cache.get(rows);
  if (hit) return hit;
  const seen = new Map<string, number>();
  const ids: string[] = [];
  const byId = new Map<string, number>();
  rows.forEach((row, i) => {
    const base = "r" + hash(JSON.stringify(row));
    const n = (seen.get(base) ?? 0) + 1;
    seen.set(base, n);
    const id = n === 1 ? base : base + "-" + n;
    ids.push(id);
    byId.set(id, i);
  });
  const made = { ids, byId };
  cache.set(rows, made);
  return made;
}

// The id of every record, in list order.
export function rowIds(rows: Row[]): string[] {
  return indexOf(rows).ids;
}

// The place of a record in the list, or -1 when there is no record with this id.
export function indexOfRow(rows: Row[], id: string): number {
  return indexOf(rows).byId.get(id) ?? -1;
}
'@
$rowidPath = Join-Path $root 'src\lib\rowid.ts'
if (Test-Path -LiteralPath $rowidPath) {
    $cur = Read-File 'src\lib\rowid.ts'
    if ($cur.Text.Contains('cyrb53')) { Write-Host "src\lib\rowid.ts: already there, skipping." }
    else { throw "src\lib\rowid.ts already exists with other content. Nothing was changed." }
} else {
    Add-Plan 'src\lib\rowid.ts' (Norm $ROWID_TS + "`n") $data.Crlf
}

# ---------------------------------------------------------------- 2. src\lib\lite.ts
Patch-File 'src\lib\lite.ts' 'rowIds' @(
    (P @'
import type { Dataset } from "@/lib/types";
'@ @'
import { rowIds } from "@/lib/rowid";
import type { Dataset } from "@/lib/types";
'@ 'import'),
    (P @'
export type Lite = { t: string; p: number | null; im: string };
'@ @'
export type Lite = { id: string; t: string; p: number | null; im: string };
'@ 'type'),
    (P @'
  return ds.rows.map((row) => {
'@ @'
  const ids = rowIds(ds.rows);
  return ds.rows.map((row, k) => {
'@ 'map'),
    (P @'
    return {
      t: (cfg.title ? slot(row, ds.map, cfg.title) : "") || "Untitled",
'@ @'
    return {
      id: ids[k],
      t: (cfg.title ? slot(row, ds.map, cfg.title) : "") || "Untitled",
'@ 'id')
)

# ---------------------------------------------------------------- 3. src\lib\cart.ts
Patch-File 'src\lib\cart.ts' 'ID_OK' @(
    (P @'
export type CartLine = { i: number; qty: number };
'@ @'
export type CartLine = { id: string; qty: number };
'@ 'type'),
    (P @'
const MAX_QTY = 99;
'@ @'
const MAX_QTY = 99;
// Record ids look like r1k3x9a2b or r1k3x9a2b-2 (see lib/rowid.ts). Carts saved by the old version used numbers and are ignored.
const ID_OK = /^r[a-z0-9]{1,20}(-\d{1,4})?$/;
'@ 'const'),
    (P @'
  return list.filter((l) => l && Number.isInteger(l.i) && l.i >= 0 && Number.isInteger(l.qty) && l.qty > 0);
'@ @'
  return list.filter((l) => l && typeof l.id === "string" && ID_OK.test(l.id) && Number.isInteger(l.qty) && l.qty > 0);
'@ 'readCart'),
    (P @'
export function addLine(sub: string, i: number, qty: number): void {
  const lines = readCart(sub);
  const found = lines.find((l) => l.i === i);
  if (found) found.qty = Math.min(MAX_QTY, found.qty + qty);
  else lines.push({ i, qty: Math.min(MAX_QTY, qty) });
  write(sub, lines);
}

export function setQty(sub: string, i: number, qty: number): void {
  const lines = readCart(sub).filter((l) => l.i !== i);
  if (qty > 0) lines.push({ i, qty: Math.min(MAX_QTY, qty) });
  write(sub, lines.sort((a, b) => a.i - b.i));
}
'@ @'
export function addLine(sub: string, id: string, qty: number): void {
  if (!ID_OK.test(id)) return;
  const lines = readCart(sub);
  const found = lines.find((l) => l.id === id);
  if (found) found.qty = Math.min(MAX_QTY, found.qty + qty);
  else lines.push({ id, qty: Math.min(MAX_QTY, qty) });
  write(sub, lines);
}

// qty 0 or less removes the line. The order of the lines stays as it is.
export function setQty(sub: string, id: string, qty: number): void {
  const lines = readCart(sub);
  const next = qty > 0 ? lines.map((l) => (l.id === id ? { ...l, qty: Math.min(MAX_QTY, qty) } : l)) : lines.filter((l) => l.id !== id);
  write(sub, next);
}
'@ 'add/set')
)

# ---------------------------------------------------------------- 4. src\components\AddToCart.tsx
Patch-File 'src\components\AddToCart.tsx' 'id: string' @(
    (P @'
type Props = { sub: string; i: number; label: string; cartHref: string };
'@ @'
type Props = { sub: string; id: string; label: string; cartHref: string };
'@ 'props'),
    (P @'
export default function AddToCart({ sub, i, label, cartHref }: Props) {
'@ @'
export default function AddToCart({ sub, id, label, cartHref }: Props) {
'@ 'signature'),
    (P @'
    addLine(sub, i, qty);
'@ @'
    addLine(sub, id, qty);
'@ 'call')
)

# ---------------------------------------------------------------- 5. src\components\CartView.tsx
Patch-File 'src\components\CartView.tsx' 'byId' @(
    (P @'
import Link from "next/link";
'@ @'
import Link from "next/link";
import { useMemo } from "react";
'@ 'import'),
    (P @'
  const valid = lines.filter((l) => lite[l.i]);
'@ @'
  const byId = useMemo(() => new Map(lite.map((x) => [x.id, x])), [lite]);
  const valid = lines.filter((l) => byId.has(l.id));
'@ 'valid'),
    (P @'
    const p = lite[l.i].p;
'@ @'
    const p = byId.get(l.id)!.p;
'@ 'price'),
    (P @'
          const it = lite[l.i];
'@ @'
          const it = byId.get(l.id)!;
'@ 'item'),
    (P @'
            <div key={l.i} className="card row">
'@ @'
            <div key={l.id} className="card row">
'@ 'key'),
    (P @'
<Link href={"/s/" + sub + "/item/" + l.i}>
'@ @'
<Link href={"/s/" + sub + "/item/" + l.id}>
'@ 'link'),
    (P @'
setQty(sub, l.i, l.qty - 1)
'@ @'
setQty(sub, l.id, l.qty - 1)
'@ 'less'),
    (P @'
setQty(sub, l.i, l.qty + 1)
'@ @'
setQty(sub, l.id, l.qty + 1)
'@ 'more'),
    (P @'
setQty(sub, l.i, 0)
'@ @'
setQty(sub, l.id, 0)
'@ 'remove')
)

# ---------------------------------------------------------------- 6. src\components\FormPage.tsx
Patch-File 'src\components\FormPage.tsx' 'byId' @(
    (P @'
  const items = cart && lite ? lines.filter((l) => lite[l.i]).map((l) => ({ title: lite[l.i].t, qty: l.qty, price: lite[l.i].p })) : [];
'@ @'
  const byId = new Map((lite ?? []).map((x) => [x.id, x]));
  const items =
    cart && lite
      ? lines.flatMap((l) => {
          const it = byId.get(l.id);
          return it ? [{ title: it.t, qty: l.qty, price: it.p }] : [];
        })
      : [];
'@ 'items')
)

# ---------------------------------------------------------------- 7. src\components\ItemList.tsx
Patch-File 'src\components\ItemList.tsx' 'ids: string[]' @(
    (P @'
type Props = { sub: string; layout: Layout; map: Record<string, string>; rows: Row[]; inlineAd?: Ad | null; showSearch?: boolean };
'@ @'
type Props = { sub: string; ids: string[]; layout: Layout; map: Record<string, string>; rows: Row[]; inlineAd?: Ad | null; showSearch?: boolean };
'@ 'props'),
    (P @'
export default function ItemList({ sub, layout, map, rows, inlineAd, showSearch = true }: Props) {
'@ @'
export default function ItemList({ sub, ids, layout, map, rows, inlineAd, showSearch = true }: Props) {
'@ 'signature'),
    (P @'
<Link href={"/s/" + sub + "/item/" + i}>{text(row[c], 60)
'@ @'
<Link href={"/s/" + sub + "/item/" + ids[i]}>{text(row[c], 60)
'@ 'table link'),
    (P @'
<Link key={i} href={"/s/" + sub + "/item/" + i} className=
'@ @'
<Link key={i} href={"/s/" + sub + "/item/" + ids[i]} className=
'@ 'card link')
)

# ---------------------------------------------------------------- 8. src\app\s\[sub]\page.tsx
Patch-File 'src\app\s\[sub]\page.tsx' 'rowIds' @(
    (P @'
import { CFG } from "@/lib/layouts";
'@ @'
import { CFG } from "@/lib/layouts";
import { rowIds } from "@/lib/rowid";
'@ 'import'),
    (P @'
<ItemList sub={shop.sub} layout={dataset.layout}
'@ @'
<ItemList sub={shop.sub} ids={rowIds(dataset.rows)} layout={dataset.layout}
'@ 'ItemList')
)

# ---------------------------------------------------------------- 9. src\app\s\[sub]\item\[i]\page.tsx
Patch-File 'src\app\s\[sub]\item\[i]\page.tsx' 'indexOfRow' @(
    (P @'
import { notFound } from "next/navigation";
'@ @'
import { notFound, redirect } from "next/navigation";
'@ 'import navigation'),
    (P @'
import { CFG } from "@/lib/layouts";
'@ @'
import { CFG } from "@/lib/layouts";
import { indexOfRow, rowIds } from "@/lib/rowid";
'@ 'import rowid'),
    (P @'
  const idx = Number.parseInt(i, 10);
  const row = Number.isInteger(idx) ? dataset.rows[idx] : undefined;
  if (!row) notFound();
'@ @'
  const ids = rowIds(dataset.rows);
  // Old links used the record number (/item/5). They still work: they are sent to the stable address.
  if (/^\d+$/.test(i)) {
    const stable = ids[Number.parseInt(i, 10)];
    if (stable) redirect("/s/" + shop.sub + "/item/" + stable);
    notFound();
  }
  const idx = indexOfRow(dataset.rows, i);
  const row = idx >= 0 ? dataset.rows[idx] : undefined;
  if (!row) notFound();
'@ 'lookup'),
    (P @'
<AddToCart sub={shop.sub} i={idx} label=
'@ @'
<AddToCart sub={shop.sub} id={ids[idx]} label=
'@ 'AddToCart'),
    (P @'
"?item=" + idx}
'@ @'
"?item=" + ids[idx]}
'@ 'form link')
)

# ---------------------------------------------------------------- 10. src\app\s\[sub]\form\[slug]\page.tsx
Patch-File 'src\app\s\[sub]\form\[slug]\page.tsx' 'indexOfRow' @(
    (P @'
import { buildLite } from "@/lib/lite";
'@ @'
import { buildLite } from "@/lib/lite";
import { indexOfRow } from "@/lib/rowid";
'@ 'import'),
    (P @'
  const idx = item === undefined ? NaN : Number.parseInt(item, 10);
  const row = Number.isInteger(idx) ? dataset.rows[idx] : undefined;
'@ @'
  // ?item= is a record id (or an old record number from an earlier link).
  const idx = item === undefined ? -1 : /^\d+$/.test(item) ? Number.parseInt(item, 10) : indexOfRow(dataset.rows, item);
  const row = idx >= 0 ? dataset.rows[idx] : undefined;
'@ 'item param')
)

if ($plan.Count -eq 0) {
    Write-Host "Change 24 is already applied. Nothing to do." -ForegroundColor Green
    exit 0
}

# ---------------------------------------------------------------- phase 2: backup, then write
$stamp = Get-Date -Format 'yyyyMMdd-HHmmss'
$backupRoot = Join-Path $root ('_backup\change24-' + $stamp)

foreach ($p in $plan) {
    $target = Join-Path $root $p.Rel
    if (Test-Path -LiteralPath $target) {
        $dest = Join-Path $backupRoot $p.Rel
        New-Item -ItemType Directory -Force -Path (Split-Path -Parent $dest) | Out-Null
        Copy-Item -LiteralPath $target -Destination $dest -Force
    } else {
        New-Item -ItemType Directory -Force -Path (Split-Path -Parent $target) | Out-Null
    }
    $out = $p.Text
    if ($p.Crlf) { $out = $out -replace "`n", "`r`n" }
    [System.IO.File]::WriteAllText($target, $out, $utf8)
    Write-Host ("  written: " + $p.Rel)
}

Write-Host ""
Write-Host "Change 24 applied: stable record addresses." -ForegroundColor Green
Write-Host ("Backup of the old files: saleproof-client\_backup\change24-" + $stamp)
Write-Host ""
Write-Host "Next (in the saleproof-client folder):"
Write-Host "  1. npm run typecheck"
Write-Host "  2. npm run dev            open a shop and click a record: the address is /s/<shop>/item/r..."
Write-Host "  3. Open an OLD style address /s/<shop>/item/0 : it jumps to the new address"
Write-Host "  4. Add to cart, open the cart, change quantity, remove, then Checkout: all work as before"
Write-Host "     (a cart saved before this change shows as empty once)"