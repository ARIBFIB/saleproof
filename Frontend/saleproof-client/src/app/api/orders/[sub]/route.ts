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
