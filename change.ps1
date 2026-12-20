# change47.ps1 - Orders, step 1 of 3: the shop form really sends the order (saleproof-client)
#
# Today the checkout / enquiry form only saves the order in the visitor's own browser, so the shop owner never gets it.
# This change makes the form send it to the SaleProof API (the Orders API already exists in the backend).
#
# What it does (Frontend\saleproof-client):
#   NEW  src\lib\orderPayload.ts           turns the form into the order the API accepts; checks phone / email / name
#   NEW  src\app\api\orders\[sub]\route.ts this site's own address /api/orders/<shop>: reads titles and PRICES from the
#                                          published data (the visitor sends only item ids + quantity), then calls the API
#   NEW  tests\orderPayload.test.mjs       tests
#   EDIT src\components\FormPage.tsx       sends the order, shows the reference number, hidden bot-trap field, Send button locks
#
# No npm install needed (nothing new is used).
# Before it works on a real server:
#   1. saleproof-client .env : SALEPROOF_API_URL=<address of the API>   (without it the form says "Ordering is not connected yet.")
#   2. Admin > Feature Toggles : "Ordering" must be ON and published (it is OFF by default).
#   3. saleproof-api .env : TRUST_PROXY=<address of the server that runs saleproof-client>, so the API limits each visitor
#      separately. Without it all visitors count as one address (10 orders per minute for everybody together).
#
# No backup is made (as you asked). If a file does not look as expected, NOTHING is changed.
# Run (from Code2 or any folder inside it):  powershell -ExecutionPolicy Bypass -File .\change47.ps1

$ErrorActionPreference = 'Stop'
$utf8 = New-Object System.Text.UTF8Encoding($false)

# ---- find saleproof-client ----
$here = $PSScriptRoot
if (-not $here) { $here = (Get-Location).Path }
$client = $null
foreach ($start in @($here, (Get-Location).Path)) {
    $d = $start
    while ($d -and -not $client) {
        $try = Join-Path $d 'Frontend\saleproof-client'
        if (Test-Path -LiteralPath (Join-Path $try 'package.json')) { $client = $try }
        $d = Split-Path -Parent $d
    }
}
if (-not $client) { Write-Host 'Could not find Frontend\saleproof-client. Run this script from the Code2 folder.' -ForegroundColor Red; exit 1 }
Write-Host ('Client: ' + $client) -ForegroundColor Cyan

function Read-Lf([string]$path) {
    $raw = [IO.File]::ReadAllText($path)
    return @{ text = $raw.Replace("`r`n", "`n"); crlf = $raw.Contains("`r`n") }
}
function Write-Text([string]$path, [string]$text, [bool]$crlf) {
    if ($crlf) { $text = $text.Replace("`n", "`r`n") }
    [IO.File]::WriteAllText($path, $text, $utf8)
}
function Count-Of([string]$text, [string]$part) {
    return $text.Split([string[]]@($part), [StringSplitOptions]::None).Count - 1
}

$formPath = Join-Path $client 'src\components\FormPage.tsx'
if (-not [IO.File]::Exists($formPath)) { Write-Host ('Missing file: ' + $formPath) -ForegroundColor Red; exit 1 }
$F = Read-Lf $formPath
if ($F.text.Contains('sendOrder')) {
    Write-Host 'The form already sends orders (change47 was applied before). Nothing to do.' -ForegroundColor Yellow
    exit 0
}

$edits = New-Object System.Collections.ArrayList
function Add-Edit([string]$name, [string]$old, [string]$new) {
    # The script file may have Windows line endings (CRLF); the files are compared as LF, so make these LF too.
    $old = $old.Replace("`r`n", "`n")
    $new = $new.Replace("`r`n", "`n")
    [void]$edits.Add(@{ name = $name; old = $old; new = $new })
}

$old = @'
import { clearCart, rs, useCart } from "@/lib/cart";
'@
$new = @'
import { clearCart, rs, useCart } from "@/lib/cart";
import { sendOrder } from "@/lib/orderPayload";
'@
Add-Edit 'FormPage: import' $old $new

$old = @'
const KEY = "sp-client-submissions";

export default
'@
$new = @'
export default
'@
Add-Edit 'FormPage: remove demo storage key' $old $new

$old = @'
  const [error, setError] = useState("");
'@
$new = @'
  const [error, setError] = useState("");
  const [sending, setSending] = useState(false);
  const [ref, setRef] = useState("");
  // Bot trap: people never see this field. A bot fills it, and the shop then ignores the request.
  const [trap, setTrap] = useState("");
'@
Add-Edit 'FormPage: state' $old $new

