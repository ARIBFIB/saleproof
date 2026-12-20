# change2.ps1 - saleproof-admin: smarter column matching for Data Manager (autoMap). No backups are created.
# What it fixes: names like product_name / productName / "Product Name" match the same way, short hints
# no longer match inside other words (nearby != author), phone / email / date columns are found from the values,
# and "town" / "district" count as city / location. Adds tests\datasetsMatch.test.mjs.
# Run from the Code2 folder or the repo root:  .\change2.ps1
$ErrorActionPreference = "Stop"

$roots = @($PSScriptRoot, (Get-Location).Path)
$admin = $null
foreach ($r in $roots) {
  foreach ($rel in @("Frontend\saleproof-admin", "saleproof\Frontend\saleproof-admin", ".")) {
    $c = Join-Path $r $rel
    if (Test-Path (Join-Path $c "src\lib\datasets.ts")) { $admin = (Resolve-Path $c).Path; break }
  }
  if ($admin) { break }
}
if (-not $admin) { throw "Frontend\saleproof-admin not found. Run this script from the Code2 folder or the repo root." }
Write-Host "saleproof-admin: $admin"

function Write-Utf8($p, $t) { [System.IO.File]::WriteAllText($p, $t, (New-Object System.Text.UTF8Encoding($false))) }

$newAutoMap = @'
// Column names are split into words (Product_Name, productName and "Product Name" all become "product name"),
// so a short hint such as "by" only matches a whole word and never the inside of "nearby".
function words(s: string): string[] {
  return s
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean);
}

type Cand = { key: string; norm: string; joined: string; padded: string };

function hintHits(c: Cand, hint: string, pass: 1 | 2 | 3): boolean {
  const h = words(hint).join(" ");
  if (!h) return false;
  if (pass === 1) return c.norm === h;
  if (pass === 2) return c.padded.includes(" " + h + " ");
  const flat = h.replace(/ /g, "");
  return flat.length >= 4 && c.joined.includes(flat);
}

// Slots that can also be found by looking at the values, when no column name matches.
const SLOT_BY_TYPE: Record<string, FieldType> = { image: "image", phone: "phone", email: "email", date: "date" };

export function autoMap(layout: Layout, fields: FieldInfo[]): Record<string, string> {
  const map: Record<string, string> = {};
  const used = new Set<string>();
  const cands: Cand[] = fields.map((f) => {
    const w = words(f.key);
    return { key: f.key, norm: w.join(" "), joined: w.join(""), padded: " " + w.join(" ") + " " };
  });
  for (const slot of LAYOUTS[layout].slots) {
    let hit = "";
    for (const pass of [1, 2, 3] as const) {
      for (const h of slot.hints) {
        const c = cands.find((x) => !used.has(x.key) && hintHits(x, h, pass));
        if (c) {
          hit = c.key;
          break;
        }
      }
      if (hit) break;
    }
    const wanted = SLOT_BY_TYPE[slot.key];
    if (!hit && wanted) {
      const f = fields.find((x) => x.type === wanted && !used.has(x.key));
      if (f) hit = f.key;
    }
    if (hit) used.add(hit);
    map[slot.key] = hit;
  }
  return map;
}
'@

$testText = @'
import test from "node:test";
import assert from "node:assert/strict";
import { analyze, autoMap, suggestLayout } from "../src/lib/datasets.ts";

const run = (rows) => {
  const fields = analyze(rows);
  const layout = suggestLayout(fields);
  return { layout, map: autoMap(layout, fields) };
};

test("a short hint matches a whole word only (nearby is not an author)", () => {
  const { map } = run([{ title: "Post", excerpt: "Text", nearby: "x", baby: "y" }]);
  assert.equal(map.author, "");
});

test("snake_case, camelCase and spaced names match the same way", () => {
  const a = run([{ product_name: "A", unit_price: 5, product_image: "https://a.com/x.png", in_stock: 4, Category: "c" }]);
  const b = run([{ productName: "A", unitPrice: 5, imageUrl: "https://a.com/x.png", stockQty: 4 }]);
  assert.equal(a.layout, "store");
  assert.deepEqual([a.map.name, a.map.price, a.map.image, a.map.stock], ["product_name", "unit_price", "product_image", "in_stock"]);
  assert.equal(b.layout, "store");
  assert.deepEqual([b.map.name, b.map.price, b.map.image, b.map.stock], ["productName", "unitPrice", "imageUrl", "stockQty"]);
});

