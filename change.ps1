# change5.ps1 - saleproof-admin: "Custom design" builder in Data Manager (module 3 of 3: admin).
# Upload any CSV / JSON, choose Custom design, pick the column for each place (title, 3 lines, 2 tags, price, image,
# phone), choose grid / list / table and a button text, and see it in the live preview. Saved through the API (change3),
# shown on the client site (change4). Other formats are unchanged. Adds tests\customBuilder.test.mjs.
# No backups are created. Run from the Code2 folder or the repo root:  .\change5.ps1
$ErrorActionPreference = "Stop"

$root = $null
foreach ($r in @($PSScriptRoot, (Get-Location).Path)) {
  foreach ($rel in @("Frontend\saleproof-admin", "saleproof\Frontend\saleproof-admin", ".")) {
    $c = Join-Path $r $rel
    if (Test-Path -LiteralPath (Join-Path $c "src\lib\datasets.ts")) { $root = (Resolve-Path $c).Path; break }
  }
  if ($root) { break }
}
if (-not $root) { throw "Frontend\saleproof-admin not found. Run this script from the Code2 folder or the repo root." }
Write-Host "project: $root"

function Write-Utf8($p, $t) { [System.IO.File]::WriteAllText($p, $t, (New-Object System.Text.UTF8Encoding($false))) }
function LF($s) { $s -replace "`r`n", "`n" }

# Edits are worked out for every file first and written only at the end, so a mismatch changes nothing.
$pending = [ordered]@{}
function Edit-File($rel, $pairs) {
  if ($pairs[0] -is [string]) { $pairs = , $pairs }   # a single pair arrives flattened
  $path = Join-Path $root $rel
  if (-not (Test-Path -LiteralPath $path)) { throw "$rel not found. Nothing was changed." }
  $raw = [System.IO.File]::ReadAllText($path)
  $crlf = $raw.Contains("`r`n")
  $text = LF $raw
  foreach ($pr in $pairs) {
    $old = LF $pr[0]
    $n = ([regex]::Matches($text, [regex]::Escape($old))).Count
    if ($n -ne 1) { throw "$rel is different from what this patch expects (found $n times: '" + $old.Split("`n")[0] + "'). Nothing was changed." }
    $text = $text.Replace($old, (LF $pr[1]))
  }
  if ($crlf) { $text = $text -replace "`n", "`r`n" }
  $pending[$path] = $text
}

# Already applied? Then stop quietly.
$marker = [System.IO.File]::ReadAllText((Join-Path $root "src\lib\dataApi.ts"))
if ($marker.Contains("cleanOptions")) { Write-Host "Already applied, nothing to do."; return }