$old = @'
  function submit(ev: React.FormEvent) {
    ev.preventDefault();
    if (cart && items.length === 0) {
      setError("Your cart is empty.");
      return;
    }
    const missing = fields.find((f) => !(values[f] ?? "").trim());
    if (missing) {
      setError("Please fill in: " + missing);
      return;
    }
    try {
      const raw = localStorage.getItem(KEY);
      const list = raw ? (JSON.parse(raw) as unknown[]) : [];
      list.push({ sub, form: slug, about, values, items: cart ? items : undefined, total: cart ? total : undefined, at: new Date().toISOString() });
      localStorage.setItem(KEY, JSON.stringify(list));
    } catch {
      /* storage unavailable: demo only */
    }
    if (cart) clearCart(sub);
    setError("");
    setDone(true);
  }
'@
$new = @'
  async function submit(ev: React.FormEvent) {
    ev.preventDefault();
    if (sending) return;
    // Only the record ids and quantities are sent. The server reads titles and prices from the published data.
    const cartItems = cart ? lines.filter((l) => byId.has(l.id)).map((l) => ({ id: l.id, qty: l.qty })) : [];
    if (cart && cartItems.length === 0) {
      setError("Your cart is empty.");
      return;
    }
    const missing = fields.find((f) => !(values[f] ?? "").trim());
    if (missing) {
      setError("Please fill in: " + missing);
      return;
    }
    setError("");
    setSending(true);
    const r = await sendOrder(sub, { values, about, items: cartItems, website: trap });
    setSending(false);
    if (!r.ok) {
      setError(r.error);
      return;
    }
    if (cart) clearCart(sub);
    setRef(r.ref);
    setDone(true);
  }
'@
Add-Edit 'FormPage: submit' $old $new

$old = @'
        Thank you! Your request was recorded on this device (demo). Once the backend is connected it will go straight to the shop owner.
'@
$new = @'
        Thank you! Your request was sent to the shop.{ref ? " Your reference number is " + ref + "." : ""}
'@
Add-Edit 'FormPage: thank-you text' $old $new

$old = @'
      {error ? <div style={{ color: "#d32f2f", fontSize: 14 }}>{error}</div> : null}
      <button type="submit" className="btn btn-primary">{button}</button>
'@
$new = @'
      <div aria-hidden="true" style={{ position: "absolute", left: "-10000px", width: 1, height: 1, overflow: "hidden" }}>
        <label htmlFor="f-hp">Leave this empty</label>
        <input id="f-hp" name="hp-field" tabIndex={-1} autoComplete="off" value={trap} onChange={(ev) => setTrap(ev.target.value)} />
      </div>
      {error ? <div style={{ color: "#d32f2f", fontSize: 14 }}>{error}</div> : null}
      <button type="submit" className="btn btn-primary" disabled={sending}>{sending ? "Sending..." : button}</button>
'@
Add-Edit 'FormPage: bot trap and button' $old $new

$newFiles = @{}
$newFiles['src\lib\orderPayload.ts'] = @'
import type { Lite } from "@/lib/lite";

// Turns what a visitor typed into the body the SaleProof API accepts (POST /public/shops/:sub/orders).
//
// The visitor only sends the record ids and quantities of the cart. Titles and prices are read from the published data
// on the server, so nobody can change a price by editing the request.

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === "object" && v !== null && !Array.isArray(v);
const clean = (v: unknown, max: number): string => (typeof v === "string" ? v.trim().slice(0, max) : "");

export type OrderForm = { values: Record<string, string>; about: string; items: { id: string; qty: number }[]; website: string };
export type ApiOrder = {
  kind: "order" | "inquiry";
  name: string;
  phone?: string;
  email?: string;
  message?: string;
  items?: { title: string; qty: number; price: number }[];
  website?: string;
};
export type Built = { ok: true; body: ApiOrder } | { ok: false; error: string };

