import type { DownloadItem } from "@/lib/types";

// Published downloads from the SaleProof API (GET /public/downloads).
// The API already hides items that are not published or switched off, and returns nothing when the Downloads page is
// switched off in Feature Toggles. A file item has a url like /public/downloads/<id>/file (served by the API itself);
// a link item has its own web address.
//   base       - where the server reaches the API (SALEPROOF_API_URL)
//   publicBase - where a visitor's browser reaches the API (SALEPROOF_PUBLIC_API_URL, same as base when not set)

type Fetcher = (url: string, init?: RequestInit) => Promise<Response>;

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const str = (v: unknown): string => (typeof v === "string" ? v : "");
const FILE_PREFIX = "/public/downloads/";

export function toDownloads(body: unknown, publicBase: string): DownloadItem[] {
  const list = isObj(body) && Array.isArray(body.items) ? body.items : [];
  const out: DownloadItem[] = [];
  for (const d of list) {
    if (!isObj(d) || !str(d.id) || !str(d.title)) continue;
    const url = str(d.url);
    const isFile = url.startsWith(FILE_PREFIX);
    const href = isFile ? publicBase + url : url;
    if (!/^https?:\/\/\S+$/i.test(href)) continue;
    out.push({
      id: str(d.id),
      title: str(d.title),
      desc: str(d.desc),
      version: str(d.version),
      platform: str(d.platform),
      size: typeof d.size === "number" && Number.isFinite(d.size) ? d.size : 0,
      fileName: "",
      href,
      external: !isFile,
    });
  }
  return out;
}

// null when the API cannot be reached or answers with an error (the caller then keeps the exported file).
export async function fetchPublicDownloads(
  base: string,
  publicBase: string = base,
  doFetch: Fetcher = fetch,
  timeoutMs = 4000,
): Promise<DownloadItem[] | null> {
  try {
    const r = await doFetch(base + "/public/downloads", {
      headers: { accept: "application/json" },
      signal: AbortSignal.timeout(timeoutMs),
      next: { revalidate: 30 },
    } as RequestInit);
    if (!r.ok) return null;
    const body: unknown = await r.json();
    if (!isObj(body)) return null;
    return toDownloads(body, publicBase);
  } catch {
    return null;
  }
}