$o1 = @'
| "gallery" | "table";
'@
$n1 = @'
| "gallery" | "custom" | "table";
'@
$o2 = @'
"courses", "gallery", "table"];
'@
$n2 = @'
"courses", "gallery", "custom", "table"];
'@
$o3 = @'
  table: {
    label: "Data table",
'@
$n3 = @'
  custom: {
    label: "Custom design",
    desc: "Your own design: pick the column for each place, and grid, list or table.",
    slots: [
      { key: "title", label: "Title", hints: ["title", "name", "label", "heading"] },
      { key: "line1", label: "Line 1", hints: ["description", "desc", "subtitle", "summary", "category"] },
      { key: "line2", label: "Line 2", hints: ["city", "location", "address", "area"] },
      { key: "line3", label: "Line 3", hints: ["date", "email", "company", "author"] },
      { key: "chip1", label: "Tag 1", hints: ["status", "type", "tag", "brand", "level"] },
      { key: "chip2", label: "Tag 2", hints: ["stock", "rating", "size", "duration"] },
      { key: "price", label: "Price", hints: ["price", "cost", "rate", "amount", "fee"] },
      { key: "image", label: "Image", hints: ["image", "img", "photo", "thumbnail", "picture"] },
      { key: "phone", label: "Phone (Call button)", hints: ["phone", "mobile", "number", "cell", "tel"] },
    ],
  },
  table: {
    label: "Data table",
'@
$o4 = @'
    if (l === "table") continue;
'@
$n4 = @'
    if (l === "table" || l === "custom") continue;
'@
$o5 = @'
export type DatasetMap = Record<string, string>;
'@
$n5 = @'
export type DatasetMap = Record<string, string>;

// How a "custom" data set looks on the client site. The other formats have a fixed look.
export type DatasetView = "grid" | "list" | "table";
export type DatasetOptions = { view: DatasetView; button?: string };
export const DEFAULT_OPTIONS: DatasetOptions = { view: "list" };

// What is sent to the server: an unknown view becomes a list, a button text of only spaces is dropped, 30 letters at most.
export function cleanOptions(o: DatasetOptions | null | undefined): DatasetOptions {
  const view: DatasetView = o && (o.view === "grid" || o.view === "table") ? o.view : "list";
  const button = (o?.button ?? "").trim().slice(0, 30);
  return button ? { view, button } : { view };
}

export const sameOptions = (a: DatasetOptions | null | undefined, b: DatasetOptions | null | undefined): boolean =>
  JSON.stringify(cleanOptions(a)) === JSON.stringify(cleanOptions(b));
'@
$o6 = @'
  map: DatasetMap;
  fields: number;
  records: number;
'@
$n6 = @'
  map: DatasetMap;
  options?: DatasetOptions | null;
  fields: number;
  records: number;
'@
$o7 = @'
export function createBody<R>(f: { name: string; layout: string; map: DatasetMap; rows: R[] }): { name: string; layout: string; map: DatasetMap; rows: R[] } {
  return { name: f.name.trim(), layout: f.layout, map: cleanMap(f.map), rows: f.rows };
}
'@
$n7 = @'
export function createBody<R>(f: { name: string; layout: string; map: DatasetMap; rows: R[]; options?: DatasetOptions | null }): {
  name: string;
  layout: string;
  map: DatasetMap;
  rows: R[];
  options?: DatasetOptions;
} {
  const body = { name: f.name.trim(), layout: f.layout, map: cleanMap(f.map), rows: f.rows };
  return f.layout === "custom" ? { ...body, options: cleanOptions(f.options) } : body;
}
'@
$o8 = @'
export function patchBody(
  base: { name: string; layout: string; map: DatasetMap },
  next: { name: string; layout: string; map: DatasetMap },
): { name?: string; layout?: string; map?: DatasetMap } {
  const out: { name?: string; layout?: string; map?: DatasetMap } = {};
'@
$n8 = @'
type Look = { name: string; layout: string; map: DatasetMap; options?: DatasetOptions | null };
export function patchBody(base: Look, next: Look): { name?: string; layout?: string; map?: DatasetMap; options?: DatasetOptions } {
  const out: { name?: string; layout?: string; map?: DatasetMap; options?: DatasetOptions } = {};
'@
$o9 = @'
  } else if (!sameMap(next.map, base.map)) {
    out.map = cleanMap(next.map);
  }
  return out;
'@
$n9 = @'
  } else if (!sameMap(next.map, base.map)) {
    out.map = cleanMap(next.map);
  }
  // Options belong to the "custom" format: sent when the format is entered or its options changed.
  if (next.layout === "custom" && (next.layout !== base.layout || !sameOptions(base.options, next.options))) out.options = cleanOptions(next.options);
  return out;
'@
$o10 = @'
  table: [{ name: "Data table", kind: "list" }],
};
'@
$n10 = @'
  custom: [
    { name: "Items", kind: "list" },
    { name: "Item page", kind: "detail" },
  ],
  table: [{ name: "Data table", kind: "list" }],
};
'@
$o11 = @'
import { show, type FieldInfo, type Layout, type Row } from "@/lib/datasets";
'@
$n11 = @'
import { show, type FieldInfo, type Layout, type Row } from "@/lib/datasets";
import type { DatasetOptions } from "@/lib/dataApi";
'@
$o12 = @'
type Props = { layout: Layout; map: Record<string, string>; rows: Row[]; fields: FieldInfo[] };
'@
$n12 = @'
type Props = { layout: Layout; map: Record<string, string>; rows: Row[]; fields: FieldInfo[]; options?: DatasetOptions };
'@
$o13 = @'
export default function DatasetPreview({ layout, map, rows, fields }: Props) {
  const list = rows.slice(0, 6);

  if (layout === "table") {
'@
$n13 = @'
export default function DatasetPreview({ layout, map, rows, fields, options }: Props) {
  const list = rows.slice(0, 6);
  // A custom data set set to "table" is drawn like the table format.
  const asTable = layout === "table" || (layout === "custom" && options?.view === "table");

  if (asTable) {
'@
$o14 = @'
  if (layout === "cards") {
'@
$n14 = @'
  if (layout === "custom") {
    const grid = options?.view === "grid";
    return (
      <div className={grid ? "dv-grid" : "dv-list"}>
        {list.map((r, i) => {
          const lines = ["line1", "line2", "line3"].map((s) => pick(r, map, s)).filter(Boolean);
          const chips = ["chip1", "chip2"].map((s) => pick(r, map, s)).filter(Boolean);
          const price = pick(r, map, "price");
          const head = (
            <>
              <strong>{pick(r, map, "title") || "Untitled"}</strong>
              {lines.map((l, k) => (
                <span key={k} className="muted">
                  {l}
                </span>
              ))}
              {chips.length > 0 ? (
                <div className="dv-chips">
                  {chips.map((c, k) => (
                    <span key={k} className="badge badge-review">
                      {c}
                    </span>
                  ))}
                </div>
              ) : null}
            </>
          );
          return grid ? (
            <div key={i} className="dv-card">
              {map.image ? <Pic src={pick(r, map, "image")} /> : null}
              {head}
              {price ? <span className="dv-price">{money(price)}</span> : null}
            </div>
          ) : (
            <div key={i} className="dv-job">
              {map.image ? (
                <div className="dv-thumb">
                  <Pic src={pick(r, map, "image")} />
                </div>
              ) : null}
              <div className="dv-body">{head}</div>
              {price ? <span className="dv-price">{money(price)}</span> : null}
            </div>
          );
        })}
      </div>
    );
  }

  if (layout === "cards") {
'@
$o15 = @'
import { PAGE_DEFS, type PageDef } from "@/lib/assign";
'@
$n15 = @'
import { PAGE_DEFS, type PageDef } from "@/lib/assign";
import type { DatasetOptions } from "@/lib/dataApi";
'@
$o16 = @'
type Props = { layout: Layout; map: Record<string, string>; rows: Row[]; fields: FieldInfo[] };
'@
$n16 = @'
type Props = { layout: Layout; map: Record<string, string>; rows: Row[]; fields: FieldInfo[]; options?: DatasetOptions };
'@
$o17 = @'
export default function SitePreview({ layout, map, rows, fields }: Props) {
'@
$n17 = @'
export default function SitePreview({ layout, map, rows, fields, options }: Props) {
'@
$o18 = @'
<DatasetPreview layout={layout} map={map} rows={rows} fields={fields} />
'@
$n18 = @'
<DatasetPreview layout={layout} map={map} rows={rows} fields={fields} options={options} />
'@
$o19 = @'
<Detail page={page} layout={layout}
'@
$n19 = @'
<Detail page={layout === "custom" ? { ...page, button: options?.button || (map.phone ? "Call" : undefined) } : page} layout={layout}
'@
$o20 = @'
{LAYOUT_ORDER.map((l) => (
'@
$n20 = @'
{LAYOUT_ORDER.filter((l) => l !== "custom").map((l) => (
'@
$o21 = @'
  DATASETS_PATH,
  createBody,
'@
$n21 = @'
  DATASETS_PATH,
  DEFAULT_OPTIONS,
  createBody,
'@
$o22 = @'
  type DatasetRow,
  type DatasetStatus,
} from "@/lib/dataApi";
'@
$n22 = @'
  type DatasetOptions,
  type DatasetRow,
  type DatasetStatus,
} from "@/lib/dataApi";
'@
$o23 = @'
  base: { name: string; layout: string; map: Record<string, string> } | null;
'@
$n23 = @'
  base: { name: string; layout: string; map: Record<string, string>; options: DatasetOptions | null } | null;
'@
$o24 = @'
  const [map, setMap] = useState<Record<string, string>>({});

'@
$n24 = @'
  const [map, setMap] = useState<Record<string, string>>({});
  const [options, setOptions] = useState<DatasetOptions>(DEFAULT_OPTIONS);

'@
$o25 = @'
    setMap(autoMap(suggested, fields));

'@
$n25 = @'
    setMap(autoMap(suggested, fields));
    setOptions(DEFAULT_OPTIONS);

'@
$o26 = @'
base: { name: full.name, layout: full.layout, map: full.map },
'@
$n26 = @'
base: { name: full.name, layout: full.layout, map: full.map, options: full.options ?? null },
'@
$o27 = @'
      setLayout(full.layout as Layout);
      setMap(full.map);

'@
$n27 = @'
      setLayout(full.layout as Layout);
      setMap(full.map);
      setOptions(full.options ?? DEFAULT_OPTIONS);

'@
$o28 = @'
const body = createBody({ name, layout, map, rows: work.rows });
'@
$n28 = @'
const body = createBody({ name, layout, map, rows: work.rows, options });
'@
$o29 = @'
const body = patchBody(work.base, { name, layout, map });
'@
$n29 = @'
const body = patchBody(work.base, { name, layout, map, options });
'@
$o30 = @'
            <div className="card">
              <div className="card-head">
                <h3>Live preview</h3>
'@
$n30 = @'
            {layout === "custom" ? (
              <div className="card">
                <div className="card-head">
                  <h3>How it looks</h3>
                  <span className="muted">Custom design: the columns you picked above are shown like this</span>
                </div>
                <div className="map-grid">
                  <div className="field">
                    <label htmlFor="opt-view">List style</label>
                    <select
                      id="opt-view"
                      className="select-input"
                      value={options.view}
                      disabled={locked}
                      onChange={(ev) => setOptions((o) => ({ ...o, view: ev.target.value as DatasetOptions["view"] }))}
                    >
                      <option value="list">List (one row per record)</option>
                      <option value="grid">Grid of cards</option>
                      <option value="table">Table (first 6 fields)</option>
                    </select>
                  </div>
                  <div className="field">
                    <label htmlFor="opt-button">Button text (optional)</label>
                    <input
                      id="opt-button"
                      value={options.button ?? ""}
                      maxLength={30}
                      disabled={locked}
                      placeholder="Call now"
                      onChange={(ev) => setOptions((o) => ({ ...o, button: ev.target.value }))}
                    />
                  </div>
                </div>
                <p className="muted" style={{ marginBottom: 0 }}>
                  The button shows on the record page when a Phone column is picked.
                </p>
              </div>
            ) : null}

            <div className="card">
              <div className="card-head">
                <h3>Live preview</h3>
'@
$o31 = @'
<SitePreview layout={layout} map={map} rows={work.rows} fields={work.fields} />
'@
$n31 = @'
<SitePreview layout={layout} map={map} rows={work.rows} fields={work.fields} options={options} />
'@
$f0 = @'
import test from "node:test";
import assert from "node:assert/strict";
import { DEFAULT_OPTIONS, cleanOptions, createBody, patchBody, sameOptions } from "../src/lib/dataApi.ts";
import { LAYOUTS, LAYOUT_ORDER, analyze, autoMap, suggestLayout } from "../src/lib/datasets.ts";

test("createBody sends options for the custom format only", () => {
  const rows = [{ a: 1 }];
  assert.deepEqual(createBody({ name: " Docs ", layout: "custom", map: { title: "a", price: "" }, rows, options: { view: "grid", button: "  Book  " } }), {
    name: "Docs",
    layout: "custom",
    map: { title: "a" },
    rows,
    options: { view: "grid", button: "Book" },
  });
  assert.deepEqual(createBody({ name: "Docs", layout: "custom", map: {}, rows }).options, { view: "list" });
  assert.equal("options" in createBody({ name: "Docs", layout: "store", map: {}, rows, options: { view: "grid" } }), false);
});

test("cleanOptions: unknown view is a list, blank or long button text is cut", () => {
  assert.deepEqual(cleanOptions({ view: "carousel", button: "   " }), { view: "list" });
  assert.equal(cleanOptions({ view: "table", button: "x".repeat(50) }).button.length, 30);
  assert.deepEqual(cleanOptions(null), DEFAULT_OPTIONS);
  assert.equal(sameOptions({ view: "list" }, { view: "list", button: " " }), true);
  assert.equal(sameOptions({ view: "list" }, { view: "grid" }), false);
});

test("patchBody: options travel when custom is entered or changed, never for other formats", () => {
  const custom = { name: "D", layout: "custom", map: { title: "a" }, options: { view: "list" } };
  assert.deepEqual(patchBody(custom, { ...custom }), {});
  assert.deepEqual(patchBody(custom, { ...custom, options: { view: "grid" } }), { options: { view: "grid" } });
  assert.deepEqual(patchBody(custom, { ...custom, options: { view: "list", button: "Call" } }), { options: { view: "list", button: "Call" } });
  const store = { name: "D", layout: "store", map: { name: "a" } };
  assert.deepEqual(patchBody(store, { name: "D", layout: "custom", map: { title: "a" } }), { layout: "custom", map: { title: "a" }, options: { view: "list" } });
  assert.deepEqual(patchBody(custom, { name: "D", layout: "store", map: { name: "a" }, options: { view: "grid" } }), { layout: "store", map: { name: "a" } });
});

test("custom format is registered before table and is never suggested on its own", () => {
  assert.ok(LAYOUT_ORDER.indexOf("custom") > 0 && LAYOUT_ORDER.indexOf("custom") < LAYOUT_ORDER.indexOf("table"));
  assert.deepEqual(LAYOUTS.custom.slots.map((s) => s.key), ["title", "line1", "line2", "line3", "chip1", "chip2", "price", "image", "phone"]);
  const rows = [{ name: "Dr Ali", description: "ENT", city: "Lahore", status: "open", price: 1500, image: "https://a.com/x.png", phone: "0300 1234567" }];
  assert.notEqual(suggestLayout(analyze(rows)), "custom");
  const map = autoMap("custom", analyze(rows));
  assert.deepEqual([map.title, map.line1, map.line2, map.chip1, map.price, map.image, map.phone], ["name", "description", "city", "status", "price", "image", "phone"]);
});

'@

# ---- apply ----
Edit-File "src\lib\datasets.ts" @(
  @($o1, $n1),
  @($o2, $n2),
  @($o3, $n3),
  @($o4, $n4)
)
Edit-File "src\lib\dataApi.ts" @(
  @($o5, $n5),
  @($o6, $n6),
  @($o7, $n7),
  @($o8, $n8),
  @($o9, $n9)
)
Edit-File "src\lib\assign.ts" @(
  @($o10, $n10)
)
Edit-File "src\components\DatasetPreview.tsx" @(
  @($o11, $n11),
  @($o12, $n12),
  @($o13, $n13),
  @($o14, $n14)
)
Edit-File "src\components\SitePreview.tsx" @(
  @($o15, $n15),
  @($o16, $n16),
  @($o17, $n17),
  @($o18, $n18),
  @($o19, $n19)
)
Edit-File "src\components\DataManager.tsx" @(
  @($o20, $n20)
)
Edit-File "src\components\DataManagerApi.tsx" @(
  @($o21, $n21),
  @($o22, $n22),
  @($o23, $n23),
  @($o24, $n24),
  @($o25, $n25),
  @($o26, $n26),
  @($o27, $n27),
  @($o28, $n28),
  @($o29, $n29),
  @($o30, $n30),
  @($o31, $n31)
)

foreach ($k in $pending.Keys) { Write-Utf8 $k $pending[$k]; Write-Host ("updated " + $k.Substring($root.Length + 1)) }

$tp = Join-Path $root "tests\customBuilder.test.mjs"
$td = Split-Path $tp
if (-not (Test-Path -LiteralPath $td)) { New-Item -ItemType Directory -Path $td | Out-Null }
Write-Utf8 $tp (LF $f0)
Write-Host "tests\customBuilder.test.mjs written."

Push-Location $root
try {
  npm run typecheck
  if ($LASTEXITCODE -ne 0) { throw "Failed: npm run typecheck" }
  node --test
  if ($LASTEXITCODE -ne 0) { throw "Failed: node --test" }
} finally { Pop-Location }

Write-Host ""
Write-Host "Done. Restart the admin (npm run dev), open Data Manager, upload a file and choose Custom design."