// fields = the labels of the form (for example "Full name", "Phone", "Delivery address").
// name / phone / email are found by their label; every other field goes into the message as "Label: value".
export function buildApiOrder(a: { fields: string[]; cart: boolean; lite: Lite[]; input: unknown }): Built {
  const inp: Obj = isObj(a.input) ? a.input : {};
  const values: Obj = isObj(inp.values) ? inp.values : {};
  let name = "";
  let phone = "";
  let email = "";
  const extra: string[] = [];
  for (const label of a.fields) {
    const v = clean(values[label], 300);
    if (!v) return { ok: false, error: "Please fill in: " + label };
    const l = label.toLowerCase();
    if (!name && l.includes("name")) name = v;
    else if (!phone && (l.includes("phone") || l.includes("mobile"))) phone = v;
    else if (!email && l.includes("email")) email = v;
    else extra.push(label + ": " + v);
  }
  if (!name) name = "Visitor";
  if (name.length < 2) return { ok: false, error: "Enter your name (at least 2 characters)." };
  if (phone && !/^[0-9+()\-\s]{6,30}$/.test(phone)) return { ok: false, error: "Enter a valid phone number." };
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { ok: false, error: "Enter a valid email address." };

  const about = clean(inp.about, 200);
  if (!a.cart && about) extra.unshift("About: " + about);

  let items: ApiOrder["items"];
  if (a.cart) {
    const byId = new Map(a.lite.map((x) => [x.id, x]));
    const merged = new Map<string, number>();
    const raw = Array.isArray(inp.items) ? inp.items.slice(0, 100) : [];
    for (const r of raw) {
      if (!isObj(r) || typeof r.id !== "string" || !byId.has(r.id)) continue;
      const q = Math.floor(Number(r.qty));
      if (!Number.isFinite(q) || q < 1) continue;
      merged.set(r.id, Math.min(999, (merged.get(r.id) ?? 0) + q));
    }
    items = [...merged].slice(0, 50).map(([id, qty]) => {
      const it = byId.get(id) as Lite;
      return { title: it.t.slice(0, 120), qty, price: it.p ?? 0 };
    });
    if (items.length === 0) return { ok: false, error: "Your cart is empty." };
  }

  const body: ApiOrder = { kind: a.cart ? "order" : "inquiry", name: name.slice(0, 80) };
  if (phone) body.phone = phone;
  if (email) body.email = email;
  if (extra.length > 0) body.message = extra.join("\n").slice(0, 1000);
  if (items) body.items = items;
  const website = clean(inp.website, 200);
  if (website) body.website = website;
  return { ok: true, body };
}

export type SendResult = { ok: true; ref: string } | { ok: false; error: string };
type Fetcher = (url: string, init?: RequestInit) => Promise<Response>;

// Browser side: sends the form to this site's own /api/orders/<shop> (never straight to the API, so the API address stays private).
export async function sendOrder(sub: string, form: OrderForm, doFetch: Fetcher = fetch): Promise<SendResult> {
  try {
    const r = await doFetch("/api/orders/" + encodeURIComponent(sub), {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(form),
    });
    const data: unknown = await r.json().catch(() => null);
    if (r.ok && isObj(data) && data.ok === true) return { ok: true, ref: typeof data.ref === "string" ? data.ref : "" };
    const msg = isObj(data) && typeof data.error === "string" && data.error ? data.error : "Could not send your request. Please try again.";
    return { ok: false, error: msg };
  } catch {
    return { ok: false, error: "Could not reach the server. Check your connection and try again." };
  }
}
'@

$newFiles['src\app\api\orders\[sub]\route.ts'] = @'
import { findShop, loadSite } from "@/lib/data";
import { CFG } from "@/lib/layouts";
import { buildLite } from "@/lib/lite";
import { buildApiOrder } from "@/lib/orderPayload";
import { feature } from "@/lib/settings";

// The shop page posts its checkout / enquiry form here. This server then passes it on to the SaleProof API.
// Why not straight from the browser: the page only allows connections to its own address (see next.config.ts),
// the API address can be private, and here the prices are read from the published data instead of trusting the visitor.
export const dynamic = "force-dynamic";

const API = (process.env.SALEPROOF_API_URL ?? "").trim().replace(/\/+$/, "");
const MAX_BODY = 50_000;

const reply = (status: number, body: Record<string, unknown>) => Response.json(body, { status, headers: { "cache-control": "no-store" } });

// The visitor's address, so the API can limit one visitor instead of all visitors together.
// The API believes it only when TRUST_PROXY there lists this server (see saleproof-api .env.example).
function visitorIp(req: Request): string {
  const first = (req.headers.get("x-forwarded-for") ?? "").split(",")[0]?.trim() ?? "";
  return first || (req.headers.get("x-real-ip") ?? "").trim();
}

