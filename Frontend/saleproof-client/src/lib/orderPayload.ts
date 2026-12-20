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