test("Roman Urdu headers still match", () => {
  const { layout, map } = run([{ naam: "A", qeemat: 5, tasveer: "", category: "c", stock: 3, shehar: "Lahore" }]);
  assert.equal(layout, "store");
  assert.deepEqual([map.name, map.price, map.image], ["naam", "qeemat", "tasveer"]);
});

test("phone is found from the values when the column name says nothing", () => {
  const { layout, map } = run([{ "Full Name": "Ali", "Contact No": "0300 1234567", "E-mail": "a@b.com", Town: "Lahore" }]);
  assert.equal(layout, "contacts");
  assert.equal(map.name, "Full Name");
  assert.equal(map.phone, "Contact No");
  assert.equal(map.email, "E-mail");
  assert.equal(map.city, "Town");
});

test("existing simple cases are unchanged", () => {
  const jobs = run([{ "Job Title": "Dev", Employer: "X", Salary: "50k", "Job Type": "Full time", City: "Lahore" }]);
  assert.equal(jobs.layout, "jobs");
  assert.equal(jobs.map.company, "Employer");
  const docs = run([{ Name: "Dr A", Speciality: "ENT", Phone: "0300 1234567", City: "Lahore", Rating: 4.5 }]);
  assert.equal(docs.layout, "services");
  assert.equal(docs.map.category, "Speciality");
});
'@

# ---- 1. src\lib\datasets.ts ----
$file = Join-Path $admin "src\lib\datasets.ts"
$raw  = [System.IO.File]::ReadAllText($file)
$crlf = $raw.Contains("`r`n")
$text = $raw -replace "`r`n", "`n"

if ($text.Contains("function hintHits")) {
  Write-Host "datasets.ts: already patched, skipped."
} else {
  $rx = [regex]::new('(?s)export function autoMap\(.*?\n\}\n\n(?=export function suggestLayout)')
  $m = $rx.Match($text)
  if (-not $m.Success) { throw "autoMap() not found in datasets.ts. Nothing was changed." }
  $cityOld = '  city: ["shehar", "sheher"'
  $locOld  = '  location: ["maqam", "jagah"'
  if (-not $text.Contains($cityOld) -or -not $text.Contains($locOld)) { throw "EXTRA_HINTS is different from what this patch expects. Nothing was changed." }
  $text = $text.Substring(0, $m.Index) + ($newAutoMap -replace "`r`n", "`n") + $text.Substring($m.Index + $m.Length)
  $text = $text.Replace($cityOld, '  city: ["town", "district", "shehar", "sheher"').Replace($locOld, '  location: ["town", "district", "maqam", "jagah"')
  if ($crlf) { $text = $text -replace "`n", "`r`n" }
  Write-Utf8 $file $text
  Write-Host "datasets.ts: autoMap updated."
}

# ---- 2. tests\datasetsMatch.test.mjs ----
$testDir = Join-Path $admin "tests"
if (-not (Test-Path $testDir)) { New-Item -ItemType Directory -Path $testDir | Out-Null }
Write-Utf8 (Join-Path $testDir "datasetsMatch.test.mjs") (($testText -replace "`r`n", "`n"))
Write-Host "tests\datasetsMatch.test.mjs written."

# ---- 3. check ----
Push-Location $admin
try {
  node --test tests/datasetsMatch.test.mjs
  if ($LASTEXITCODE -ne 0) { throw "New tests failed." }
  if (Test-Path "node_modules") {
    npm run typecheck
    if ($LASTEXITCODE -ne 0) { throw "Typecheck failed." }
  } else {
    Write-Host "node_modules not found: run 'npm install' once, then 'npm run typecheck'."
  }
} finally { Pop-Location }

Write-Host ""
Write-Host "Done. Upload a CSV / JSON in Data Manager to see the better auto-match."