export async function POST(req: Request, ctx: { params: Promise<{ sub: string }> }) {
  const { sub } = await ctx.params;
  if (!API) return reply(503, { error: "Ordering is not connected yet." });
  if (!/^[A-Za-z0-9-]{3,30}$/.test(sub)) return reply(404, { error: "Shop not found." });
  if (Number(req.headers.get("content-length") ?? 0) > MAX_BODY) return reply(413, { error: "That request is too large." });

  let input: unknown;
  try {
    input = JSON.parse(await req.text());
  } catch {
    return reply(400, { error: "Could not read the request." });
  }

  const found = await findShop(sub);
  if (!found || !found.dataset || found.shop.status !== "live") return reply(404, { error: "Shop not found." });
  const cfg = CFG[found.dataset.layout];
  if (!cfg.form) return reply(404, { error: "This shop has no form." });
  if (cfg.cart && !feature(await loadSite(found.shop.id), "ordering", true)) return reply(404, { error: "Ordering is switched off." });

  const built = buildApiOrder({ fields: cfg.form.fields, cart: cfg.cart ?? false, lite: cfg.cart ? buildLite(found.dataset) : [], input });
  if (!built.ok) return reply(400, { error: built.error });

  const headers: Record<string, string> = { "content-type": "application/json", accept: "application/json" };
  const ip = visitorIp(req);
  if (ip) headers["x-forwarded-for"] = ip;
  try {
    const r = await fetch(API + "/public/shops/" + encodeURIComponent(found.shop.sub) + "/orders", {
      method: "POST",
      headers,
      body: JSON.stringify(built.body),
      signal: AbortSignal.timeout(8000),
      cache: "no-store",
    });
    const data: unknown = await r.json().catch(() => null);
    const obj = typeof data === "object" && data !== null ? (data as Record<string, unknown>) : {};
    if (r.ok) return reply(201, { ok: true, ref: typeof obj.ref === "string" ? obj.ref : "" });
    if (r.status === 429) return reply(429, { error: "Too many requests. Please wait a minute and try again." });
    const msg = typeof obj.error === "string" && obj.error ? obj.error : "Could not send your request. Please try again.";
    return reply(r.status >= 500 ? 502 : 400, { error: msg });
  } catch {
    return reply(502, { error: "The shop could not be reached. Please try again in a moment." });
  }
}
'@

$newFiles['tests\orderPayload.test.mjs'] = @'
import test from "node:test";
import assert from "node:assert/strict";
import { buildApiOrder, sendOrder } from "../src/lib/orderPayload.ts";

const lite = [
  { id: "a1", t: "Tea", p: 100, im: "" },
  { id: "b2", t: "Biscuit", p: 25.5, im: "" },
  { id: "c3", t: "Gift", p: null, im: "" },
];
const checkout = ["Full name", "Phone", "Delivery address"];
const values = { "Full name": " Ali Khan ", Phone: "0300-1234567", "Delivery address": "House 5, Rawalpindi" };

test("an order: name and phone found by label, the rest goes into the message", () => {
  const r = buildApiOrder({ fields: checkout, cart: true, lite, input: { values, about: "", items: [{ id: "a1", qty: 2 }], website: "" } });
  assert.ok(r.ok);
  assert.equal(r.body.kind, "order");
  assert.equal(r.body.name, "Ali Khan");
  assert.equal(r.body.phone, "0300-1234567");
  assert.equal(r.body.message, "Delivery address: House 5, Rawalpindi");
  assert.equal(r.body.website, undefined);
});

test("prices and titles come from the data, never from the visitor", () => {
  const r = buildApiOrder({
    fields: checkout,
    cart: true,
    lite,
    input: { values, items: [{ id: "a1", qty: 2, price: 0, title: "Free" }, { id: "b2", qty: 1 }, { id: "c3", qty: 1 }, { id: "a1", qty: 1 }] },
  });
  assert.ok(r.ok);
  assert.deepEqual(r.body.items, [
    { title: "Tea", qty: 3, price: 100 },
    { title: "Biscuit", qty: 1, price: 25.5 },
    { title: "Gift", qty: 1, price: 0 },
  ]);
});

test("unknown ids, bad quantities and an empty cart are refused", () => {
  const input = (items) => ({ values, items });
  assert.equal(buildApiOrder({ fields: checkout, cart: true, lite, input: input([{ id: "zz", qty: 1 }]) }).ok, false);
  assert.equal(buildApiOrder({ fields: checkout, cart: true, lite, input: input([{ id: "a1", qty: 0 }, { id: "a1", qty: "x" }]) }).ok, false);
  const big = buildApiOrder({ fields: checkout, cart: true, lite, input: input([{ id: "a1", qty: 5000 }]) });
  assert.ok(big.ok);
  assert.equal(big.body.items[0].qty, 999);
  const none = buildApiOrder({ fields: checkout, cart: true, lite, input: input([]) });
  assert.deepEqual(none, { ok: false, error: "Your cart is empty." });
});

test("an enquiry: email by label, the item it is about goes first in the message", () => {
  const r = buildApiOrder({
    fields: ["Full name", "Email", "Message"],
    cart: false,
    lite: [],
    input: { values: { "Full name": "Sana", Email: "sana@x.com", Message: "Is it available?" }, about: "House on Main Road" },
  });
  assert.ok(r.ok);
  assert.equal(r.body.kind, "inquiry");
  assert.equal(r.body.email, "sana@x.com");
  assert.equal(r.body.message, "About: House on Main Road\nMessage: Is it available?");
  assert.equal(r.body.items, undefined);
});

test("missing or bad fields give a clear message", () => {
  const base = { fields: checkout, cart: false, lite: [] };
  assert.deepEqual(buildApiOrder({ ...base, input: { values: { ...values, Phone: "" } } }), { ok: false, error: "Please fill in: Phone" });
  assert.deepEqual(buildApiOrder({ ...base, input: { values: { ...values, Phone: "abc" } } }), { ok: false, error: "Enter a valid phone number." });
  assert.equal(buildApiOrder({ ...base, input: { values: { ...values, "Full name": "A" } } }).ok, false);
  assert.equal(buildApiOrder({ ...base, input: "nonsense" }).ok, false);
  assert.equal(buildApiOrder({ fields: ["Full name", "Email"], cart: false, lite: [], input: { values: { "Full name": "Ali", Email: "nope" } } }).ok, false);
});

test("the message is cut at 1000 characters and the bot trap field is passed on", () => {
  const long = "x".repeat(300);
  const r = buildApiOrder({
    fields: ["Full name", "Phone", "A", "B", "C", "D", "E"],
    cart: false,
    lite: [],
    input: { values: { "Full name": "Ali", Phone: "0300123456", A: long, B: long, C: long, D: long, E: long }, website: "http://spam" },
  });
  assert.ok(r.ok);
  assert.equal(r.body.message.length, 1000);
  assert.equal(r.body.website, "http://spam");
});

test("sendOrder: ok, error from the server, and no connection", async () => {
  const form = { values: {}, about: "", items: [], website: "" };
  const json = (status, body) => async () => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
  assert.deepEqual(await sendOrder("shop1", form, json(201, { ok: true, ref: "SP-000123" })), { ok: true, ref: "SP-000123" });
  assert.deepEqual(await sendOrder("shop1", form, json(400, { error: "Enter a valid phone number." })), { ok: false, error: "Enter a valid phone number." });
  const bad = await sendOrder("shop1", form, async () => new Response("<html>", { status: 502 }));
  assert.equal(bad.ok, false);
  const down = await sendOrder("shop1", form, async () => {
    throw new Error("offline");
  });
  assert.equal(down.ok, false);
  let seen = "";
  await sendOrder("my shop", form, async (url) => {
    seen = url;
    return new Response("{}", { status: 400 });
  });
  assert.equal(seen, "/api/orders/my%20shop");
});
'@

# ---- check every anchor first: each must be found exactly once, otherwise nothing is written ----
$text = $F.text
foreach ($e in $edits) {
    $n = Count-Of $text $e.old
    if ($n -ne 1) {
        Write-Host ('Cannot apply "' + $e.name + '": expected text found ' + $n + ' times (needs exactly 1). NOTHING was changed.') -ForegroundColor Red
        Write-Host 'Your FormPage.tsx differs from the repo version. Send me that file and I will adjust the patch.' -ForegroundColor Red
        exit 1
    }
    $text = $text.Replace($e.old, $e.new)
}

# ---- write ----
Write-Text $formPath $text $F.crlf
Write-Host 'Updated: src\components\FormPage.tsx' -ForegroundColor Green

foreach ($rel in $newFiles.Keys) {
    $full = Join-Path $client $rel
    [IO.Directory]::CreateDirectory([IO.Path]::GetDirectoryName($full)) | Out-Null
    if ([IO.File]::Exists($full)) {
        Write-Host ('Already exists, left as it is: ' + $rel) -ForegroundColor Yellow
        continue
    }
    $content = $newFiles[$rel].Replace("`r`n", "`n").TrimEnd("`n") + "`n"
    Write-Text $full $content $F.crlf
    Write-Host ('Created: ' + $rel) -ForegroundColor Green
}

Write-Host ''
Write-Host 'Done. Now check it (from Frontend\saleproof-client):' -ForegroundColor Cyan
Write-Host '  npm run typecheck'
Write-Host '  npm test'
Write-Host 'To try it: set SALEPROOF_API_URL in .env, turn "Ordering" ON in Feature Toggles and publish, then place an order on a shop.'